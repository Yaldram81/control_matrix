import { z } from 'zod';
import {
  ACTION_PLAN_STATUSES,
  ANALYTIC_TYPES,
  ATTESTATION_DECISIONS,
  ATTESTATION_TYPES,
  CAMPAIGN_STATUSES,
  CONNECTOR_TYPES,
  CONTROL_FREQUENCIES,
  CONTROL_NATURES,
  CONTROL_STATUSES,
  CONTROL_TYPES,
  DATA_ACCESS_LEVELS,
  DATASET_TYPES,
  ENGAGEMENT_STATUSES,
  EXCEPTION_SEVERITIES,
  EXCEPTION_STATUSES,
  FINDING_SEVERITIES,
  FINDING_STATUSES,
  ISSUE_SEVERITIES,
  ISSUE_SOURCES,
  ISSUE_STATUSES,
  PBC_STATUSES,
  POLICY_STATUSES,
  REG_CHANGE_STATUSES,
  REG_IMPACT_LEVELS,
  RISK_CATEGORIES,
  RISK_STATUSES,
  RISK_TREATMENTS,
  ROLES,
  RULE_SCHEDULES,
  SAMPLE_RESULTS,
  SAMPLING_METHODS,
  TEST_CONCLUSIONS,
  TEST_TYPES,
  VENDOR_STATUSES,
  VENDOR_TIERS,
  WAIVER_STATUSES,
  WORKPAPER_STATUSES,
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
/* Continuous Control Monitoring (Phase 2)                              */
/* ------------------------------------------------------------------ */

export const createConnectorSchema = z
  .object({
    name: text(120),
    type: z.enum(CONNECTOR_TYPES),
    datasetType: z.enum(DATASET_TYPES),
    endpointHost: optionalText(200),
    description: optionalText(1000),
  })
  .strict();
export type CreateConnectorInput = z.infer<typeof createConnectorSchema>;

export const ingestSnapshotSchema = z
  .object({
    records: z.array(z.record(z.unknown())).min(1).max(10_000),
  })
  .strict();
export type IngestSnapshotInput = z.infer<typeof ingestSnapshotSchema>;

export const createMonitorRuleSchema = z
  .object({
    name: text(160),
    description: optionalText(2000),
    controlId: uuid,
    analyticType: z.enum(ANALYTIC_TYPES),
    schedule: z.enum(RULE_SCHEDULES).default('DAILY'),
    severity: z.enum(EXCEPTION_SEVERITIES).default('HIGH'),
    params: z.record(z.unknown()).default({}),
    isEnabled: z.boolean().default(true),
  })
  .strict();
export type CreateMonitorRuleInput = z.infer<typeof createMonitorRuleSchema>;

export const triageExceptionSchema = z
  .object({
    status: z.enum(EXCEPTION_STATUSES),
    justification: optionalText(2000),
    assigneeId: uuid.nullable().optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    if ((v.status === 'FALSE_POSITIVE' || v.status === 'SUPPRESSED') && (!v.justification || v.justification.trim().length < 5)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Justification (at least 5 characters) is required when dismissing or suppressing an exception',
        path: ['justification'],
      });
    }
  });
export type TriageExceptionInput = z.infer<typeof triageExceptionSchema>;

/* ------------------------------------------------------------------ */
/* Key Risk Indicators (KRIs)                                           */
/* ------------------------------------------------------------------ */

export const createKriSchema = z
  .object({
    name: text(160),
    description: optionalText(2000),
    riskId: uuid,
    monitorRuleId: uuid.nullable().optional(),
    metricUnit: text(32).default('exceptions'),
    greenMax: z.number().finite().min(0),
    amberMax: z.number().finite().min(0),
    ownerId: uuid.nullable().optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.amberMax < v.greenMax) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Amber threshold must be greater than or equal to Green threshold',
        path: ['amberMax'],
      });
    }
  });
export type CreateKriInput = z.infer<typeof createKriSchema>;

export const measureKriSchema = z
  .object({
    value: z.number().finite(),
    notes: optionalText(1000),
  })
  .strict();
export type MeasureKriInput = z.infer<typeof measureKriSchema>;

/* ------------------------------------------------------------------ */
/* Attestations & Certifications (SOX 302 / Control Owner)              */
/* ------------------------------------------------------------------ */

export const createCampaignSchema = z
  .object({
    title: text(200),
    type: z.enum(ATTESTATION_TYPES),
    periodLabel: text(40),
    statement: text(4000),
    dueDate: isoDate,
    recipientIds: z.array(uuid).min(1).max(500),
    status: z.enum(CAMPAIGN_STATUSES).default('ACTIVE'),
  })
  .strict();
