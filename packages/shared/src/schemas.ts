import { z } from 'zod';
import {
  ACTION_PLAN_STATUSES,
  CONTROL_FREQUENCIES,
  CONTROL_NATURES,
  CONTROL_STATUSES,
  CONTROL_TYPES,
  ISSUE_SEVERITIES,
  ISSUE_SOURCES,
  ISSUE_STATUSES,
  PBC_STATUSES,
  RISK_CATEGORIES,
  RISK_STATUSES,
  RISK_TREATMENTS,
  ROLES,
  SAMPLE_RESULTS,
  SAMPLING_METHODS,
  TEST_CONCLUSIONS,
  TEST_TYPES,
} from './enums';
import { SCALE_MAX, SCALE_MIN } from './scoring';

/* ------------------------------------------------------------------ */
/* Primitives                                                           */
/* ------------------------------------------------------------------ */

const text = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) => z.string().trim().max(max).optional();
const scale = z.number().int().min(SCALE_MIN).max(SCALE_MAX);
export const uuid = z.string().uuid();

export const emailSchema = z.string().trim().toLowerCase().email().max(254);

/** Length-only policy (NIST 800-63B); strength is checked server-side with zxcvbn. */
export const passwordSchema = z.string().min(12, 'Password must be at least 12 characters').max(128);

/* ------------------------------------------------------------------ */
/* Auth & users                                                         */
/* ------------------------------------------------------------------ */

export const registerSchema = z
  .object({
    organizationName: text(120),
    name: text(120),
    email: emailSchema,
    password: passwordSchema,
  })
  .strict();
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1).max(128),
  })
  .strict();
export type LoginInput = z.infer<typeof loginSchema>;

export const createUserSchema = z
  .object({
    name: text(120),
    email: emailSchema,
    role: z.enum(ROLES),
    password: passwordSchema,
  })
  .strict();
export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateUserSchema = z
  .object({
    role: z.enum(ROLES).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'No changes supplied');
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

/* ------------------------------------------------------------------ */
/* Risks                                                                */
/* ------------------------------------------------------------------ */

const riskBase = z.object({
  title: text(200),
  description: optionalText(5000),
  category: z.enum(RISK_CATEGORIES),
  processId: uuid.nullable().optional(),
  ownerId: uuid.nullable().optional(),
  likelihood: scale,
  impact: scale,
  residualLikelihood: scale.nullable().optional(),
  residualImpact: scale.nullable().optional(),
  treatment: z.enum(RISK_TREATMENTS).default('MITIGATE'),
  status: z.enum(RISK_STATUSES).default('OPEN'),
});

type ResidualFields = {
  likelihood?: number;
  impact?: number;
  residualLikelihood?: number | null;
  residualImpact?: number | null;
};

/** Residual must be assessed as a pair and cannot exceed inherent risk. */
export function residualIssue(v: ResidualFields): string | null {
  const hasL = v.residualLikelihood !== undefined && v.residualLikelihood !== null;
  const hasI = v.residualImpact !== undefined && v.residualImpact !== null;
  if (hasL !== hasI) return 'Residual likelihood and impact must be provided together';
  if (hasL && hasI && v.likelihood !== undefined && v.impact !== undefined) {
    if (v.residualLikelihood! * v.residualImpact! > v.likelihood * v.impact) {
      return 'Residual risk cannot exceed inherent risk';
    }
  }
  return null;
}

export const createRiskSchema = riskBase.strict().superRefine((v, ctx) => {
  const issue = residualIssue(v);
  if (issue) ctx.addIssue({ code: z.ZodIssueCode.custom, message: issue, path: ['residualLikelihood'] });
});
export type CreateRiskInput = z.infer<typeof createRiskSchema>;

export const updateRiskSchema = riskBase
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'No changes supplied');
export type UpdateRiskInput = z.infer<typeof updateRiskSchema>;

/* ------------------------------------------------------------------ */
/* Controls                                                             */
/* ------------------------------------------------------------------ */

const controlBase = z.object({
  title: text(200),
  description: optionalText(5000),
  objective: optionalText(2000),
  type: z.enum(CONTROL_TYPES),
  nature: z.enum(CONTROL_NATURES),
  frequency: z.enum(CONTROL_FREQUENCIES),
  isKey: z.boolean().default(false),
  processId: uuid.nullable().optional(),
  ownerId: uuid.nullable().optional(),
  status: z.enum(CONTROL_STATUSES).default('DRAFT'),
});

export const createControlSchema = controlBase.strict();
export type CreateControlInput = z.infer<typeof createControlSchema>;

export const updateControlSchema = controlBase
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'No changes supplied');
export type UpdateControlInput = z.infer<typeof updateControlSchema>;

export const linkRiskSchema = z.object({ riskId: uuid }).strict();
export const linkRequirementSchema = z.object({ requirementId: uuid }).strict();

/* ------------------------------------------------------------------ */
/* Control Testing & Sampling                                           */
/* ------------------------------------------------------------------ */

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format')
  .nullable()
  .optional();

export const createControlTestSchema = z
  .object({
    controlId: uuid,
    testType: z.enum(TEST_TYPES),
    periodLabel: text(40),
    procedures: optionalText(5000),
    populationSize: z.number().int().min(1).max(1_000_000).default(1),
    sampleSize: z.number().int().min(1).max(100).optional(),
    samplingMethod: z.enum(SAMPLING_METHODS).default('RANDOM'),
    samplingSeed: z.number().int().min(1).max(2_147_483_647).optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.sampleSize !== undefined && v.sampleSize > v.populationSize) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Sample size cannot exceed population size',
        path: ['sampleSize'],
      });
    }
  });
