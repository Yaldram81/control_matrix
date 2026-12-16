import type {
  ActionPlanStatus,
  AnalyticType,
  AttestationDecision,
  AttestationType,
  CampaignStatus,
  ConnectorType,
  ControlFrequency,
  ControlNature,
  ControlStatus,
  ControlType,
  DataAccessLevel,
  DatasetType,
  EngagementStatus,
  ExceptionSeverity,
  ExceptionStatus,
  FindingSeverity,
  FindingStatus,
  IssueSeverity,
  IssueSource,
  IssueStatus,
  KriStatus,
  PbcStatus,
  Permission,
  PolicyStatus,
  Rating,
  RegChangeStatus,
  RegImpactLevel,
  RiskCategory,
  RiskStatus,
  RiskTreatment,
  Role,
  RuleRunStatus,
  RuleSchedule,
  SampleResult,
  SamplingMethod,
  TestConclusion,
  TestStatus,
  TestType,
  VendorStatus,
  VendorTier,
  WaiverStatus,
  WorkpaperStatus,
} from '@controlmatrix/shared';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: Role;
  tenant: { id: string; name: string };
  permissions: readonly Permission[];
}

export interface TenantUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface ProcessRef {
  id: string;
  code: string;
  name: string;
  entity: { id?: string; code: string; name: string };
}

export interface BusinessProcessItem {
  id: string;
  entityId: string;
  code: string;
  name: string;
  description: string | null;
  inScopeSox: boolean;
  owner: { id: string; name: string } | null;
  entity?: { id: string; code: string; name: string };
  _count?: { risks: number; controls: number };
}

export interface OrgEntityItem {
  id: string;
  code: string;
  name: string;
  region: string | null;
  description: string | null;
  processes: BusinessProcessItem[];
}

export interface RiskItem {
  id: string;
  refId: string;
  title: string;
  description: string | null;
  category: RiskCategory;
  processId: string | null;
  process?: ProcessRef | null;
  ownerId: string | null;
  owner?: { id: string; name: string } | null;
  likelihood: number;
  impact: number;
  residualLikelihood: number | null;
  residualImpact: number | null;
  treatment: RiskTreatment;
  status: RiskStatus;
  inherentScore: number;
  inherentRating: Rating;
  residualScore: number | null;
  residualRating: Rating | null;
  _count?: { controls: number };
}

export interface ControlItem {
  id: string;
  refId: string;
  title: string;
  description: string | null;
  objective: string | null;
  type: ControlType;
  nature: ControlNature;
  frequency: ControlFrequency;
  isKey: boolean;
  processId: string | null;
  process?: ProcessRef | null;
  ownerId: string | null;
  owner?: { id: string; name: string } | null;
  status: ControlStatus;
  _count?: { risks: number; requirements: number };
}

export interface ControlDetail extends ControlItem {
  risks: Array<{
    id: string;
    refId: string;
    title: string;
    inherentScore: number;
    inherentRating: Rating;
    residualScore: number | null;
    residualRating: Rating | null;
  }>;
  requirements: Array<{
    id: string;
    code: string;
    title: string;
    framework: { code: string; name: string };
  }>;
}

export interface FrameworkSummary {
  id: string;
  code: string;
  name: string;
  version: string;
  requirementCount: number;
  coveredCount: number;
  coveragePct: number;
}

export interface FrameworkDetail {
  id: string;
  code: string;
  name: string;
  version: string;
  requirements: Array<{
    id: string;
    code: string;
    title: string;
    controls: Array<{ id: string; refId: string; title: string; status: ControlStatus }>;
  }>;
}

export interface DashboardSummary {
  risks: {
    total: number;
    open: number;
    withoutControls: number;
    notAssessed: number;
    byRating: Record<Rating, number>;
    inherentHeatMap: number[][];
    residualHeatMap: number[][];
  };
  controls: {
    total: number;
    active: number;
    draft: number;
    key: number;
    automationPct: number;
  };
  tests: {
    total: number;
    inReview: number;
    approved: number;
    effectivePct: number;
  };
  issues: {
    total: number;
    open: number;
    overdue: number;
    significantOrMaterial: number;
  };
  evidence: {
    total: number;
    openPbc: number;
  };
  ccm: {
    activeRules: number;
    avgHealthPct: number | null;
    openExceptions: number;
    redKris: number;
    totalKris: number;
    pendingAttestations: number;
  };
  frameworks: FrameworkSummary[];
}

export interface AnalyticMeta {
  type: AnalyticType;
  label: string;
  description: string;
  requiredDatasets: DatasetType[];
}

