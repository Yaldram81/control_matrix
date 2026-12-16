// Opt-in realistic enterprise GRC demo dataset for local exploration.
// Refuses to run in production and generates a fresh random password unless DEMO_PASSWORD is set.
const { createHash, randomBytes } = require('node:crypto');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const argon2 = require('argon2');
const { PrismaClient } = require('@prisma/client');

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to seed demo data in production.');
  process.exit(1);
}

const envFile = join(__dirname, '..', '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL } },
});

function canonical(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  const keys = Object.keys(v).filter((k) => v[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
}

async function seedPhase2IfMissing(tenantId, adminId, users, risks, controls) {
  const existingRules = await prisma.monitorRule.count({ where: { tenantId } });
  if (existingRules > 0) return false;

  const sap = await prisma.dataConnector.create({
    data: {
      tenantId,
      name: 'SAP S/4HANA Production (Entitlements)',
      type: 'ERP_SAP',
      datasetType: 'USER_ENTITLEMENT',
      endpointHost: 'sap-prod.internal.acme',
      createdById: adminId,
    },
  });
  const wd = await prisma.dataConnector.create({
    data: {
      tenantId,
      name: 'Workday HRIS (Employee Lifecycle)',
      type: 'HRIS_WORKDAY',
      datasetType: 'EMPLOYEE_HR',
      endpointHost: 'api.workday.acme',
      createdById: adminId,
    },
  });
  const aws = await prisma.dataConnector.create({
    data: {
      tenantId,
      name: 'AWS Finance Production Account',
      type: 'CLOUD_AWS',
      datasetType: 'CLOUD_CONFIG',
      endpointHost: 'aws-fin-prod',
      createdById: adminId,
    },
  });

  const cByRef = new Map(controls.map((c) => [c.refId, c]));
  const rByRef = new Map(risks.map((r) => [r.refId, r]));

  const ruleSod = await prisma.monitorRule.create({
    data: {
      tenantId,
      refId: 'M-0001',
      name: 'SAP P2P Segregation of Duties Conflict Monitor',
      controlId: (cByRef.get('C-0001') || controls[0]).id,
      analyticType: 'SOD_CONFLICT',
      schedule: 'DAILY',
      severity: 'CRITICAL',
      createdById: adminId,
    },
  });
  const ruleTerm = await prisma.monitorRule.create({
    data: {
      tenantId,
      refId: 'M-0002',
      name: 'Terminated Employee Active Access Monitor',
      controlId: (cByRef.get('C-0004') || controls[0]).id,
      analyticType: 'TERMINATED_ACTIVE_ACCESS',
      schedule: 'HOURLY',
      severity: 'HIGH',
      createdById: adminId,
    },
  });
  await prisma.monitorRule.create({
    data: {
      tenantId,
      refId: 'M-0003',
      name: 'AWS Finance Cloud Encryption & Public Bucket Check',
      controlId: (cByRef.get('C-0006') || controls[0]).id,
      analyticType: 'CLOUD_MISCONFIGURATION',
      schedule: 'HOURLY',
      severity: 'HIGH',
      createdById: adminId,
    },
  });

  await prisma.kri.create({
    data: {
      tenantId,
      refId: 'KRI-0001',
      name: 'Active P2P SoD Conflicts in SAP',
      riskId: (rByRef.get('R-0001') || risks[0]).id,
      monitorRuleId: ruleSod.id,
      metricUnit: 'conflicts',
      greenMax: 0,
      amberMax: 1,
      ownerId: adminId,
    },
  });
  await prisma.kri.create({
    data: {
      tenantId,
      refId: 'KRI-0002',
      name: 'Terminated Employees with Active ERP Access',
      riskId: (rByRef.get('R-0004') || risks[0]).id,
      monitorRuleId: ruleTerm.id,
      metricUnit: 'accounts',
      greenMax: 0,
      amberMax: 0,
      ownerId: adminId,
    },
  });

  await prisma.attestationCampaign.create({
    data: {
      tenantId,
      refId: 'ATT-0001',
      title: 'Q4 2026 SOX 302 Sub-Certification',
      type: 'SOX_302',
      periodLabel: '2026-Q4',
      statement:
        'I certify that all key internal controls over financial reporting (ICFR) under my area of responsibility operated effectively during Q4 2026, and all known deficiencies have been disclosed.',
      dueDate: new Date(Date.now() + 14 * 86400_000),
      status: 'ACTIVE',
      createdById: adminId,
      items: {
        create: users.map((u) => ({ tenantId, recipientId: u.id })),
      },
    },
  });

  await prisma.tenantSequence.createMany({
    data: [
      { tenantId, name: 'rule', value: 3 },
      { tenantId, name: 'kri', value: 2 },
      { tenantId, name: 'campaign', value: 1 },
    ],
    skipDuplicates: true,
  });

  console.log(`Added Phase 2 demo data (3 connectors [${sap.name}, ${wd.name}, ${aws.name}], 3 CCM rules, 2 KRIs, 1 active SOX 302 campaign).`);
  return true;
}

async function main() {
  const existing = await prisma.user.findUnique({ where: { email: 'admin@acmeglobal.demo' } });
  if (existing) {
    const [users, risks, controls] = await Promise.all([
      prisma.user.findMany({ where: { tenantId: existing.tenantId, isActive: true } }),
      prisma.risk.findMany({ where: { tenantId: existing.tenantId, archivedAt: null } }),
      prisma.control.findMany({ where: { tenantId: existing.tenantId } }),
    ]);
    const added = await seedPhase2IfMissing(existing.tenantId, existing.id, users, risks, controls);
    if (!added) console.log('Demo workspace already has Phase 1 & Phase 2 data (admin@acmeglobal.demo). Skipping.');
    return;
  }

  const demoPassword = process.env.DEMO_PASSWORD || `cm-demo-${randomBytes(12).toString('base64url')}`;
  const passwordHash = await argon2.hash(demoPassword, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  const tenant = await prisma.tenant.create({ data: { name: 'Acme Global Financial' } });
  const [admin, auditor, owner] = await Promise.all([
    prisma.user.create({
      data: { tenantId: tenant.id, email: 'admin@acmeglobal.demo', name: 'Elena Vance (CAE / Admin)', role: 'ADMIN', passwordHash },
    }),
    prisma.user.create({
      data: { tenantId: tenant.id, email: 'auditor@acmeglobal.demo', name: 'Marcus Chen (Senior Auditor)', role: 'AUDITOR', passwordHash },
    }),
    prisma.user.create({
      data: { tenantId: tenant.id, email: 'owner@acmeglobal.demo', name: 'Priya Nair (Control Owner)', role: 'CONTROL_OWNER', passwordHash },
    }),
  ]);

  const na = await prisma.orgEntity.create({
    data: { tenantId: tenant.id, code: 'NA-HQ', name: 'Acme North America Inc.', region: 'North America' },
  });
  const emea = await prisma.orgEntity.create({
    data: { tenantId: tenant.id, code: 'EMEA-UK', name: 'Acme EMEA Ltd.', region: 'Europe & UK' },
  });

  const [p2p, o2c, itChg, itAcc] = await Promise.all([
    prisma.businessProcess.create({
      data: { tenantId: tenant.id, entityId: na.id, code: 'P2P', name: 'Procure to Pay', ownerId: owner.id, inScopeSox: true },
    }),
    prisma.businessProcess.create({
      data: { tenantId: tenant.id, entityId: emea.id, code: 'O2C', name: 'Order to Cash', ownerId: owner.id, inScopeSox: true },
    }),
    prisma.businessProcess.create({
      data: { tenantId: tenant.id, entityId: na.id, code: 'ITGC-CHG', name: 'IT Change Management', ownerId: owner.id, inScopeSox: true },
    }),
    prisma.businessProcess.create({
      data: { tenantId: tenant.id, entityId: na.id, code: 'ITGC-ACC', name: 'Logical Access & IAM', ownerId: owner.id, inScopeSox: true },
    }),
  ]);

  const riskDefs = [
    ['R-0001', 'Fraudulent vendor master bank-account modification', 'FRAUD', p2p.id, 4, 5, 2, 4, 'MITIGATE', 'OPEN'],
    ['R-0002', 'Duplicate or unauthorised wire disbursement', 'FINANCIAL', p2p.id, 4, 5, 2, 3, 'MITIGATE', 'MONITORING'],
    ['R-0003', 'Unapproved code deployed to financial ERP production', 'IT', itChg.id, 4, 5, 2, 3, 'MITIGATE', 'OPEN'],
    ['R-0004', 'Terminated employee retains privileged ERP/cloud access', 'IT', itAcc.id, 5, 4, 2, 3, 'MITIGATE', 'OPEN'],
    ['R-0005', 'Premature revenue recognition prior to delivery sign-off', 'FINANCIAL', o2c.id, 3, 5, 2, 3, 'MITIGATE', 'OPEN'],
    ['R-0006', 'Unencrypted cloud backup exposure of customer PII', 'COMPLIANCE', itAcc.id, 3, 5, 1, 4, 'MITIGATE', 'MONITORING'],
  ];

  const risks = [];
  for (const [refId, title, category, processId, likelihood, impact, residualLikelihood, residualImpact, treatment, status] of riskDefs) {
    risks.push(
      await prisma.risk.create({
        data: {
          tenantId: tenant.id,
          refId,
          title,
          category,
          processId,
          ownerId: owner.id,
          likelihood,
          impact,
          residualLikelihood,
          residualImpact,
          treatment,
          status,
          createdById: admin.id,
        },
      }),
    );
  }

  const ctrlDefs = [
    ['C-0001', 'Callback verification & dual approval on vendor bank changes', 'PREVENTIVE', 'IT_DEPENDENT_MANUAL', 'DAILY', true, p2p.id, 'ACTIVE'],
    ['C-0002', 'Automated 3-way PO/Receipt/Invoice match & dual wire release', 'PREVENTIVE', 'AUTOMATED', 'CONTINUOUS', true, p2p.id, 'ACTIVE'],
    ['C-0003', 'CI/CD branch protection & CAB ticket validation before prod deploy', 'PREVENTIVE', 'AUTOMATED', 'DAILY', true, itChg.id, 'ACTIVE'],
    ['C-0004', 'Quarterly privileged & terminated-user access certification', 'DETECTIVE', 'IT_DEPENDENT_MANUAL', 'QUARTERLY', true, itAcc.id, 'ACTIVE'],
    ['C-0005', 'Automated revenue cutoff reconciliation against shipping logs', 'DETECTIVE', 'AUTOMATED', 'MONTHLY', true, o2c.id, 'ACTIVE'],
    ['C-0006', 'Cloud KMS encryption & daily backup integrity check', 'PREVENTIVE', 'AUTOMATED', 'DAILY', false, itAcc.id, 'ACTIVE'],
  ];

  const controls = [];
  for (let i = 0; i < ctrlDefs.length; i++) {
    const [refId, title, type, nature, frequency, isKey, processId, status] = ctrlDefs[i];
    const c = await prisma.control.create({
      data: {
        tenantId: tenant.id,
        refId,
        title,
        type,
        nature,
        frequency,
        isKey,
        processId,
        ownerId: owner.id,
        status,
        createdById: admin.id,
      },
    });
    controls.push(c);
    await prisma.riskControl.create({ data: { tenantId: tenant.id, riskId: risks[i].id, controlId: c.id } });
  }

  // Map controls to seeded framework requirements where available
  const reqs = await prisma.requirement.findMany({ include: { framework: true } });
  const byKey = new Map(reqs.map((r) => [`${r.framework.code}:${r.code}`, r.id]));
  const mappings = [
    [0, 'COSO-2013:P10'],
    [1, 'COSO-2013:P10'],
    [2, 'ISO27001-2022:A.8.32'],
    [2, 'SOC2-TSC:CC8.1'],
    [2, 'SOX-ITGC:ITGC-CM'],
    [3, 'ISO27001-2022:A.5.18'],
    [3, 'ISO27001-2022:A.8.2'],
    [3, 'SOC2-TSC:CC6.3'],
    [3, 'SOX-ITGC:ITGC-AC'],
    [5, 'ISO27001-2022:A.8.13'],
    [5, 'ISO27001-2022:A.8.24'],
    [5, 'SOC2-TSC:A1.2'],
  ];
  for (const [ctrlIdx, key] of mappings) {
    const reqId = byKey.get(key);
    if (reqId) {
      await prisma.controlRequirement.createMany({
        data: [{ tenantId: tenant.id, controlId: controls[ctrlIdx].id, requirementId: reqId }],
        skipDuplicates: true,
      });
    }
  }

  // Control tests: 1 approved, 1 awaiting review
  await prisma.controlTest.create({
    data: {
      tenantId: tenant.id,
      refId: 'T-0001',
      controlId: controls[2].id,
      testType: 'TOE',
      periodLabel: '2026-Q3',
      procedures: 'Verify 100% of sampled prod releases had peer PR approval and linked CAB ticket.',
      populationSize: 48,
      sampleSize: 3,
      samplingMethod: 'RANDOM',
      samplingSeed: 202603,
      status: 'APPROVED',
      conclusion: 'EFFECTIVE',
      preparerId: auditor.id,
      reviewerId: admin.id,
      submittedAt: new Date(Date.now() - 10 * 86400_000),
      signedOffAt: new Date(Date.now() - 8 * 86400_000),
      reviewNotes: 'Samples verified against GitHub audit log and ServiceNow tickets.',
      samples: {
        create: [
          { tenantId: tenant.id, sampleIndex: 1, itemRef: 'Pop #7 (CHG004112)', result: 'PASS' },
          { tenantId: tenant.id, sampleIndex: 2, itemRef: 'Pop #21 (CHG004189)', result: 'PASS' },
          { tenantId: tenant.id, sampleIndex: 3, itemRef: 'Pop #44 (CHG004250)', result: 'PASS' },
        ],
      },
    },
  });

  const test2 = await prisma.controlTest.create({
    data: {
      tenantId: tenant.id,
      refId: 'T-0002',
      controlId: controls[3].id,
      testType: 'TOE',
      periodLabel: '2026-Q4',
      procedures: 'Inspect quarterly privileged access review sign-offs and reconcile against HR terminations.',
      populationSize: 4,
      sampleSize: 2,
      samplingMethod: 'RANDOM',
      samplingSeed: 202604,
      status: 'IN_REVIEW',
      conclusion: 'EFFECTIVE_WITH_EXCEPTIONS',
      preparerId: auditor.id,
      submittedAt: new Date(Date.now() - 86400_000),
      summaryNotes: 'One contractor account remained active 6 days past offboarding.',
      samples: {
        create: [
          { tenantId: tenant.id, sampleIndex: 1, itemRef: 'Pop #2 (Q3 UAR)', result: 'PASS' },
          { tenantId: tenant.id, sampleIndex: 2, itemRef: 'Pop #4 (Q4 UAR)', result: 'FAIL', notes: 'Late deprovisioning' },
        ],
      },
    },
  });

  // Issues + Action Plans
  await prisma.issue.create({
    data: {
      tenantId: tenant.id,
      refId: 'I-0001',
      title: 'Contractor deprovisioning SLA exceeded (6 days vs 24h policy)',
      source: 'CONTROL_TEST',
      severity: 'SIGNIFICANT_DEFICIENCY',
      status: 'IN_REMEDIATION',
      rootCause: 'Contractor offboarding feed was manual and omitted from automated HRIS-to-IdP webhook.',
      controlId: controls[3].id,
      controlTestId: test2.id,
      ownerId: owner.id,
      dueDate: new Date(Date.now() + 21 * 86400_000),
      createdById: auditor.id,
      actionPlans: {
        create: [
          { tenantId: tenant.id, title: 'Integrate contractor lifecycle into Workday -> Entra SCIM sync', ownerId: owner.id, status: 'IN_PROGRESS' },
          { tenantId: tenant.id, title: 'Perform interim weekly reconciliation until automation live', ownerId: owner.id, status: 'COMPLETED', completedAt: new Date() },
        ],
      },
    },
  });

  // PBC Requests
  await prisma.evidenceRequest.create({
    data: {
      tenantId: tenant.id,
      refId: 'PBC-0001',
      title: 'Q4 Vendor Bank Change Approval Log & Callback Evidence',
      description: 'Export of all vendor bank account modifications from SAP/ERP for Q4 2026 with dual-approval timestamps.',
      controlId: controls[0].id,
      assigneeId: owner.id,
      dueDate: new Date(Date.now() + 7 * 86400_000),
      status: 'OPEN',
      createdById: auditor.id,
    },
  });

  // Advance sequences so subsequent UI creations continue cleanly
  await prisma.tenantSequence.createMany({
    data: [
      { tenantId: tenant.id, name: 'risk', value: 6 },
      { tenantId: tenant.id, name: 'control', value: 6 },
      { tenantId: tenant.id, name: 'test', value: 2 },
      { tenantId: tenant.id, name: 'issue', value: 1 },
      { tenantId: tenant.id, name: 'pbc', value: 1 },
    ],
  });

  // Genesis hash-chained audit event
  const createdAt = new Date();
  const prevHash = '0'.repeat(64);
  const event = {
    tenantId: tenant.id,
    seq: 1,
    actorId: admin.id,
    action: 'tenant.demo_seeded',
    entityType: 'tenant',
    entityId: tenant.id,
    data: { name: tenant.name, risks: 6, controls: 6, tests: 2, issues: 1 },
    prevHash,
    createdAt,
  };
  const hash = createHash('sha256')
    .update(canonical({ ...event, createdAt: createdAt.toISOString() }), 'utf8')
    .digest('hex');
  await prisma.auditEvent.create({ data: { ...event, hash } });

  await seedPhase2IfMissing(tenant.id, admin.id, [admin, auditor, owner], risks, controls);

  console.log('Seeded demo workspace: Acme Global Financial');
  console.log('  Admin:         admin@acmeglobal.demo');
  console.log('  Auditor:       auditor@acmeglobal.demo');
  console.log('  Control Owner: owner@acmeglobal.demo');
  console.log(`  Password:      ${demoPassword}`);
}

main()
  .catch((err) => {
    console.error('Demo seed failed:', err.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
