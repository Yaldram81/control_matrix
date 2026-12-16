import type { AnalyticType, DatasetType } from '@controlmatrix/shared';

export interface AnalyticExceptionFinding {
  recordKey: string;
  summary: string;
  details: Record<string, unknown>;
}

export interface AnalyticResult {
  recordsEvaluated: number;
  findings: AnalyticExceptionFinding[];
  requiredDatasets: DatasetType[];
}

export type DatasetMap = Partial<Record<DatasetType, Array<Record<string, unknown>>>>;

export const ANALYTIC_METADATA: Record<
  AnalyticType,
  { label: string; description: string; requiredDatasets: DatasetType[]; defaultParams: Record<string, unknown> }
> = {
  SOD_CONFLICT: {
    label: 'Segregation of Duties (SoD) Conflicts',
    description: 'Detects users holding toxic combinations of ERP/financial roles simultaneously.',
    requiredDatasets: ['USER_ENTITLEMENT'],
    defaultParams: {
      conflictPairs: [
        ['VENDOR_MASTER_MAINTAIN', 'PAYMENT_APPROVE'],
        ['JE_CREATE', 'JE_POST'],
        ['USER_ADMIN', 'AUDIT_LOG_ADMIN'],
      ],
    },
  },
  TERMINATED_ACTIVE_ACCESS: {
    label: 'Terminated Users with Active Access',
    description: 'Cross-checks HRIS termination records against active IAM / ERP entitlements.',
    requiredDatasets: ['EMPLOYEE_HR', 'USER_ENTITLEMENT'],
    defaultParams: { graceDays: 1 },
  },
  JOURNAL_ENTRY_ANOMALY: {
    label: 'Journal Entry Anomalies (Weekend / Round / Self-Approved)',
    description: 'Flags manual journal entries posted on weekends, round amounts above threshold, or self-approved.',
    requiredDatasets: ['JOURNAL_ENTRY'],
    defaultParams: { amountThreshold: 10000, roundMultiple: 1000 },
  },
  DUPLICATE_PAYMENT: {
    label: 'Duplicate Vendor Payments',
    description: 'Detects duplicate payments to the same vendor for identical amounts within the lookback window.',
    requiredDatasets: ['VENDOR_PAYMENT'],
    defaultParams: { windowDays: 7 },
  },
  UNAPPROVED_PROD_CHANGE: {
    label: 'Unapproved Production Changes',
    description: 'Flags production deployments missing an approved change ticket or deployed by the author.',
    requiredDatasets: ['CHANGE_TICKET'],
    defaultParams: {},
  },
  CLOUD_MISCONFIGURATION: {
    label: 'Cloud Security Misconfigurations',
    description: 'Detects public storage buckets, disabled encryption at rest, or missing MFA enforcement.',
    requiredDatasets: ['CLOUD_CONFIG'],
    defaultParams: {},
  },
};

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : v === null || v === undefined ? '' : String(v);
}

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Pure, deterministic CCM analytics evaluator.
 * Runs inside the application boundary with zero dynamic code eval (safe by design).
 */