export interface ConnectorItem {
  id: string;
  name: string;
  type: ConnectorType;
  datasetType: DatasetType;
  endpointHost: string | null;
  status: string;
  lastSyncAt: string | null;
  snapshots: Array<{ id: string; recordCount: number; payloadHash: string; ingestedAt: string }>;
  _count: { snapshots: number };
}

export interface MonitorRuleItem {
  id: string;
  refId: string;
  name: string;
  description: string | null;
  controlId: string;
  analyticType: AnalyticType;
  schedule: RuleSchedule;
  severity: ExceptionSeverity;
  version: number;
  isEnabled: boolean;
  lastRunAt: string | null;
  lastHealth: number | null;
  openExceptions: number;
  totalRuns: number;
  control: { id: string; refId: string; title: string; isKey: boolean };
  latestRun: {
    id: string;
    status: RuleRunStatus;
    recordsEvaluated: number;
    exceptionCount: number;
    passRate: number;
    resultHash: string;
    executedAt: string;
  } | null;
}

export interface MonitorExceptionItem {
  id: string;
  refId: string;
  recordKey: string;
  summary: string;
  details: Record<string, unknown>;
  severity: ExceptionSeverity;
  status: ExceptionStatus;
  justification: string | null;
  createdAt: string;
  rule: { id: string; refId: string; name: string; control: { id: string; refId: string } };
  assignee: { id: string; name: string } | null;
  escalatedIssue: { id: string; refId: string; status: IssueStatus } | null;
}

export interface KriItem {
  id: string;
  refId: string;
  name: string;
  description: string | null;
  metricUnit: string;
  greenMax: number;
  amberMax: number;
  currentValue: number | null;
  status: KriStatus;
  lastMeasuredAt: string | null;
  risk: { id: string; refId: string; title: string };
  monitorRule: { id: string; refId: string; name: string } | null;
  owner: { id: string; name: string } | null;
  measurements: Array<{ id: string; value: number; status: KriStatus; notes: string | null; measuredAt: string }>;
}

export interface AttestationItemRow {
  id: string;
  recipientId: string;
  decision: AttestationDecision;
  responseNotes: string | null;
  signatureHash: string | null;
  signedAt: string | null;
  recipient: { id: string; name: string; role: Role };
}

export interface AttestationCampaignItem {
  id: string;
  refId: string;
  title: string;
  type: AttestationType;
  periodLabel: string;
  statement: string;
  dueDate: string | null;
  status: CampaignStatus;
  items: AttestationItemRow[];
  stats: { total: number; completed: number; pending: number; exceptions: number; completionPct: number };
  myItem: AttestationItemRow | null;
}

export interface EngagementItem {
  id: string;
  refId: string;
  title: string;
  auditYear: number;
  scope: string | null;
  riskRating: string;
  status: EngagementStatus;
  budgetHours: number;
  actualHours: number;
  process: { id: string; code: string; name: string } | null;
  leadAuditor: { id: string; name: string } | null;
  _count?: { workpapers: number; findings: number };
}

export interface WorkpaperItem {
  id: string;
  refId: string;
  title: string;
  procedures: string | null;
  observations: string | null;
  conclusion: string | null;
  hoursSpent: number;
  status: WorkpaperStatus;
  preparerId: string;
  preparer: { id: string; name: string };
  reviewer: { id: string; name: string } | null;
  control: { id: string; refId: string; title: string } | null;
}

export interface AuditFindingItem {
  id: string;
  refId: string;
  title: string;
  severity: FindingSeverity;
  status: FindingStatus;
  condition: string | null;
  cause: string | null;
  recommendation: string | null;
  managementResponse: string | null;
  linkedIssue: { id: string; refId: string; status: IssueStatus } | null;
}

export interface EngagementDetail extends EngagementItem {
  workpapers: WorkpaperItem[];
  findings: AuditFindingItem[];
}

export interface PolicyItem {
  id: string;
  refId: string;
  title: string;
  category: string;
  summary: string | null;
  content: string;
  version: number;
  status: PolicyStatus;
  effectiveDate: string | null;
  reviewDate: string | null;
  owner: { id: string; name: string } | null;
  controls: Array<{ id: string; refId: string; title: string }>;
  _count?: { waivers: number };
}

export interface WaiverItem {
  id: string;
  refId: string;
  title: string;
  justification: string;
  compensatingControls: string;
  status: WaiverStatus;
  requesterId: string;
  expiresAt: string;
  decisionNotes: string | null;
  policy: { id: string; refId: string; title: string };
  requester: { id: string; name: string };
  approver: { id: string; name: string } | null;
}

