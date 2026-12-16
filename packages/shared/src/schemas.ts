import { z } from 'zod';
import {
  CONTROL_FREQUENCIES,
  CONTROL_NATURES,
  CONTROL_STATUSES,
  CONTROL_TYPES,
  RISK_CATEGORIES,
  RISK_STATUSES,
  RISK_TREATMENTS,
  ROLES,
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
