import { runAnalytic } from './analytics-engine';

describe('CCM analytics engine', () => {
  it('detects Segregation of Duties conflicts', () => {
    const res = runAnalytic('SOD_CONFLICT', {
      USER_ENTITLEMENT: [
        { userId: 'u1', userName: 'Alice', system: 'SAP', role: 'VENDOR_MASTER_MAINTAIN', status: 'ACTIVE' },
        { userId: 'u1', userName: 'Alice', system: 'SAP', role: 'PAYMENT_APPROVE', status: 'ACTIVE' },
        { userId: 'u2', userName: 'Bob', system: 'SAP', role: 'PAYMENT_APPROVE', status: 'ACTIVE' },
      ],
    });
    expect(res.recordsEvaluated).toBe(3);
    expect(res.findings).toHaveLength(1);
    expect(res.findings[0]!.summary).toContain('Alice');
  });

  it('detects terminated employees retaining active access', () => {
    const res = runAnalytic('TERMINATED_ACTIVE_ACCESS', {
      EMPLOYEE_HR: [
        { email: 'former@corp.test', name: 'Former Emp', status: 'TERMINATED', terminatedAt: '2026-01-01T00:00:00Z' },
        { email: 'active@corp.test', name: 'Active Emp', status: 'ACTIVE' },
      ],
      USER_ENTITLEMENT: [
        { email: 'former@corp.test', system: 'SAP', role: 'AP_CLERK', status: 'ACTIVE' },
        { email: 'active@corp.test', system: 'SAP', role: 'AP_CLERK', status: 'ACTIVE' },
      ],
    });
    expect(res.findings).toHaveLength(1);
    expect(res.findings[0]!.summary).toContain('Former Emp');
  });

  it('detects weekend, round-amount, and self-approved journal entries', () => {
    const res = runAnalytic('JOURNAL_ENTRY_ANOMALY', {
      JOURNAL_ENTRY: [
        { entryId: 'JE-1', amount: 50000, isManual: true, postedAt: '2026-12-12T15:00:00Z', createdBy: 'jdoe', approvedBy: 'jdoe' },
        { entryId: 'JE-2', amount: 1234.56, isManual: true, postedAt: '2026-12-15T10:00:00Z', createdBy: 'a', approvedBy: 'b' },
      ],
    });
    expect(res.findings).toHaveLength(1);
    expect(res.findings[0]!.details.reasons).toEqual(
      expect.arrayContaining(['self-approved', 'weekend posting']),
    );
  });

  it('detects duplicate vendor payments within window', () => {
    const res = runAnalytic('DUPLICATE_PAYMENT', {
      VENDOR_PAYMENT: [
        { paymentId: 'PAY-1', vendorId: 'V-100', amount: 15000, invoiceRef: 'INV-9', paymentDate: '2026-12-01' },
        { paymentId: 'PAY-2', vendorId: 'V-100', amount: 15000, invoiceRef: 'INV-9', paymentDate: '2026-12-03' },
        { paymentId: 'PAY-3', vendorId: 'V-100', amount: 8000, invoiceRef: 'INV-10', paymentDate: '2026-12-04' },
      ],
    });
    expect(res.findings).toHaveLength(1);
    expect(res.findings[0]!.recordKey).toBe('PAY-2:PAY-1');
  });

  it('detects unapproved prod changes and cloud misconfigurations', () => {
    const chg = runAnalytic('UNAPPROVED_PROD_CHANGE', {
      CHANGE_TICKET: [
        { changeId: 'CHG-1', environment: 'PROD', cabApproved: false, ticketStatus: 'DRAFT', author: 'dev1', deployer: 'dev1' },
        { changeId: 'CHG-2', environment: 'PROD', cabApproved: true, ticketStatus: 'APPROVED', author: 'dev1', deployer: 'ci-bot' },
      ],
    });
    expect(chg.findings).toHaveLength(1);

    const cloud = runAnalytic('CLOUD_MISCONFIGURATION', {
      CLOUD_CONFIG: [
        { resourceId: 's3-finance-exports', resourceType: 'S3_BUCKET', publicAccess: true, encryptionEnabled: false },
        { resourceId: 's3-vault-prod', resourceType: 'S3_BUCKET', publicAccess: false, encryptionEnabled: true },
      ],
    });
    expect(cloud.findings).toHaveLength(1);
    expect(cloud.findings[0]!.summary).toContain('public access enabled');
  });
});