export interface AiCitation {
  refId: string;
  entityType: string;
  label: string;
}

export interface AiMappingSuggestion {
  requirementId: string;
  frameworkCode: string;
  requirementCode: string;
  requirementTitle: string;
  confidencePct: number;
  matchedConcepts: string[];
}

export interface VendorItem {
  id: string;
  refId: string;
  name: string;
  category: string;
  tier: VendorTier;
  status: VendorStatus;
  dataAccess: DataAccessLevel;
  hasSoc2Report: boolean;
  hasIso27001: boolean;
  contractRenewalDate: string | null;
  riskScore: number | null;
  riskRating: Rating | null;
  lastAssessedAt: string | null;
  owner: { id: string; name: string } | null;
  assessments: Array<{
    id: string;
    securityScore: number;
    privacyScore: number;
    resilienceScore: number;
    complianceScore: number;
    financialScore: number;
    riskScore: number;
    riskRating: string;
    summary: string | null;
    assessedAt: string;
  }>;
}

export interface RegUpdateItem {
  id: string;
  refId: string;
  regulator: string;
  jurisdiction: string;
  title: string;
  summary: string;
  impactLevel: RegImpactLevel;
  status: RegChangeStatus;
  impactNotes: string | null;
  effectiveDate: string | null;
  framework: { id: string; code: string; name: string } | null;
  owner: { id: string; name: string } | null;
}

export interface AuditorGrantItem {
  id: string;
  refId: string;
  firmName: string;
  auditorUserId: string;
  periodLabel: string;
  scopeNotes: string | null;
  expiresAt: string;
  revokedAt: string | null;
  auditorUser: { id: string; name: string; role: Role; isActive: boolean };
}

export interface PortalOverview {
  activeGrant: { refId: string; firmName: string; periodLabel: string; expiresAt: string; scopeNotes: string | null } | null;
  chainIntegrity: { valid: boolean; checked: number; brokenAtSeq: number | null };
  frameworks: FrameworkSummary[];
  approvedTests: Array<{
    id: string;
    refId: string;
    testType: TestType;
    periodLabel: string;
    conclusion: TestConclusion;
    sampleSize: number;
    populationSize: number;
    signedOffAt: string | null;
    control: { refId: string; title: string; isKey: boolean };
    preparer: { name: string };
    reviewer: { name: string } | null;
  }>;
  evidences: Array<{
    id: string;
    refId: string;
    title: string;
    originalName: string;
    sizeBytes: number;
    sha256: string;
    createdAt: string;
    control: { refId: string } | null;
    controlTest: { refId: string } | null;
  }>;
  publishedPolicies: Array<{ id: string; refId: string; title: string; category: string; version: number }>;
  ccmRuns: Array<{
    id: string;
    status: RuleRunStatus;
    recordsEvaluated: number;
    exceptionCount: number;
    passRate: number;
    resultHash: string;
    executedAt: string;
    rule: { refId: string; name: string; control: { refId: string } };
  }>;
}

export interface TestSampleItem {
  id: string;
  sampleIndex: number;
  itemRef: string;
  result: SampleResult;
  notes: string | null;
}

export interface ControlTestItem {
  id: string;
  refId: string;
  controlId: string;
  testType: TestType;
  periodLabel: string;
  procedures: string | null;
  populationSize: number;
  sampleSize: number;
  samplingMethod: SamplingMethod;
  samplingSeed: number;
  status: TestStatus;
  conclusion: TestConclusion;
  summaryNotes: string | null;
  preparerId: string;
  reviewerId: string | null;
  reviewNotes: string | null;
  submittedAt: string | null;
  signedOffAt: string | null;
  control: { id: string; refId: string; title: string; frequency?: ControlFrequency; isKey?: boolean };
  preparer: { id: string; name: string };
  reviewer: { id: string; name: string } | null;
  _count?: { samples: number; issues: number; evidences: number };
}

export interface ControlTestDetail extends ControlTestItem {
  samples: TestSampleItem[];
  issues: Array<{ id: string; refId: string; title: string; severity: IssueSeverity; status: IssueStatus }>;
  evidences: Array<{ id: string; refId: string; title: string; originalName: string; sha256: string; createdAt: string }>;
}

export interface ActionPlanItem {
  id: string;
  title: string;
  description: string | null;
  ownerId: string | null;
  owner: { id: string; name: string } | null;
  dueDate: string | null;
  status: ActionPlanStatus;
  completedAt: string | null;
}

