-- CreateEnum
CREATE TYPE "VendorTier" AS ENUM ('TIER_1_CRITICAL', 'TIER_2_HIGH', 'TIER_3_MEDIUM', 'TIER_4_LOW');

-- CreateEnum
CREATE TYPE "VendorStatus" AS ENUM ('ONBOARDING', 'ACTIVE', 'UNDER_REVIEW', 'OFFBOARDING', 'TERMINATED');

-- CreateEnum
CREATE TYPE "DataAccessLevel" AS ENUM ('NONE', 'INTERNAL', 'CONFIDENTIAL', 'PII_REGULATED');

-- CreateEnum
CREATE TYPE "RegChangeStatus" AS ENUM ('NEW', 'ASSESSING', 'APPLICABLE', 'IMPLEMENTED', 'NOT_APPLICABLE');

-- CreateEnum
CREATE TYPE "RegImpactLevel" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'EXTERNAL_AUDITOR';

-- CreateTable
CREATE TABLE "vendors" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ref_id" VARCHAR(16) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "tier" "VendorTier" NOT NULL,
    "status" "VendorStatus" NOT NULL DEFAULT 'ACTIVE',
    "data_access" "DataAccessLevel" NOT NULL DEFAULT 'INTERNAL',
    "has_soc2_report" BOOLEAN NOT NULL DEFAULT false,
    "has_iso27001" BOOLEAN NOT NULL DEFAULT false,
    "contract_renewal_date" DATE,
    "risk_score" SMALLINT,
    "risk_rating" VARCHAR(16),
    "last_assessed_at" TIMESTAMP(3),
    "owner_id" UUID,
    "notes" TEXT,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vendors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_assessments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "security_score" SMALLINT NOT NULL,
    "privacy_score" SMALLINT NOT NULL,
    "resilience_score" SMALLINT NOT NULL,
    "compliance_score" SMALLINT NOT NULL,
    "financial_score" SMALLINT NOT NULL,
    "risk_score" SMALLINT NOT NULL,
    "risk_rating" VARCHAR(16) NOT NULL,
    "summary" TEXT,
    "assessed_by_id" UUID NOT NULL,
    "assessed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vendor_assessments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "regulatory_updates" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ref_id" VARCHAR(16) NOT NULL,
    "source_key" VARCHAR(80),
    "regulator" VARCHAR(80) NOT NULL,
    "jurisdiction" VARCHAR(80) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "summary" TEXT NOT NULL,
    "impact_level" "RegImpactLevel" NOT NULL DEFAULT 'HIGH',
    "status" "RegChangeStatus" NOT NULL DEFAULT 'NEW',
    "impact_notes" TEXT,
    "effective_date" DATE,
    "framework_id" UUID,
    "owner_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "regulatory_updates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "external_auditor_grants" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ref_id" VARCHAR(16) NOT NULL,
    "firm_name" VARCHAR(160) NOT NULL,
    "auditor_user_id" UUID NOT NULL,
    "period_label" VARCHAR(40) NOT NULL,
    "scope_notes" TEXT,
    "expires_at" DATE NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "granted_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "external_auditor_grants_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "vendors_tenant_id_tier_idx" ON "vendors"("tenant_id", "tier");

-- CreateIndex
CREATE UNIQUE INDEX "vendors_tenant_id_ref_id_key" ON "vendors"("tenant_id", "ref_id");

-- CreateIndex
CREATE INDEX "vendor_assessments_tenant_id_vendor_id_assessed_at_idx" ON "vendor_assessments"("tenant_id", "vendor_id", "assessed_at");

-- CreateIndex
CREATE INDEX "regulatory_updates_tenant_id_status_idx" ON "regulatory_updates"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "regulatory_updates_tenant_id_ref_id_key" ON "regulatory_updates"("tenant_id", "ref_id");

-- CreateIndex
CREATE UNIQUE INDEX "regulatory_updates_tenant_id_source_key_key" ON "regulatory_updates"("tenant_id", "source_key");

-- CreateIndex
CREATE INDEX "external_auditor_grants_tenant_id_auditor_user_id_idx" ON "external_auditor_grants"("tenant_id", "auditor_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "external_auditor_grants_tenant_id_ref_id_key" ON "external_auditor_grants"("tenant_id", "ref_id");

-- AddForeignKey
ALTER TABLE "vendors" ADD CONSTRAINT "vendors_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendors" ADD CONSTRAINT "vendors_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_assessments" ADD CONSTRAINT "vendor_assessments_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "regulatory_updates" ADD CONSTRAINT "regulatory_updates_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "regulatory_updates" ADD CONSTRAINT "regulatory_updates_framework_id_fkey" FOREIGN KEY ("framework_id") REFERENCES "frameworks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "regulatory_updates" ADD CONSTRAINT "regulatory_updates_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "external_auditor_grants" ADD CONSTRAINT "external_auditor_grants_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "external_auditor_grants" ADD CONSTRAINT "external_auditor_grants_auditor_user_id_fkey" FOREIGN KEY ("auditor_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

