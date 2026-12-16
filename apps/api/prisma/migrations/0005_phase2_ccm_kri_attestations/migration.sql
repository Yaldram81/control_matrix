-- CreateEnum
CREATE TYPE "ConnectorType" AS ENUM ('ERP_SAP', 'IAM_ENTRA', 'HRIS_WORKDAY', 'ITSM_SERVICENOW', 'CLOUD_AWS', 'DEVOPS_GITHUB', 'CSV_FEED');

-- CreateEnum
CREATE TYPE "DatasetType" AS ENUM ('USER_ENTITLEMENT', 'EMPLOYEE_HR', 'JOURNAL_ENTRY', 'VENDOR_PAYMENT', 'CHANGE_TICKET', 'CLOUD_CONFIG');

-- CreateEnum
CREATE TYPE "AnalyticType" AS ENUM ('SOD_CONFLICT', 'TERMINATED_ACTIVE_ACCESS', 'JOURNAL_ENTRY_ANOMALY', 'DUPLICATE_PAYMENT', 'UNAPPROVED_PROD_CHANGE', 'CLOUD_MISCONFIGURATION');

-- CreateEnum
CREATE TYPE "RuleSchedule" AS ENUM ('ON_DEMAND', 'HOURLY', 'DAILY', 'WEEKLY');

-- CreateEnum
CREATE TYPE "RuleRunStatus" AS ENUM ('PASSED', 'EXCEPTIONS_FOUND', 'ERROR');

-- CreateEnum
CREATE TYPE "ExceptionStatus" AS ENUM ('OPEN', 'INVESTIGATING', 'RESOLVED', 'FALSE_POSITIVE', 'SUPPRESSED', 'ESCALATED');

-- CreateEnum
CREATE TYPE "ExceptionSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "KriStatus" AS ENUM ('GREEN', 'AMBER', 'RED');

-- CreateEnum
CREATE TYPE "AttestationType" AS ENUM ('SOX_302', 'CONTROL_OWNER', 'POLICY');

-- CreateEnum
CREATE TYPE "CampaignStatus" AS ENUM ('DRAFT', 'ACTIVE', 'CLOSED');

-- CreateEnum
CREATE TYPE "AttestationDecision" AS ENUM ('PENDING', 'ATTESTED', 'ATTESTED_WITH_EXCEPTIONS', 'DECLINED');

-- CreateTable
CREATE TABLE "data_connectors" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "type" "ConnectorType" NOT NULL,
    "dataset_type" "DatasetType" NOT NULL,
    "endpoint_host" VARCHAR(200),
    "description" TEXT,
    "status" VARCHAR(24) NOT NULL DEFAULT 'HEALTHY',
    "last_sync_at" TIMESTAMP(3),
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "data_connectors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "data_snapshots" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "connector_id" UUID NOT NULL,
    "dataset_type" "DatasetType" NOT NULL,
    "record_count" INTEGER NOT NULL,
    "payload_hash" CHAR(64) NOT NULL,
    "records" JSONB NOT NULL,
    "ingested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "data_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "monitor_rules" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ref_id" VARCHAR(16) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "control_id" UUID NOT NULL,
    "analytic_type" "AnalyticType" NOT NULL,
    "schedule" "RuleSchedule" NOT NULL DEFAULT 'DAILY',
    "severity" "ExceptionSeverity" NOT NULL DEFAULT 'HIGH',
    "params" JSONB NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 1,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "last_run_at" TIMESTAMP(3),
    "last_health" INTEGER,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "monitor_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rule_runs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "rule_id" UUID NOT NULL,
    "rule_version" INTEGER NOT NULL,
    "status" "RuleRunStatus" NOT NULL,
    "records_evaluated" INTEGER NOT NULL,
    "exception_count" INTEGER NOT NULL,
    "pass_rate" INTEGER NOT NULL,
    "snapshot_hashes" JSONB NOT NULL,
    "result_hash" CHAR(64) NOT NULL,
    "executed_by_id" UUID,
    "executed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rule_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "monitor_exceptions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ref_id" VARCHAR(16) NOT NULL,
    "rule_id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "record_key" VARCHAR(160) NOT NULL,
    "summary" VARCHAR(400) NOT NULL,
    "details" JSONB NOT NULL,
    "severity" "ExceptionSeverity" NOT NULL,
    "status" "ExceptionStatus" NOT NULL DEFAULT 'OPEN',
    "justification" TEXT,
    "assignee_id" UUID,
    "escalated_issue_id" UUID,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "monitor_exceptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kris" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ref_id" VARCHAR(16) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "risk_id" UUID NOT NULL,
    "monitor_rule_id" UUID,
    "metric_unit" VARCHAR(32) NOT NULL DEFAULT 'exceptions',
    "green_max" DOUBLE PRECISION NOT NULL,
    "amber_max" DOUBLE PRECISION NOT NULL,
    "current_value" DOUBLE PRECISION,
    "status" "KriStatus" NOT NULL DEFAULT 'GREEN',
    "owner_id" UUID,
    "last_measured_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "kris_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kri_measurements" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "kri_id" UUID NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "status" "KriStatus" NOT NULL,
    "notes" TEXT,
    "measured_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "kri_measurements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attestation_campaigns" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ref_id" VARCHAR(16) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "type" "AttestationType" NOT NULL,
    "period_label" VARCHAR(40) NOT NULL,
    "statement" TEXT NOT NULL,
    "due_date" DATE,
    "status" "CampaignStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attestation_campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attestation_items" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "campaign_id" UUID NOT NULL,
    "recipient_id" UUID NOT NULL,
    "decision" "AttestationDecision" NOT NULL DEFAULT 'PENDING',
    "response_notes" TEXT,
    "signature_hash" CHAR(64),
    "signed_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attestation_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "data_connectors_tenant_id_dataset_type_idx" ON "data_connectors"("tenant_id", "dataset_type");