export type CreateControlTestInput = z.infer<typeof createControlTestSchema>;

export const updateControlTestSchema = z
  .object({
    procedures: optionalText(5000),
    summaryNotes: optionalText(5000),
    conclusion: z.enum(TEST_CONCLUSIONS).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'No changes supplied');
export type UpdateControlTestInput = z.infer<typeof updateControlTestSchema>;

export const updateSampleSchema = z
  .object({
    itemRef: text(120).optional(),
    result: z.enum(SAMPLE_RESULTS).optional(),
    notes: optionalText(2000),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'No changes supplied');
export type UpdateSampleInput = z.infer<typeof updateSampleSchema>;

export const submitTestSchema = z
  .object({
    conclusion: z.enum(['EFFECTIVE', 'EFFECTIVE_WITH_EXCEPTIONS', 'INEFFECTIVE']),
    summaryNotes: optionalText(5000),
  })
  .strict();
export type SubmitTestInput = z.infer<typeof submitTestSchema>;

export const reviewTestSchema = z
  .object({
    decision: z.enum(['APPROVE', 'REJECT']),
    reviewNotes: optionalText(3000),
  })
  .strict();
export type ReviewTestInput = z.infer<typeof reviewTestSchema>;

/* ------------------------------------------------------------------ */
/* Issues, Deficiencies & Remediation                                   */
/* ------------------------------------------------------------------ */

export const createIssueSchema = z
  .object({
    title: text(200),
    description: optionalText(5000),
    source: z.enum(ISSUE_SOURCES).default('CONTROL_TEST'),
    severity: z.enum(ISSUE_SEVERITIES),
    rootCause: optionalText(3000),
    controlId: uuid.nullable().optional(),
    controlTestId: uuid.nullable().optional(),
    ownerId: uuid.nullable().optional(),
    dueDate: isoDate,
  })
  .strict();
export type CreateIssueInput = z.infer<typeof createIssueSchema>;

export const updateIssueSchema = z
  .object({
    title: text(200).optional(),
    description: optionalText(5000),
    severity: z.enum(ISSUE_SEVERITIES).optional(),
    status: z.enum(ISSUE_STATUSES).optional(),
    rootCause: optionalText(3000),
    ownerId: uuid.nullable().optional(),
    dueDate: isoDate,
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'No changes supplied');
export type UpdateIssueInput = z.infer<typeof updateIssueSchema>;

export const createActionPlanSchema = z
  .object({
    title: text(200),
    description: optionalText(3000),
    ownerId: uuid.nullable().optional(),
    dueDate: isoDate,
  })
  .strict();
export type CreateActionPlanInput = z.infer<typeof createActionPlanSchema>;

export const updateActionPlanSchema = z
  .object({
    title: text(200).optional(),
    description: optionalText(3000),
    ownerId: uuid.nullable().optional(),
    dueDate: isoDate,
    status: z.enum(ACTION_PLAN_STATUSES).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'No changes supplied');
export type UpdateActionPlanInput = z.infer<typeof updateActionPlanSchema>;

/* ------------------------------------------------------------------ */
/* Evidence Vault & PBC Requests                                        */
/* ------------------------------------------------------------------ */

export const evidenceUploadMetaSchema = z
  .object({
    title: optionalText(200),
    controlId: uuid.optional(),
    controlTestId: uuid.optional(),
    issueId: uuid.optional(),
    pbcRequestId: uuid.optional(),
  })
  .strict();
export type EvidenceUploadMetaInput = z.infer<typeof evidenceUploadMetaSchema>;

export const createPbcSchema = z
  .object({
    title: text(200),
    description: optionalText(3000),
    controlId: uuid.nullable().optional(),
    controlTestId: uuid.nullable().optional(),
    assigneeId: uuid.nullable().optional(),
    dueDate: isoDate,
  })
  .strict();
export type CreatePbcInput = z.infer<typeof createPbcSchema>;

export const updatePbcSchema = z
  .object({
    status: z.enum(PBC_STATUSES).optional(),
    assigneeId: uuid.nullable().optional(),
    dueDate: isoDate,
    reviewNotes: optionalText(2000),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'No changes supplied');
export type UpdatePbcInput = z.infer<typeof updatePbcSchema>;

/* ------------------------------------------------------------------ */
/* Organisation Entities & Business Processes                           */
/* ------------------------------------------------------------------ */

export const createOrgEntitySchema = z
  .object({
    code: text(24),
    name: text(120),
    region: optionalText(80),
    description: optionalText(2000),
  })
  .strict();
export type CreateOrgEntityInput = z.infer<typeof createOrgEntitySchema>;

export const createBusinessProcessSchema = z
  .object({
    entityId: uuid,
    code: text(24),
    name: text(120),
    description: optionalText(2000),
    ownerId: uuid.nullable().optional(),
    inScopeSox: z.boolean().default(false),
  })
  .strict();
export type CreateBusinessProcessInput = z.infer<typeof createBusinessProcessSchema>;

export const csvImportSchema = z
  .object({
    csv: z.string().min(1).max(500_000),
  })
  .strict();
export type CsvImportInput = z.infer<typeof csvImportSchema>;

/* ------------------------------------------------------------------ */
/* Query params                                                         */
/* ------------------------------------------------------------------ */

export const listQuerySchema = z
  .object({
    search: z.string().trim().max(200).optional(),
    page: z.coerce.number().int().min(1).max(10_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict();
export type ListQuery = z.infer<typeof listQuerySchema>;
