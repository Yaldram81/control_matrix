/**
 * Deterministic tenant-isolated GRC intelligence helpers for:
 *  - Framework requirement auto-mapping suggestions (with confidence & matched terms)
 *  - Control & test procedure drafting from risks/narratives
 */

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'over', 'under', 'all', 'are', 'was',
  'were', 'has', 'have', 'had', 'not', 'but', 'can', 'will', 'may', 'our', 'any', 'per', 'via', 'its',
]);

/** Expands GRC domain synonyms so control prose matches formal standard terminology. */
const SYNONYMS: Record<string, string[]> = {
  access: ['iam', 'entitlement', 'privilege', 'privileged', 'login', 'user', 'role', 'rbac', 'terminated', 'deprovisioning', 'authentication', 'mfa'],
  change: ['deploy', 'deployment', 'release', 'cab', 'cicd', 'branch', 'code', 'program', 'production', 'ticket'],
  backup: ['recovery', 'restore', 'dr', 'continuity', 'resilience', 'snapshot'],
  cryptography: ['encrypt', 'encryption', 'kms', 'tls', 'key', 'aes', 'cipher'],
  logging: ['log', 'logs', 'audit', 'trail', 'siem', 'monitor', 'monitoring', 'anomaly', 'anomalies'],
  risk: ['assessment', 'fraud', 'threat', 'vulnerability', 'scoring', 'appetite'],
  policy: ['policies', 'standard', 'procedure', 'procedures', 'governance'],
  incident: ['breach', 'response', 'alert', 'triage', 'escalation'],
  vendor: ['supplier', 'third', 'supply', 'payment', 'wire', 'bank', 'invoice', 'procurement', 'p2p'],
  control: ['controls', 'approval', 'reconciliation', 'review', 'certification', 'dual', 'segregation', 'sod'],
};

const REVERSE_SYNONYM = new Map<string, string>();
for (const [canonical, list] of Object.entries(SYNONYMS)) {
  REVERSE_SYNONYM.set(canonical, canonical);
  for (const w of list) REVERSE_SYNONYM.set(w, canonical);
}

export function extractGrcConcepts(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));

  const concepts = new Set<string>();
  for (const w of words) {
    concepts.add(w);
    const canon = REVERSE_SYNONYM.get(w);
    if (canon) concepts.add(canon);
  }
  return concepts;
}

export interface RequirementCandidate {
  id: string;
  code: string;
  title: string;
  frameworkCode: string;
  frameworkName: string;
}

export interface MappingSuggestion {
  requirementId: string;
  frameworkCode: string;
  requirementCode: string;
  requirementTitle: string;
  confidencePct: number;
  matchedConcepts: string[];
}

export function rankFrameworkMappings(
  controlText: string,
  candidates: RequirementCandidate[],
  limit = 6,
): MappingSuggestion[] {
  const controlConcepts = extractGrcConcepts(controlText);
  if (controlConcepts.size === 0) return [];

  const scored: MappingSuggestion[] = [];
  for (const req of candidates) {
    const reqConcepts = extractGrcConcepts(`${req.code} ${req.title}`);
    const matched = [...reqConcepts].filter((c) => controlConcepts.has(c));
    if (matched.length === 0) continue;

    // Bonus weight for canonical GRC domain matches
    const canonicalHits = matched.filter((m) => m in SYNONYMS).length;
    const rawRatio = (matched.length + canonicalHits * 1.2) / Math.max(reqConcepts.size, 3);
    const confidencePct = Math.min(96, Math.max(35, Math.round(rawRatio * 85)));

    scored.push({
      requirementId: req.id,
      frameworkCode: req.frameworkCode,
      requirementCode: req.code,
      requirementTitle: req.title,
      confidencePct,
      matchedConcepts: matched.slice(0, 5),
    });
  }

  return scored.sort((a, b) => b.confidencePct - a.confidencePct).slice(0, limit);
}

export interface ControlDraft {
  aiGenerated: true;
  title: string;
  objective: string;
  description: string;
  recommendedType: 'PREVENTIVE' | 'DETECTIVE' | 'CORRECTIVE';
  recommendedNature: 'AUTOMATED' | 'IT_DEPENDENT_MANUAL' | 'MANUAL';
  recommendedFrequency: 'CONTINUOUS' | 'DAILY' | 'MONTHLY' | 'QUARTERLY';
  testOfDesignProcedure: string;
  testOfEffectivenessProcedure: string;
}

