import type { DatasetType } from '@controlmatrix/shared';

/**
 * Generates realistic normalized Common Data Model extracts for local connector syncs.
 * Each dataset contains both compliant records and representative audit anomalies.
 */
export function generateSampleDataset(datasetType: DatasetType): Array<Record<string, unknown>> {
  switch (datasetType) {
    case 'USER_ENTITLEMENT':
      return [
        { userId: 'u-101', email: 'm.rivera@corp.test', userName: 'Maya Rivera', system: 'SAP S/4HANA', role: 'VENDOR_MASTER_MAINTAIN', status: 'ACTIVE' },
        { userId: 'u-101', email: 'm.rivera@corp.test', userName: 'Maya Rivera', system: 'SAP S/4HANA', role: 'PAYMENT_APPROVE', status: 'ACTIVE' },
        { userId: 'u-102', email: 'd.kim@corp.test', userName: 'Daniel Kim', system: 'SAP S/4HANA', role: 'AP_READ_ONLY', status: 'ACTIVE' },
        { userId: 'u-103', email: 'k.patel@corp.test', userName: 'Kiran Patel', system: 'SAP S/4HANA', role: 'JE_CREATE', status: 'ACTIVE' },
        { userId: 'u-104', email: 't.brooks@corp.test', userName: 'Taylor Brooks', system: 'SAP S/4HANA', role: 'TREASURY_ADMIN', status: 'ACTIVE' },
        { userId: 'u-105', email: 'j.smith@corp.test', userName: 'Jordan Smith', system: 'Entra ID', role: 'FINANCE_USER', status: 'REVOKED' },
      ];

    case 'EMPLOYEE_HR':
      return [
        { employeeId: 'E-101', email: 'm.rivera@corp.test', name: 'Maya Rivera', status: 'ACTIVE', department: 'Procurement' },
        { employeeId: 'E-102', email: 'd.kim@corp.test', name: 'Daniel Kim', status: 'ACTIVE', department: 'Finance' },
        { employeeId: 'E-104', email: 't.brooks@corp.test', name: 'Taylor Brooks', status: 'TERMINATED', terminatedAt: '2026-11-28T17:00:00Z', department: 'Treasury' },
        { employeeId: 'E-105', email: 'j.smith@corp.test', name: 'Jordan Smith', status: 'TERMINATED', terminatedAt: '2026-11-15T17:00:00Z', department: 'Finance' },
      ];

    case 'JOURNAL_ENTRY':
      return [
        { entryId: 'JE-2026-8801', amount: 4215.40, isManual: true, postedAt: '2026-12-09T14:22:00Z', createdBy: 'k.patel', approvedBy: 'm.chen' },
        { entryId: 'JE-2026-8802', amount: 18940.00, isManual: false, postedAt: '2026-12-10T08:00:00Z', createdBy: 'erp-batch', approvedBy: 'erp-batch' },
        { entryId: 'JE-2026-8803', amount: 75000.00, isManual: true, postedAt: '2026-12-12T22:15:00Z', createdBy: 'a.jones', approvedBy: 'a.jones' },
        { entryId: 'JE-2026-8804', amount: 6120.75, isManual: true, postedAt: '2026-12-11T11:05:00Z', createdBy: 'd.kim', approvedBy: 'm.chen' },
      ];

    case 'VENDOR_PAYMENT':
      return [
        { paymentId: 'PAY-9001', vendorId: 'V-442', amount: 12400.00, invoiceRef: 'INV-2026-501', paymentDate: '2026-12-02' },
        { paymentId: 'PAY-9002', vendorId: 'V-819', amount: 3850.50, invoiceRef: 'INV-2026-502', paymentDate: '2026-12-03' },
        { paymentId: 'PAY-9003', vendorId: 'V-442', amount: 12400.00, invoiceRef: 'INV-2026-501', paymentDate: '2026-12-05' },
        { paymentId: 'PAY-9004', vendorId: 'V-905', amount: 22100.00, invoiceRef: 'INV-2026-509', paymentDate: '2026-12-06' },
      ];

    case 'CHANGE_TICKET':
      return [
        { changeId: 'CHG-5101', environment: 'PROD', repo: 'erp-billing', cabApproved: true, ticketStatus: 'APPROVED', author: 'dev.lee', deployer: 'ci-runner' },
        { changeId: 'CHG-5102', environment: 'PROD', repo: 'erp-ledger', cabApproved: false, ticketStatus: 'EMERGENCY_DRAFT', author: 'dev.alex', deployer: 'dev.alex' },
        { changeId: 'CHG-5103', environment: 'STAGING', repo: 'erp-ledger', cabApproved: false, ticketStatus: 'DRAFT', author: 'dev.alex', deployer: 'dev.alex' },
        { changeId: 'CHG-5104', environment: 'PROD', repo: 'iam-sync', cabApproved: true, ticketStatus: 'APPROVED', author: 'dev.sam', deployer: 'ci-runner' },
      ];

    case 'CLOUD_CONFIG':
      return [
        { resourceId: 's3-prod-gl-exports', resourceType: 'S3_BUCKET', account: 'aws-fin-prod', publicAccess: true, encryptionEnabled: false, mfaEnforced: true },
        { resourceId: 's3-prod-audit-vault', resourceType: 'S3_BUCKET', account: 'aws-fin-prod', publicAccess: false, encryptionEnabled: true, mfaEnforced: true },
        { resourceId: 'rds-erp-primary', resourceType: 'RDS_POSTGRES', account: 'aws-fin-prod', publicAccess: false, encryptionEnabled: true, mfaEnforced: true },
      ];
  }
}
