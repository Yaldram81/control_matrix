/**
 * Domain enumerations shared by the API and the web client.
 * Values are persisted in the database, so treat them as a public contract.
 */

export const ROLES = ['ADMIN', 'RISK_MANAGER', 'CONTROL_OWNER', 'AUDITOR', 'VIEWER'] as const;
export type Role = (typeof ROLES)[number];

export const RISK_CATEGORIES = [
  'STRATEGIC',
  'OPERATIONAL',
  'FINANCIAL',
  'COMPLIANCE',
  'IT',
  'FRAUD',
  'THIRD_PARTY',
] as const;
export type RiskCategory = (typeof RISK_CATEGORIES)[number];

export const RISK_TREATMENTS = ['MITIGATE', 'ACCEPT', 'TRANSFER', 'AVOID'] as const;
export type RiskTreatment = (typeof RISK_TREATMENTS)[number];

export const RISK_STATUSES = ['OPEN', 'MONITORING', 'CLOSED'] as const;
export type RiskStatus = (typeof RISK_STATUSES)[number];

export const CONTROL_TYPES = ['PREVENTIVE', 'DETECTIVE', 'CORRECTIVE'] as const;
export type ControlType = (typeof CONTROL_TYPES)[number];

export const CONTROL_NATURES = ['MANUAL', 'IT_DEPENDENT_MANUAL', 'AUTOMATED'] as const;
export type ControlNature = (typeof CONTROL_NATURES)[number];

export const CONTROL_FREQUENCIES = [
  'CONTINUOUS',
  'DAILY',
  'WEEKLY',
  'MONTHLY',
  'QUARTERLY',
  'ANNUALLY',
  'AD_HOC',
] as const;
export type ControlFrequency = (typeof CONTROL_FREQUENCIES)[number];

export const CONTROL_STATUSES = ['DRAFT', 'ACTIVE', 'RETIRED'] as const;
export type ControlStatus = (typeof CONTROL_STATUSES)[number];

/* Control Testing (ToD / ToE) */
export const TEST_TYPES = ['TOD', 'TOE'] as const;
export type TestType = (typeof TEST_TYPES)[number];

export const TEST_STATUSES = ['PLANNED', 'IN_PROGRESS', 'IN_REVIEW', 'APPROVED', 'REJECTED'] as const;
export type TestStatus = (typeof TEST_STATUSES)[number];

export const TEST_CONCLUSIONS = ['PENDING', 'EFFECTIVE', 'EFFECTIVE_WITH_EXCEPTIONS', 'INEFFECTIVE'] as const;
export type TestConclusion = (typeof TEST_CONCLUSIONS)[number];

export const SAMPLING_METHODS = ['RANDOM', 'SYSTEMATIC', 'HAPHAZARD', 'JUDGMENTAL'] as const;
export type SamplingMethod = (typeof SAMPLING_METHODS)[number];

export const SAMPLE_RESULTS = ['PENDING', 'PASS', 'FAIL', 'NA'] as const;
export type SampleResult = (typeof SAMPLE_RESULTS)[number];

/* Issues, Deficiencies & Remediation */
export const ISSUE_SOURCES = [
  'CONTROL_TEST',
  'SELF_IDENTIFIED',
  'INTERNAL_AUDIT',
  'EXTERNAL_AUDIT',
  'CONTINUOUS_MONITORING',
] as const;
export type IssueSource = (typeof ISSUE_SOURCES)[number];

export const ISSUE_SEVERITIES = [
  'OBSERVATION',
  'CONTROL_DEFICIENCY',
  'SIGNIFICANT_DEFICIENCY',
  'MATERIAL_WEAKNESS',
] as const;
export type IssueSeverity = (typeof ISSUE_SEVERITIES)[number];

export const ISSUE_STATUSES = ['OPEN', 'IN_REMEDIATION', 'PENDING_RETEST', 'CLOSED', 'RISK_ACCEPTED'] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];

export const ACTION_PLAN_STATUSES = ['OPEN', 'IN_PROGRESS', 'COMPLETED'] as const;
export type ActionPlanStatus = (typeof ACTION_PLAN_STATUSES)[number];

/* Evidence Vault & PBC Requests */
export const PBC_STATUSES = ['OPEN', 'SUBMITTED', 'ACCEPTED', 'REJECTED'] as const;
export type PbcStatus = (typeof PBC_STATUSES)[number];

/** Human-friendly labels for enum values (e.g. IT_DEPENDENT_MANUAL -> "It dependent manual"). */
export function humanize(value: string): string {
  const lower = value.toLowerCase().replace(/_/g, ' ');
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}