export function buildControlDraft(subject: string, category?: string): ControlDraft {
  const concepts = extractGrcConcepts(`${subject} ${category ?? ''}`);

  if (concepts.has('access')) {
    return {
      aiGenerated: true,
      title: `Automated IAM & Privileged Access Review — ${subject.slice(0, 80)}`,
      objective: `Ensure only authorised, active personnel retain least-privilege access related to: ${subject}.`,
      description:
        'Identity governance workflow enforces manager approval prior to granting access, automatic revocation within 24 hours of HR termination, and quarterly user access recertification.',
      recommendedType: 'PREVENTIVE',
      recommendedNature: 'AUTOMATED',
      recommendedFrequency: 'QUARTERLY',
      testOfDesignProcedure:
        'Walk through one recent onboarding, role-change, and termination event to confirm HRIS-to-IdP deprovisioning and approval gates operate as designed.',
      testOfEffectivenessProcedure:
        'Obtain the full population of quarterly access reviews and terminated users for the audit period; sample per AICPA guidance and verify timely sign-off and revocation within 24 hours.',
    };
  }

  if (concepts.has('change')) {
    return {
      aiGenerated: true,
      title: `Change Approval & Separation of Duties Gate — ${subject.slice(0, 80)}`,
      objective: `Prevent unauthorised or untested changes from reaching production for: ${subject}.`,
      description:
        'CI/CD pipeline enforces peer code review, automated test execution, linked CAB change ticket approval, and restricts production deployment to automated service principals (no developer self-deployment).',
      recommendedType: 'PREVENTIVE',
      recommendedNature: 'AUTOMATED',
      recommendedFrequency: 'DAILY',
      testOfDesignProcedure:
        'Inspect repository branch-protection rules and CI/CD deployment permissions; trace one sample release from commit to production.',
      testOfEffectivenessProcedure:
        'Extract the full population of production deployments for the period; sample 25 changes and verify peer approval, passing build checks, approved CAB ticket, and segregation between author and deployer.',
    };
  }

  if (concepts.has('vendor') || category === 'FRAUD' || category === 'FINANCIAL') {
    return {
      aiGenerated: true,
      title: `Dual Authorisation & Reconciliation Control — ${subject.slice(0, 80)}`,
      objective: `Prevent and detect unauthorised financial transactions or master-data manipulation related to: ${subject}.`,
      description:
        'System enforces strict Segregation of Duties between record creation and approval, mandatory independent callback verification for bank-detail changes, and automated threshold escalation.',
      recommendedType: 'PREVENTIVE',
      recommendedNature: 'IT_DEPENDENT_MANUAL',
      recommendedFrequency: 'DAILY',
      testOfDesignProcedure:
        'Inspect ERP role matrices for SoD restrictions and perform a walkthrough of one end-to-end transaction including independent reviewer sign-off.',
      testOfEffectivenessProcedure:
        'Reconcile transaction population totals to the general ledger (IPE check), select an AICPA sample, and inspect documentary evidence of dual approval prior to execution.',
    };
  }

  return {
    aiGenerated: true,
    title: `Supervisory Review & Monitoring Control — ${subject.slice(0, 80)}`,
    objective: `Mitigate risk exposure by ensuring timely prevention and detection for: ${subject}.`,
    description:
      'Designated control owner executes documented verification procedures on schedule, reviews automated exception reports, documents evidence in the Evidence Vault, and escalates anomalies within SLA.',
    recommendedType: 'DETECTIVE',
    recommendedNature: 'IT_DEPENDENT_MANUAL',
    recommendedFrequency: 'MONTHLY',
    testOfDesignProcedure:
      'Inquire of the control owner, inspect documented SOPs, and trace one execution instance to verify control attributes address the stated risk.',
    testOfEffectivenessProcedure:
      'Obtain the complete list of periodic executions, select a representative sample, and re-perform verification against source reports to confirm timely execution and exception resolution.',
  };
}
