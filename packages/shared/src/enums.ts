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

/** Human-friendly labels for enum values (e.g. IT_DEPENDENT_MANUAL -> "It dependent manual"). */
export function humanize(value: string): string {
  const lower = value.toLowerCase().replace(/_/g, ' ');
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}
