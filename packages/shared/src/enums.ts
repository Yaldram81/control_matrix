/**
 * Domain enumerations shared by the API and the web client.
 * Values are persisted in the database, so treat them as a public contract.
 */

export const ROLES = ['ADMIN', 'RISK_MANAGER', 'CONTROL_OWNER', 'AUDITOR', 'EXTERNAL_AUDITOR', 'VIEWER'] as const;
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

/* Continuous Control Monitoring (Phase 2) */
export const CONNECTOR_TYPES = [
  'ERP_SAP',
  'IAM_ENTRA',
  'HRIS_WORKDAY',
  'ITSM_SERVICENOW',
  'CLOUD_AWS',
  'DEVOPS_GITHUB',
  'CSV_FEED',
] as const;
export type ConnectorType = (typeof CONNECTOR_TYPES)[number];

export const DATASET_TYPES = [
  'USER_ENTITLEMENT',
  'EMPLOYEE_HR',
  'JOURNAL_ENTRY',
  'VENDOR_PAYMENT',
  'CHANGE_TICKET',
  'CLOUD_CONFIG',
] as const;
export type DatasetType = (typeof DATASET_TYPES)[number];

export const ANALYTIC_TYPES = [
  'SOD_CONFLICT',
  'TERMINATED_ACTIVE_ACCESS',
  'JOURNAL_ENTRY_ANOMALY',
  'DUPLICATE_PAYMENT',
  'UNAPPROVED_PROD_CHANGE',
  'CLOUD_MISCONFIGURATION',
] as const;
export type AnalyticType = (typeof ANALYTIC_TYPES)[number];

export const RULE_SCHEDULES = ['ON_DEMAND', 'HOURLY', 'DAILY', 'WEEKLY'] as const;
export type RuleSchedule = (typeof RULE_SCHEDULES)[number];

export const RULE_RUN_STATUSES = ['PASSED', 'EXCEPTIONS_FOUND', 'ERROR'] as const;
export type RuleRunStatus = (typeof RULE_RUN_STATUSES)[number];

export const EXCEPTION_STATUSES = [
  'OPEN',
  'INVESTIGATING',
  'RESOLVED',
  'FALSE_POSITIVE',
  'SUPPRESSED',
  'ESCALATED',
] as const;
export type ExceptionStatus = (typeof EXCEPTION_STATUSES)[number];

export const EXCEPTION_SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
export type ExceptionSeverity = (typeof EXCEPTION_SEVERITIES)[number];

/* Key Risk Indicators (KRIs) */
export const KRI_STATUSES = ['GREEN', 'AMBER', 'RED'] as const;
export type KriStatus = (typeof KRI_STATUSES)[number];

/* Attestations & Certifications */
export const ATTESTATION_TYPES = ['SOX_302', 'CONTROL_OWNER', 'POLICY'] as const;
export type AttestationType = (typeof ATTESTATION_TYPES)[number];

export const CAMPAIGN_STATUSES = ['DRAFT', 'ACTIVE', 'CLOSED'] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export const ATTESTATION_DECISIONS = ['PENDING', 'ATTESTED', 'ATTESTED_WITH_EXCEPTIONS', 'DECLINED'] as const;
export type AttestationDecision = (typeof ATTESTATION_DECISIONS)[number];

/* Internal Audit Management (Phase 3) */
export const ENGAGEMENT_STATUSES = ['PLANNED', 'FIELDWORK', 'REPORTING', 'COMPLETED', 'CANCELLED'] as const;
export type EngagementStatus = (typeof ENGAGEMENT_STATUSES)[number];

export const WORKPAPER_STATUSES = ['DRAFT', 'IN_REVIEW', 'APPROVED'] as const;
export type WorkpaperStatus = (typeof WORKPAPER_STATUSES)[number];

export const FINDING_SEVERITIES = ['OBSERVATION', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
export type FindingSeverity = (typeof FINDING_SEVERITIES)[number];

export const FINDING_STATUSES = ['DRAFT', 'OPEN', 'REMEDIATED', 'CLOSED'] as const;
export type FindingStatus = (typeof FINDING_STATUSES)[number];

/* Policy Management & Waivers (Phase 3) */
export const POLICY_STATUSES = ['DRAFT', 'IN_REVIEW', 'APPROVED', 'PUBLISHED', 'RETIRED'] as const;
export type PolicyStatus = (typeof POLICY_STATUSES)[number];

export const WAIVER_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'EXPIRED'] as const;
export type WaiverStatus = (typeof WAIVER_STATUSES)[number];

/* Third-Party / Vendor Risk Management (Phase 4) */
export const VENDOR_TIERS = ['TIER_1_CRITICAL', 'TIER_2_HIGH', 'TIER_3_MEDIUM', 'TIER_4_LOW'] as const;
export type VendorTier = (typeof VENDOR_TIERS)[number];

export const VENDOR_STATUSES = ['ONBOARDING', 'ACTIVE', 'UNDER_REVIEW', 'OFFBOARDING', 'TERMINATED'] as const;
export type VendorStatus = (typeof VENDOR_STATUSES)[number];

export const DATA_ACCESS_LEVELS = ['NONE', 'INTERNAL', 'CONFIDENTIAL', 'PII_REGULATED'] as const;
export type DataAccessLevel = (typeof DATA_ACCESS_LEVELS)[number];

/* Regulatory Change Management (Phase 4) */
export const REG_CHANGE_STATUSES = ['NEW', 'ASSESSING', 'APPLICABLE', 'IMPLEMENTED', 'NOT_APPLICABLE'] as const;
export type RegChangeStatus = (typeof REG_CHANGE_STATUSES)[number];

export const REG_IMPACT_LEVELS = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
export type RegImpactLevel = (typeof REG_IMPACT_LEVELS)[number];

/** Human-friendly labels for enum values (e.g. IT_DEPENDENT_MANUAL -> "It dependent manual"). */
export function humanize(value: string): string {
  const lower = value.toLowerCase().replace(/_/g, ' ');
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}
