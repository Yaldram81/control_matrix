-- CreateEnum
CREATE TYPE "TestType" AS ENUM ('TOD', 'TOE');

-- CreateEnum
CREATE TYPE "TestStatus" AS ENUM ('PLANNED', 'IN_PROGRESS', 'IN_REVIEW', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "TestConclusion" AS ENUM ('PENDING', 'EFFECTIVE', 'EFFECTIVE_WITH_EXCEPTIONS', 'INEFFECTIVE');

-- CreateEnum
CREATE TYPE "SamplingMethod" AS ENUM ('RANDOM', 'SYSTEMATIC', 'HAPHAZARD', 'JUDGMENTAL');

-- CreateEnum
CREATE TYPE "SampleResult" AS ENUM ('PENDING', 'PASS', 'FAIL', 'NA');

-- CreateEnum
CREATE TYPE "IssueSource" AS ENUM ('CONTROL_TEST', 'SELF_IDENTIFIED', 'INTERNAL_AUDIT', 'EXTERNAL_AUDIT', 'CONTINUOUS_MONITORING');

-- CreateEnum
CREATE TYPE "IssueSeverity" AS ENUM ('OBSERVATION', 'CONTROL_DEFICIENCY', 'SIGNIFICANT_DEFICIENCY', 'MATERIAL_WEAKNESS');

-- CreateEnum
CREATE TYPE "IssueStatus" AS ENUM ('OPEN', 'IN_REMEDIATION', 'PENDING_RETEST', 'CLOSED', 'RISK_ACCEPTED');

-- CreateEnum
CREATE TYPE "ActionPlanStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'COMPLETED');

-- CreateEnum
CREATE TYPE "PbcStatus" AS ENUM ('OPEN', 'SUBMITTED', 'ACCEPTED', 'REJECTED');

-- CreateTable
CREATE TABLE "control_tests" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ref_id" VARCHAR(16) NOT NULL,
    "control_id" UUID NOT NULL,
    "test_type" "TestType" NOT NULL,
    "period_label" VARCHAR(40) NOT NULL,
    "procedures" TEXT,
    "population_size" INTEGER NOT NULL DEFAULT 1,
    "sample_size" INTEGER NOT NULL DEFAULT 1,
    "sampling_method" "SamplingMethod" NOT NULL DEFAULT 'RANDOM',
    "sampling_seed" INTEGER NOT NULL,
    "status" "TestStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "conclusion" "TestConclusion" NOT NULL DEFAULT 'PENDING',
    "summary_notes" TEXT,
    "preparer_id" UUID NOT NULL,
    "reviewer_id" UUID,
    "review_notes" TEXT,
    "submitted_at" TIMESTAMP(3),
    "signed_off_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "control_tests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "test_samples" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "control_test_id" UUID NOT NULL,
    "sample_index" INTEGER NOT NULL,
    "item_ref" VARCHAR(120) NOT NULL,
    "result" "SampleResult" NOT NULL DEFAULT 'PENDING',
    "notes" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "test_samples_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "issues" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ref_id" VARCHAR(16) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "source" "IssueSource" NOT NULL DEFAULT 'CONTROL_TEST',
    "severity" "IssueSeverity" NOT NULL,
    "status" "IssueStatus" NOT NULL DEFAULT 'OPEN',
    "root_cause" TEXT,
    "control_id" UUID,
    "control_test_id" UUID,
    "owner_id" UUID,
    "due_date" DATE,
    "closed_at" TIMESTAMP(3),
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "issues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "action_plans" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "issue_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "owner_id" UUID,
    "due_date" DATE,
    "status" "ActionPlanStatus" NOT NULL DEFAULT 'OPEN',
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "action_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evidences" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ref_id" VARCHAR(16) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "original_name" VARCHAR(255) NOT NULL,
    "storage_key" VARCHAR(128) NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "control_id" UUID,
    "control_test_id" UUID,
    "issue_id" UUID,
    "uploaded_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "evidences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evidence_requests" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ref_id" VARCHAR(16) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "control_id" UUID,
    "control_test_id" UUID,
    "assignee_id" UUID,
    "due_date" DATE,
    "status" "PbcStatus" NOT NULL DEFAULT 'OPEN',
    "evidence_id" UUID,
    "review_notes" TEXT,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "evidence_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "control_tests_tenant_id_control_id_idx" ON "control_tests"("tenant_id", "control_id");

-- CreateIndex
CREATE INDEX "control_tests_tenant_id_status_idx" ON "control_tests"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "control_tests_tenant_id_ref_id_key" ON "control_tests"("tenant_id", "ref_id");

-- CreateIndex
CREATE INDEX "test_samples_tenant_id_idx" ON "test_samples"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "test_samples_control_test_id_sample_index_key" ON "test_samples"("control_test_id", "sample_index");

-- CreateIndex
CREATE INDEX "issues_tenant_id_status_idx" ON "issues"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "issues_tenant_id_severity_idx" ON "issues"("tenant_id", "severity");

-- CreateIndex
CREATE UNIQUE INDEX "issues_tenant_id_ref_id_key" ON "issues"("tenant_id", "ref_id");

-- CreateIndex
CREATE INDEX "action_plans_tenant_id_issue_id_idx" ON "action_plans"("tenant_id", "issue_id");

-- CreateIndex
CREATE UNIQUE INDEX "evidences_storage_key_key" ON "evidences"("storage_key");

-- CreateIndex
CREATE INDEX "evidences_tenant_id_control_id_idx" ON "evidences"("tenant_id", "control_id");

-- CreateIndex
CREATE INDEX "evidences_tenant_id_control_test_id_idx" ON "evidences"("tenant_id", "control_test_id");

-- CreateIndex
CREATE INDEX "evidences_tenant_id_issue_id_idx" ON "evidences"("tenant_id", "issue_id");

-- CreateIndex
CREATE UNIQUE INDEX "evidences_tenant_id_ref_id_key" ON "evidences"("tenant_id", "ref_id");

-- CreateIndex
CREATE INDEX "evidence_requests_tenant_id_status_idx" ON "evidence_requests"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "evidence_requests_tenant_id_ref_id_key" ON "evidence_requests"("tenant_id", "ref_id");

-- AddForeignKey
ALTER TABLE "control_tests" ADD CONSTRAINT "control_tests_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "control_tests" ADD CONSTRAINT "control_tests_control_id_fkey" FOREIGN KEY ("control_id") REFERENCES "controls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "control_tests" ADD CONSTRAINT "control_tests_preparer_id_fkey" FOREIGN KEY ("preparer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "control_tests" ADD CONSTRAINT "control_tests_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_samples" ADD CONSTRAINT "test_samples_control_test_id_fkey" FOREIGN KEY ("control_test_id") REFERENCES "control_tests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issues" ADD CONSTRAINT "issues_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issues" ADD CONSTRAINT "issues_control_id_fkey" FOREIGN KEY ("control_id") REFERENCES "controls"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issues" ADD CONSTRAINT "issues_control_test_id_fkey" FOREIGN KEY ("control_test_id") REFERENCES "control_tests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issues" ADD CONSTRAINT "issues_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "action_plans" ADD CONSTRAINT "action_plans_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "action_plans" ADD CONSTRAINT "action_plans_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_control_id_fkey" FOREIGN KEY ("control_id") REFERENCES "controls"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_control_test_id_fkey" FOREIGN KEY ("control_test_id") REFERENCES "control_tests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issues"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_requests" ADD CONSTRAINT "evidence_requests_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_requests" ADD CONSTRAINT "evidence_requests_control_id_fkey" FOREIGN KEY ("control_id") REFERENCES "controls"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_requests" ADD CONSTRAINT "evidence_requests_control_test_id_fkey" FOREIGN KEY ("control_test_id") REFERENCES "control_tests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_requests" ADD CONSTRAINT "evidence_requests_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_requests" ADD CONSTRAINT "evidence_requests_evidence_id_fkey" FOREIGN KEY ("evidence_id") REFERENCES "evidences"("id") ON DELETE SET NULL ON UPDATE CASCADE;