-- CreateIndex
CREATE INDEX "data_snapshots_tenant_id_dataset_type_ingested_at_idx" ON "data_snapshots"("tenant_id", "dataset_type", "ingested_at");

-- CreateIndex
CREATE INDEX "monitor_rules_tenant_id_control_id_idx" ON "monitor_rules"("tenant_id", "control_id");

-- CreateIndex
CREATE UNIQUE INDEX "monitor_rules_tenant_id_ref_id_key" ON "monitor_rules"("tenant_id", "ref_id");

-- CreateIndex
CREATE INDEX "rule_runs_tenant_id_rule_id_executed_at_idx" ON "rule_runs"("tenant_id", "rule_id", "executed_at");

-- CreateIndex
CREATE INDEX "monitor_exceptions_tenant_id_status_idx" ON "monitor_exceptions"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "monitor_exceptions_tenant_id_rule_id_idx" ON "monitor_exceptions"("tenant_id", "rule_id");

-- CreateIndex
CREATE UNIQUE INDEX "monitor_exceptions_tenant_id_ref_id_key" ON "monitor_exceptions"("tenant_id", "ref_id");

-- CreateIndex
CREATE INDEX "kris_tenant_id_risk_id_idx" ON "kris"("tenant_id", "risk_id");

-- CreateIndex
CREATE UNIQUE INDEX "kris_tenant_id_ref_id_key" ON "kris"("tenant_id", "ref_id");

-- CreateIndex
CREATE INDEX "kri_measurements_tenant_id_kri_id_measured_at_idx" ON "kri_measurements"("tenant_id", "kri_id", "measured_at");

-- CreateIndex
CREATE INDEX "attestation_campaigns_tenant_id_status_idx" ON "attestation_campaigns"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "attestation_campaigns_tenant_id_ref_id_key" ON "attestation_campaigns"("tenant_id", "ref_id");

-- CreateIndex
CREATE INDEX "attestation_items_tenant_id_recipient_id_idx" ON "attestation_items"("tenant_id", "recipient_id");

-- CreateIndex
CREATE UNIQUE INDEX "attestation_items_campaign_id_recipient_id_key" ON "attestation_items"("campaign_id", "recipient_id");

-- AddForeignKey
ALTER TABLE "data_connectors" ADD CONSTRAINT "data_connectors_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_snapshots" ADD CONSTRAINT "data_snapshots_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_snapshots" ADD CONSTRAINT "data_snapshots_connector_id_fkey" FOREIGN KEY ("connector_id") REFERENCES "data_connectors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "monitor_rules" ADD CONSTRAINT "monitor_rules_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "monitor_rules" ADD CONSTRAINT "monitor_rules_control_id_fkey" FOREIGN KEY ("control_id") REFERENCES "controls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rule_runs" ADD CONSTRAINT "rule_runs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rule_runs" ADD CONSTRAINT "rule_runs_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "monitor_rules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "monitor_exceptions" ADD CONSTRAINT "monitor_exceptions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "monitor_exceptions" ADD CONSTRAINT "monitor_exceptions_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "monitor_rules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "monitor_exceptions" ADD CONSTRAINT "monitor_exceptions_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "rule_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "monitor_exceptions" ADD CONSTRAINT "monitor_exceptions_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "monitor_exceptions" ADD CONSTRAINT "monitor_exceptions_escalated_issue_id_fkey" FOREIGN KEY ("escalated_issue_id") REFERENCES "issues"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kris" ADD CONSTRAINT "kris_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kris" ADD CONSTRAINT "kris_risk_id_fkey" FOREIGN KEY ("risk_id") REFERENCES "risks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kris" ADD CONSTRAINT "kris_monitor_rule_id_fkey" FOREIGN KEY ("monitor_rule_id") REFERENCES "monitor_rules"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kris" ADD CONSTRAINT "kris_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kri_measurements" ADD CONSTRAINT "kri_measurements_kri_id_fkey" FOREIGN KEY ("kri_id") REFERENCES "kris"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attestation_campaigns" ADD CONSTRAINT "attestation_campaigns_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attestation_items" ADD CONSTRAINT "attestation_items_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "attestation_campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attestation_items" ADD CONSTRAINT "attestation_items_recipient_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

