-- CreateEnum
CREATE TYPE "EngagementStatus" AS ENUM ('PLANNED', 'FIELDWORK', 'REPORTING', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "WorkpaperStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'APPROVED');

-- CreateEnum
CREATE TYPE "FindingSeverity" AS ENUM ('OBSERVATION', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "FindingStatus" AS ENUM ('DRAFT', 'OPEN', 'REMEDIATED', 'CLOSED');

-- CreateEnum
CREATE TYPE "PolicyStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'APPROVED', 'PUBLISHED', 'RETIRED');

-- CreateEnum
CREATE TYPE "WaiverStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED');

-- CreateTable
CREATE TABLE "audit_engagements" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ref_id" VARCHAR(16) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "audit_year" INTEGER NOT NULL DEFAULT 2026,
    "scope" TEXT,
    "risk_rating" VARCHAR(16) NOT NULL DEFAULT 'HIGH',
    "status" "EngagementStatus" NOT NULL DEFAULT 'PLANNED',
    "process_id" UUID,
    "lead_auditor_id" UUID,
    "budget_hours" INTEGER NOT NULL DEFAULT 80,
    "actual_hours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "start_date" DATE,
    "end_date" DATE,
    "executive_summary" TEXT,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "audit_engagements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workpapers" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ref_id" VARCHAR(16) NOT NULL,
    "engagement_id" UUID NOT NULL,
    "control_id" UUID,
    "title" VARCHAR(200) NOT NULL,
    "procedures" TEXT,
    "observations" TEXT,
    "conclusion" TEXT,
    "hours_spent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" "WorkpaperStatus" NOT NULL DEFAULT 'DRAFT',
    "preparer_id" UUID NOT NULL,
    "reviewer_id" UUID,
    "signed_off_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workpapers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_findings" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ref_id" VARCHAR(16) NOT NULL,
    "engagement_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "severity" "FindingSeverity" NOT NULL,
    "status" "FindingStatus" NOT NULL DEFAULT 'OPEN',
    "criteria" TEXT,
    "condition" TEXT,
    "cause" TEXT,
    "effect" TEXT,
    "recommendation" TEXT,
    "management_response" TEXT,
    "linked_issue_id" UUID,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "audit_findings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "policies" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ref_id" VARCHAR(16) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "summary" TEXT,
    "content" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" "PolicyStatus" NOT NULL DEFAULT 'DRAFT',
    "owner_id" UUID,
    "effective_date" DATE,
    "review_date" DATE,
    "approved_at" TIMESTAMP(3),
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "policy_controls" (
    "policy_id" UUID NOT NULL,
    "control_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,

    CONSTRAINT "policy_controls_pkey" PRIMARY KEY ("policy_id","control_id")
);

-- CreateTable
CREATE TABLE "policy_exceptions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ref_id" VARCHAR(16) NOT NULL,
    "policy_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "justification" TEXT NOT NULL,
    "compensating_controls" TEXT NOT NULL,
    "status" "WaiverStatus" NOT NULL DEFAULT 'PENDING',
    "requester_id" UUID NOT NULL,
    "approver_id" UUID,
    "decision_notes" TEXT,
    "expires_at" DATE NOT NULL,
    "decided_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "policy_exceptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_interaction_logs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "feature" VARCHAR(48) NOT NULL,
    "prompt" TEXT NOT NULL,
    "response" JSONB NOT NULL,
    "citations" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_interaction_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "audit_engagements_tenant_id_status_idx" ON "audit_engagements"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "audit_engagements_tenant_id_ref_id_key" ON "audit_engagements"("tenant_id", "ref_id");

-- CreateIndex
CREATE INDEX "workpapers_tenant_id_engagement_id_idx" ON "workpapers"("tenant_id", "engagement_id");

-- CreateIndex
CREATE UNIQUE INDEX "workpapers_tenant_id_ref_id_key" ON "workpapers"("tenant_id", "ref_id");

-- CreateIndex
CREATE INDEX "audit_findings_tenant_id_engagement_id_idx" ON "audit_findings"("tenant_id", "engagement_id");

-- CreateIndex
CREATE UNIQUE INDEX "audit_findings_tenant_id_ref_id_key" ON "audit_findings"("tenant_id", "ref_id");

-- CreateIndex
CREATE INDEX "policies_tenant_id_status_idx" ON "policies"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "policies_tenant_id_ref_id_key" ON "policies"("tenant_id", "ref_id");

-- CreateIndex
CREATE INDEX "policy_controls_tenant_id_idx" ON "policy_controls"("tenant_id");

-- CreateIndex
CREATE INDEX "policy_exceptions_tenant_id_status_idx" ON "policy_exceptions"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "policy_exceptions_tenant_id_ref_id_key" ON "policy_exceptions"("tenant_id", "ref_id");

-- CreateIndex
CREATE INDEX "ai_interaction_logs_tenant_id_created_at_idx" ON "ai_interaction_logs"("tenant_id", "created_at");

-- AddForeignKey
ALTER TABLE "audit_engagements" ADD CONSTRAINT "audit_engagements_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_engagements" ADD CONSTRAINT "audit_engagements_process_id_fkey" FOREIGN KEY ("process_id") REFERENCES "business_processes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_engagements" ADD CONSTRAINT "audit_engagements_lead_auditor_id_fkey" FOREIGN KEY ("lead_auditor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workpapers" ADD CONSTRAINT "workpapers_engagement_id_fkey" FOREIGN KEY ("engagement_id") REFERENCES "audit_engagements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workpapers" ADD CONSTRAINT "workpapers_control_id_fkey" FOREIGN KEY ("control_id") REFERENCES "controls"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workpapers" ADD CONSTRAINT "workpapers_preparer_id_fkey" FOREIGN KEY ("preparer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workpapers" ADD CONSTRAINT "workpapers_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_findings" ADD CONSTRAINT "audit_findings_engagement_id_fkey" FOREIGN KEY ("engagement_id") REFERENCES "audit_engagements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_findings" ADD CONSTRAINT "audit_findings_linked_issue_id_fkey" FOREIGN KEY ("linked_issue_id") REFERENCES "issues"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policies" ADD CONSTRAINT "policies_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policies" ADD CONSTRAINT "policies_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policy_controls" ADD CONSTRAINT "policy_controls_policy_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "policies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policy_controls" ADD CONSTRAINT "policy_controls_control_id_fkey" FOREIGN KEY ("control_id") REFERENCES "controls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policy_exceptions" ADD CONSTRAINT "policy_exceptions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policy_exceptions" ADD CONSTRAINT "policy_exceptions_policy_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "policies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policy_exceptions" ADD CONSTRAINT "policy_exceptions_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policy_exceptions" ADD CONSTRAINT "policy_exceptions_approver_id_fkey" FOREIGN KEY ("approver_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_interaction_logs" ADD CONSTRAINT "ai_interaction_logs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