export function runAnalytic(
  analyticType: AnalyticType,
  datasets: DatasetMap,
  params: Record<string, unknown> = {},
): AnalyticResult {
  const meta = ANALYTIC_METADATA[analyticType];
  const merged = { ...meta.defaultParams, ...params };
  const findings: AnalyticExceptionFinding[] = [];

  if (analyticType === 'SOD_CONFLICT') {
    const rows = datasets.USER_ENTITLEMENT ?? [];
    const pairs = Array.isArray(merged.conflictPairs)
      ? (merged.conflictPairs as Array<[string, string]>)
      : (meta.defaultParams.conflictPairs as Array<[string, string]>);

    const rolesByUser = new Map<string, { roles: Set<string>; system: string; name: string }>();
    for (const r of rows) {
      if (str(r.status).toUpperCase() === 'REVOKED' || str(r.status).toUpperCase() === 'DISABLED') continue;
      const uid = str(r.userId || r.email);
      if (!uid) continue;
      const entry = rolesByUser.get(uid) ?? { roles: new Set<string>(), system: str(r.system || 'ERP'), name: str(r.userName || uid) };
      const roleList = Array.isArray(r.roles) ? r.roles.map(str) : [str(r.role)];
      for (const role of roleList) if (role) entry.roles.add(role.toUpperCase());
      rolesByUser.set(uid, entry);
    }

    for (const [uid, info] of rolesByUser.entries()) {
      for (const [a, b] of pairs) {
        if (info.roles.has(a.toUpperCase()) && info.roles.has(b.toUpperCase())) {
          findings.push({
            recordKey: `${uid}:${a}+${b}`,
            summary: `SoD conflict for ${info.name}: holds both ${a} and ${b} in ${info.system}`,
            details: { userId: uid, userName: info.name, system: info.system, conflictingRoles: [a, b] },
          });
        }
      }
    }
    return { recordsEvaluated: rows.length, findings, requiredDatasets: meta.requiredDatasets };
  }

  if (analyticType === 'TERMINATED_ACTIVE_ACCESS') {
    const hrRows = datasets.EMPLOYEE_HR ?? [];
    const entRows = datasets.USER_ENTITLEMENT ?? [];
    const graceDays = num(merged.graceDays);
    const now = Date.now();

    const terminated = new Map<string, { name: string; terminatedAt: string }>();
    for (const emp of hrRows) {
      if (str(emp.status).toUpperCase() !== 'TERMINATED') continue;
      const key = str(emp.email || emp.employeeId).toLowerCase();
      if (!key) continue;
      const termDate = str(emp.terminatedAt);
      if (termDate) {
        const ageDays = (now - Date.parse(termDate)) / 86_400_000;
        if (Number.isFinite(ageDays) && ageDays < graceDays) continue;
      }
      terminated.set(key, { name: str(emp.name || key), terminatedAt: termDate });
    }

    for (const ent of entRows) {
      if (str(ent.status).toUpperCase() !== 'ACTIVE') continue;
      const key = str(ent.email || ent.userId).toLowerCase();
      const term = terminated.get(key);
      if (term) {
        findings.push({
          recordKey: `${key}:${str(ent.system || 'IAM')}`,
          summary: `Terminated user ${term.name} still has ACTIVE access in ${str(ent.system || 'IAM')}`,
          details: {
            email: key,
            employeeName: term.name,
            terminatedAt: term.terminatedAt,
            system: str(ent.system || 'IAM'),
            role: str(ent.role),
          },
        });
      }
    }
    return { recordsEvaluated: hrRows.length + entRows.length, findings, requiredDatasets: meta.requiredDatasets };
  }

  if (analyticType === 'JOURNAL_ENTRY_ANOMALY') {
    const rows = datasets.JOURNAL_ENTRY ?? [];
    const threshold = num(merged.amountThreshold) || 10000;
    const roundMultiple = num(merged.roundMultiple) || 1000;

    for (const je of rows) {
      const id = str(je.entryId || je.id);
      const amount = Math.abs(num(je.amount));
      const isManual = je.isManual !== false;
      const reasons: string[] = [];

      if (je.createdBy && je.approvedBy && str(je.createdBy).toLowerCase() === str(je.approvedBy).toLowerCase()) {
        reasons.push('self-approved');
      }
      const postedAt = str(je.postedAt);
      if (postedAt) {
        const d = new Date(postedAt);
        const day = d.getUTCDay();
        if (!Number.isNaN(day) && (day === 0 || day === 6)) reasons.push('weekend posting');
      }
      if (isManual && amount >= threshold && roundMultiple > 0 && amount % roundMultiple === 0) {
        reasons.push(`round manual amount ($${amount.toLocaleString()})`);
      }

      if (reasons.length > 0) {
        findings.push({
          recordKey: id || `je-${findings.length + 1}`,
          summary: `JE ${id}: ${reasons.join(', ')}`,
          details: { entryId: id, amount, postedAt, createdBy: je.createdBy, approvedBy: je.approvedBy, reasons },
        });
      }
    }
    return { recordsEvaluated: rows.length, findings, requiredDatasets: meta.requiredDatasets };
  }

  if (analyticType === 'DUPLICATE_PAYMENT') {
    const rows = datasets.VENDOR_PAYMENT ?? [];
    const windowDays = num(merged.windowDays) || 7;
    const seen = new Map<string, Array<{ paymentId: string; dateMs: number; invoiceRef: string }>>();

    for (const p of rows) {
      const vendorId = str(p.vendorId);
      const amount = num(p.amount);
      const paymentId = str(p.paymentId || p.id);
      const invoiceRef = str(p.invoiceRef);
      const dateMs = Date.parse(str(p.paymentDate)) || 0;
      const bucketKey = `${vendorId}|${amount.toFixed(2)}`;
      const prior = seen.get(bucketKey) ?? [];

      const dup = prior.find(
        (prev) =>
          (invoiceRef && prev.invoiceRef && invoiceRef === prev.invoiceRef) ||
          (dateMs > 0 && prev.dateMs > 0 && Math.abs(dateMs - prev.dateMs) <= windowDays * 86_400_000),
      );
      if (dup) {
        findings.push({
          recordKey: `${paymentId}:${dup.paymentId}`,
          summary: `Duplicate payment ${paymentId} matches ${dup.paymentId} (Vendor ${vendorId}, $${amount.toFixed(2)})`,
          details: { vendorId, amount, paymentId, matchingPaymentId: dup.paymentId, invoiceRef },
        });
      }
      prior.push({ paymentId, dateMs, invoiceRef });
      seen.set(bucketKey, prior);
    }
    return { recordsEvaluated: rows.length, findings, requiredDatasets: meta.requiredDatasets };
  }

  if (analyticType === 'UNAPPROVED_PROD_CHANGE') {
    const rows = datasets.CHANGE_TICKET ?? [];
    for (const chg of rows) {
      if (str(chg.environment).toUpperCase() !== 'PROD') continue;
      const id = str(chg.changeId || chg.deploymentId);
      const reasons: string[] = [];
      if (!chg.cabApproved || str(chg.ticketStatus).toUpperCase() !== 'APPROVED') {
        reasons.push('missing CAB approval');
      }
      if (chg.author && chg.deployer && str(chg.author).toLowerCase() === str(chg.deployer).toLowerCase()) {
        reasons.push('author self-deployed to PROD');
      }
      if (reasons.length > 0) {
        findings.push({
          recordKey: id || `chg-${findings.length + 1}`,
          summary: `Prod change ${id}: ${reasons.join(', ')}`,
          details: { changeId: id, repo: chg.repo, author: chg.author, deployer: chg.deployer, reasons },
        });
      }
    }
    return { recordsEvaluated: rows.length, findings, requiredDatasets: meta.requiredDatasets };
  }

  // CLOUD_MISCONFIGURATION
  const rows = datasets.CLOUD_CONFIG ?? [];
  for (const res of rows) {
    const id = str(res.resourceId);
    const issues: string[] = [];
    if (res.publicAccess === true) issues.push('public access enabled');
    if (res.encryptionEnabled === false) issues.push('encryption at rest disabled');
    if (res.mfaEnforced === false) issues.push('MFA not enforced');
    if (issues.length > 0) {
      findings.push({
        recordKey: id || `cloud-${findings.length + 1}`,
        summary: `Cloud resource ${id} (${str(res.resourceType)}): ${issues.join(', ')}`,
        details: { resourceId: id, resourceType: res.resourceType, account: res.account, issues },
      });
    }
  }
  return { recordsEvaluated: rows.length, findings, requiredDatasets: meta.requiredDatasets };
}