export type CreateCampaignInput = z.infer<typeof createCampaignSchema>;

export const submitAttestationSchema = z
  .object({
    decision: z.enum(['ATTESTED', 'ATTESTED_WITH_EXCEPTIONS', 'DECLINED'] as const),
    responseNotes: optionalText(3000),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.decision !== 'ATTESTED' && (!v.responseNotes || v.responseNotes.trim().length < 5)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Explanation notes are required when attesting with exceptions or declining',
        path: ['responseNotes'],
      });
    }
  });
export type SubmitAttestationInput = z.infer<typeof submitAttestationSchema>;

export const updateCampaignStatusSchema = z
  .object({
    status: z.enum(CAMPAIGN_STATUSES),
  })
  .strict();
export type UpdateCampaignStatusInput = z.infer<typeof updateCampaignStatusSchema>;

/* ------------------------------------------------------------------ */
/* Internal Audit Management (Phase 3)                                  */
/* ------------------------------------------------------------------ */

export const createEngagementSchema = z
  .object({
    title: text(200),
    auditYear: z.number().int().min(2020).max(2100).default(2026),
    scope: optionalText(5000),
    riskRating: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const).default('HIGH'),
    processId: uuid.nullable().optional(),
    leadAuditorId: uuid.nullable().optional(),
    budgetHours: z.number().int().min(1).max(10_000).default(80),
    startDate: isoDate,
    endDate: isoDate,
  })
  .strict();
export type CreateEngagementInput = z.infer<typeof createEngagementSchema>;