export interface IssueItem {
  id: string;
  refId: string;
  title: string;
  description: string | null;
  source: IssueSource;
  severity: IssueSeverity;
  status: IssueStatus;
  rootCause: string | null;
  controlId: string | null;
  controlTestId: string | null;
  ownerId: string | null;
  dueDate: string | null;
  owner: { id: string; name: string } | null;
  control: { id: string; refId: string; title: string } | null;
  controlTest: { id: string; refId: string } | null;
  actionPlanTotal?: number;
  actionPlanDone?: number;
  isOverdue?: boolean;
}

export interface IssueDetail extends IssueItem {
  actionPlans: ActionPlanItem[];
  evidences: Array<{ id: string; refId: string; title: string; originalName: string; sha256: string; createdAt: string }>;
}

export interface EvidenceItem {
  id: string;
  refId: string;
  title: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
  uploadedBy: { id: string; name: string };
  control: { id: string; refId: string; title: string } | null;
  controlTest: { id: string; refId: string } | null;
  issue: { id: string; refId: string } | null;
}

export interface PbcItem {
  id: string;
  refId: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  status: PbcStatus;
  reviewNotes: string | null;
  assignee: { id: string; name: string } | null;
  control: { id: string; refId: string; title: string } | null;
  controlTest: { id: string; refId: string } | null;
  evidence: { id: string; refId: string; originalName: string; sha256: string } | null;
}

export interface AuditEventItem {
  id: string;
  seq: number;
  actorId: string | null;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  data: Record<string, unknown>;
  prevHash: string;
  hash: string;
  createdAt: string;
}

export interface Paginated<T> {
  total: number;
  page: number;
  pageSize: number;
  items: T[];
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly fieldErrors: Array<{ path: string; message: string }> = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Masks email PII for display in UI labels (e.g. a***e@example.com). */
export function maskEmail(email: string): string {
  const at = email.indexOf('@');
  if (at <= 0) return '***';
  const local = email.slice(0, at);
  const domain = email.slice(at);
  if (local.length <= 2) return `${local[0] ?? '*'}***${domain}`;
  return `${local[0]}***${local[local.length - 1]}${domain}`;
}

function readCsrfCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const cookies = document.cookie.split(';');
  for (const name of ['__Host-cm_csrf', 'cm_csrf']) {
    const prefix = `${name}=`;
    const match = cookies.map((c) => c.trim()).find((c) => c.startsWith(prefix));
    if (match) return decodeURIComponent(match.slice(prefix.length));
  }
  return null;
}

async function ensureCsrfToken(): Promise<string> {
  const existing = readCsrfCookie();
  if (existing) return existing;
  const res = await fetch('/api/auth/csrf', { credentials: 'same-origin', cache: 'no-store' });
  if (!res.ok) throw new ApiError(res.status, 'Unable to initialize security token');
  const body = (await res.json()) as { csrfToken?: string };
  if (!body.csrfToken) throw new ApiError(500, 'Security token missing');
  return body.csrfToken;
}

const MUTATING = new Set(['POST', 'PATCH', 'DELETE']);

export async function apiFetch<T>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown } = {},
): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {};

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (MUTATING.has(method)) {
    headers['X-CSRF-Token'] = await ensureCsrfToken();
  }

  const res = await fetch(`/api${path}`, {
    method,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (res.status === 204) return undefined as T;

  const contentType = res.headers.get('content-type') ?? '';
  const data = contentType.includes('application/json') ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    const message =
      (data && typeof data.message === 'string' ? data.message : null) ??
      (res.status === 401 ? 'Please sign in to continue' : 'Request failed');
    const fieldErrors = Array.isArray(data?.errors) ? data.errors : [];
    throw new ApiError(res.status, message, fieldErrors);
  }

  return data as T;
}

/** Multipart upload helper with automatic double-submit CSRF token header. */
export async function apiUpload<T>(path: string, formData: FormData): Promise<T> {
  const csrfToken = await ensureCsrfToken();
  const res = await fetch(`/api${path}`, {
    method: 'POST',
    headers: { 'X-CSRF-Token': csrfToken },
    credentials: 'same-origin',
    cache: 'no-store',
    body: formData,
  });

  const contentType = res.headers.get('content-type') ?? '';
  const data = contentType.includes('application/json') ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    const message = (data && typeof data.message === 'string' ? data.message : null) ?? 'Upload failed';
    const fieldErrors = Array.isArray(data?.errors) ? data.errors : [];
    throw new ApiError(res.status, message, fieldErrors);
  }
  return data as T;
}
