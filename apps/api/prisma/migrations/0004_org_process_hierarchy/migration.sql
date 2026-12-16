-- AlterTable
ALTER TABLE "controls" ADD COLUMN     "process_id" UUID;

-- AlterTable
ALTER TABLE "risks" ADD COLUMN     "process_id" UUID;

-- CreateTable
CREATE TABLE "org_entities" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(24) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "region" VARCHAR(80),
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "org_entities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_processes" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "entity_id" UUID NOT NULL,
    "code" VARCHAR(24) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "owner_id" UUID,
    "in_scope_sox" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "business_processes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "org_entities_tenant_id_idx" ON "org_entities"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "org_entities_tenant_id_code_key" ON "org_entities"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "business_processes_tenant_id_entity_id_idx" ON "business_processes"("tenant_id", "entity_id");

-- CreateIndex
CREATE UNIQUE INDEX "business_processes_tenant_id_code_key" ON "business_processes"("tenant_id", "code");

-- AddForeignKey
ALTER TABLE "risks" ADD CONSTRAINT "risks_process_id_fkey" FOREIGN KEY ("process_id") REFERENCES "business_processes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "controls" ADD CONSTRAINT "controls_process_id_fkey" FOREIGN KEY ("process_id") REFERENCES "business_processes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_entities" ADD CONSTRAINT "org_entities_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_processes" ADD CONSTRAINT "business_processes_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_processes" ADD CONSTRAINT "business_processes_entity_id_fkey" FOREIGN KEY ("entity_id") REFERENCES "org_entities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_processes" ADD CONSTRAINT "business_processes_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