export const updateEngagementSchema = z
  .object({
    status: z.enum(ENGAGEMENT_STATUSES).optional(),
    scope: optionalText(5000),
    executiveSummary: optionalText(5000),
    leadAuditorId: uuid.nullable().optional(),
    budgetHours: z.number().int().min(1).max(10_000).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'No changes supplied');
export type UpdateEngagementInput = z.infer<typeof updateEngagementSchema>;

export const createWorkpaperSchema = z
  .object({
    title: text(200),
    controlId: uuid.nullable().optional(),
    procedures: optionalText(5000),
    observations: optionalText(5000),
    conclusion: optionalText(2000),
    hoursSpent: z.number().min(0).max(1000).default(0),
  })
  .strict();
export type CreateWorkpaperInput = z.infer<typeof createWorkpaperSchema>;

export const updateWorkpaperSchema = z
  .object({
    procedures: optionalText(5000),
    observations: optionalText(5000),
    conclusion: optionalText(2000),
    hoursSpent: z.number().min(0).max(1000).optional(),
    status: z.enum(WORKPAPER_STATUSES).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'No changes supplied');
export type UpdateWorkpaperInput = z.infer<typeof updateWorkpaperSchema>;

export const createFindingSchema = z
  .object({
    title: text(200),
    severity: z.enum(FINDING_SEVERITIES),
    criteria: optionalText(3000),
    condition: optionalText(3000),
    cause: optionalText(3000),
    effect: optionalText(3000),
    recommendation: optionalText(3000),
    managementResponse: optionalText(3000),
  })
  .strict();
export type CreateFindingInput = z.infer<typeof createFindingSchema>;

export const updateFindingSchema = z
  .object({
    status: z.enum(FINDING_STATUSES).optional(),
    managementResponse: optionalText(3000),
    severity: z.enum(FINDING_SEVERITIES).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'No changes supplied');
export type UpdateFindingInput = z.infer<typeof updateFindingSchema>;

/* ------------------------------------------------------------------ */
/* Policy Management & Waivers (Phase 3)                                */
/* ------------------------------------------------------------------ */

export const createPolicySchema = z
  .object({
    title: text(200),
    category: text(80),
    summary: optionalText(2000),
    content: text(20_000),
    ownerId: uuid.nullable().optional(),
    effectiveDate: isoDate,
    reviewDate: isoDate,
    controlIds: z.array(uuid).max(100).default([]),
  })
  .strict();
export type CreatePolicyInput = z.infer<typeof createPolicySchema>;

export const updatePolicySchema = z
  .object({
    title: text(200).optional(),
    category: text(80).optional(),
    summary: optionalText(2000),
    content: text(20_000).optional(),
    status: z.enum(POLICY_STATUSES).optional(),
    ownerId: uuid.nullable().optional(),
    effectiveDate: isoDate,
    reviewDate: isoDate,
    controlIds: z.array(uuid).max(100).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'No changes supplied');
export type UpdatePolicyInput = z.infer<typeof updatePolicySchema>;

export const createWaiverSchema = z
  .object({
    policyId: uuid,
    title: text(200),
    justification: text(3000),
    compensatingControls: text(3000),
    expiresAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  })
  .strict();
export type CreateWaiverInput = z.infer<typeof createWaiverSchema>;

export const decideWaiverSchema = z
  .object({
    status: z.enum(['APPROVED', 'REJECTED'] as const),
    decisionNotes: optionalText(2000),
  })
  .strict();
export type DecideWaiverInput = z.infer<typeof decideWaiverSchema>;

/* ------------------------------------------------------------------ */
/* Responsible-AI Assistant (Phase 3)                                   */
/* ------------------------------------------------------------------ */

export const aiQuerySchema = z
  .object({
    prompt: text(1000),
  })
  .strict();
export type AiQueryInput = z.infer<typeof aiQuerySchema>;

export const aiDraftControlSchema = z
  .object({
    riskId: uuid.optional(),
    narrative: optionalText(3000),
  })
  .strict()
  .refine((v) => Boolean(v.riskId || v.narrative), 'Provide either riskId or narrative');
export type AiDraftControlInput = z.infer<typeof aiDraftControlSchema>;

export const aiSuggestMappingsSchema = z
  .object({
    controlId: uuid,
  })
  .strict();
export type AiSuggestMappingsInput = z.infer<typeof aiSuggestMappingsSchema>;

/* ------------------------------------------------------------------ */
/* Third-Party / Vendor Risk Management (Phase 4)                       */
/* ------------------------------------------------------------------ */

export const createVendorSchema = z
  .object({
    name: text(160),
    category: text(80),
    tier: z.enum(VENDOR_TIERS),
    dataAccess: z.enum(DATA_ACCESS_LEVELS).default('INTERNAL'),
    hasSoc2Report: z.boolean().default(false),
    hasIso27001: z.boolean().default(false),
    contractRenewalDate: isoDate,
    ownerId: uuid.nullable().optional(),
    notes: optionalText(3000),
  })
  .strict();
export type CreateVendorInput = z.infer<typeof createVendorSchema>;

export const updateVendorSchema = z
  .object({
    tier: z.enum(VENDOR_TIERS).optional(),
    status: z.enum(VENDOR_STATUSES).optional(),
    dataAccess: z.enum(DATA_ACCESS_LEVELS).optional(),
    hasSoc2Report: z.boolean().optional(),
    hasIso27001: z.boolean().optional(),
    contractRenewalDate: isoDate,
    ownerId: uuid.nullable().optional(),
    notes: optionalText(3000),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'No changes supplied');
export type UpdateVendorInput = z.infer<typeof updateVendorSchema>;

export const createVendorAssessmentSchema = z
  .object({
    securityScore: scale,
    privacyScore: scale,
    resilienceScore: scale,
    complianceScore: scale,
    financialScore: scale,
    summary: optionalText(3000),
  })
  .strict();
export type CreateVendorAssessmentInput = z.infer<typeof createVendorAssessmentSchema>;

/* ------------------------------------------------------------------ */
/* Regulatory Change Management (Phase 4)                               */
/* ------------------------------------------------------------------ */

export const createRegUpdateSchema = z
  .object({
    regulator: text(80),
    jurisdiction: text(80),
    title: text(200),
    summary: text(4000),
    impactLevel: z.enum(REG_IMPACT_LEVELS).default('HIGH'),
    effectiveDate: isoDate,
    frameworkId: uuid.nullable().optional(),
    ownerId: uuid.nullable().optional(),
  })
  .strict();
export type CreateRegUpdateInput = z.infer<typeof createRegUpdateSchema>;

export const updateRegUpdateSchema = z
  .object({
    status: z.enum(REG_CHANGE_STATUSES).optional(),
    impactLevel: z.enum(REG_IMPACT_LEVELS).optional(),
    impactNotes: optionalText(3000),
    frameworkId: uuid.nullable().optional(),
    ownerId: uuid.nullable().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'No changes supplied');
export type UpdateRegUpdateInput = z.infer<typeof updateRegUpdateSchema>;

/* ------------------------------------------------------------------ */
/* External Auditor Guest Portal (Phase 4)                              */
/* ------------------------------------------------------------------ */

export const createAuditorGrantSchema = z
  .object({
    firmName: text(160),
    auditorUserId: uuid,
    periodLabel: text(40),
    scopeNotes: optionalText(2000),
    expiresAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  })
  .strict();
export type CreateAuditorGrantInput = z.infer<typeof createAuditorGrantSchema>;

// Re-export for convenience
export { ATTESTATION_DECISIONS, WAIVER_STATUSES };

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
