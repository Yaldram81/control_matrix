import { Body, Controller, Get, Injectable, Module, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import {
  createVendorAssessmentSchema,
  createVendorSchema,
  scoreVendorAssessment,
  updateVendorSchema,
  type CreateVendorAssessmentInput,
  type CreateVendorInput,
  type UpdateVendorInput,
} from '@controlmatrix/shared';
import { AuditModule } from '../audit/audit.module';
import { AuditService } from '../audit/audit.service';
import { AuthContext, CurrentAuth, RequirePermissions } from '../common/auth-context';
import { nextRefId } from '../common/ref-id';
import { UuidParam } from '../common/uuid-param';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PrismaService } from '../prisma/prisma.module';
import { UsersModule, UsersService } from '../users/users.module';

function toDate(value: string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return new Date(`${value}T00:00:00.000Z`);
}

@Injectable()
export class VendorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly users: UsersService,
  ) {}

  list(tenantId: string) {
    return this.prisma.vendor.findMany({
      where: { tenantId },
      orderBy: [{ tier: 'asc' }, { refId: 'asc' }],
      include: {
        owner: { select: { id: true, name: true } },
        assessments: { orderBy: { assessedAt: 'desc' }, take: 3 },
      },
    });
  }

  async create(auth: AuthContext, input: CreateVendorInput) {
    await this.users.assertTenantUser(auth.tenantId, input.ownerId);
    return this.prisma.$transaction(async (tx) => {
      const refId = await nextRefId(tx, auth.tenantId, 'vendor', 'VND');
      const vendor = await tx.vendor.create({
        data: {
          tenantId: auth.tenantId,
          refId,
          name: input.name,
          category: input.category,
          tier: input.tier,
          dataAccess: input.dataAccess,
          hasSoc2Report: input.hasSoc2Report,
          hasIso27001: input.hasIso27001,
          contractRenewalDate: toDate(input.contractRenewalDate) ?? null,
          ownerId: input.ownerId ?? auth.userId,
          notes: input.notes ?? null,
          createdById: auth.userId,
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'vendor.created',
        entityType: 'vendor',
        entityId: vendor.id,
        data: { refId, name: vendor.name, tier: vendor.tier, dataAccess: vendor.dataAccess },
      });
      return vendor;
    });
  }

  async update(auth: AuthContext, id: string, input: UpdateVendorInput) {
    const existing = await this.prisma.vendor.findFirst({ where: { id, tenantId: auth.tenantId } });
    if (!existing) throw new NotFoundException('Vendor not found');
    if (input.ownerId !== undefined) await this.users.assertTenantUser(auth.tenantId, input.ownerId);

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.vendor.update({
        where: { id: existing.id },
        data: {
          ...(input.tier !== undefined ? { tier: input.tier } : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(input.dataAccess !== undefined ? { dataAccess: input.dataAccess } : {}),
          ...(input.hasSoc2Report !== undefined ? { hasSoc2Report: input.hasSoc2Report } : {}),
          ...(input.hasIso27001 !== undefined ? { hasIso27001: input.hasIso27001 } : {}),
          ...(input.contractRenewalDate !== undefined ? { contractRenewalDate: toDate(input.contractRenewalDate) } : {}),
          ...(input.ownerId !== undefined ? { ownerId: input.ownerId } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'vendor.updated',
        entityType: 'vendor',
        entityId: id,
        data: { refId: existing.refId, status: updated.status, tier: updated.tier },
      });
      return updated;
    });
  }

  async assess(auth: AuthContext, vendorId: string, input: CreateVendorAssessmentInput) {
    const vendor = await this.prisma.vendor.findFirst({ where: { id: vendorId, tenantId: auth.tenantId } });
    if (!vendor) throw new NotFoundException('Vendor not found');

    const { riskScore, riskRating } = scoreVendorAssessment(input);

    return this.prisma.$transaction(async (tx) => {
      const assessment = await tx.vendorAssessment.create({
        data: {
          tenantId: auth.tenantId,
          vendorId: vendor.id,
          securityScore: input.securityScore,
          privacyScore: input.privacyScore,
          resilienceScore: input.resilienceScore,
          complianceScore: input.complianceScore,
          financialScore: input.financialScore,
          riskScore,
          riskRating,
          summary: input.summary ?? null,
          assessedById: auth.userId,
        },
      });
      await tx.vendor.update({
        where: { id: vendor.id },
        data: { riskScore, riskRating, lastAssessedAt: assessment.assessedAt },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'vendor.assessed',
        entityType: 'vendor',
        entityId: vendor.id,
        data: { refId: vendor.refId, riskScore, riskRating },
      });
      return assessment;
    });
  }
}

@Controller('vendors')
export class VendorsController {
  constructor(private readonly vendors: VendorsService) {}

  @Get()
  @RequirePermissions('vendor:read')
  list(@CurrentAuth() auth: AuthContext) {
    return this.vendors.list(auth.tenantId);
  }

  @Post()
  @RequirePermissions('vendor:write')
  create(@CurrentAuth() auth: AuthContext, @Body(new ZodValidationPipe(createVendorSchema)) body: CreateVendorInput) {
    return this.vendors.create(auth, body);
  }

  @Patch(':id')
  @RequirePermissions('vendor:write')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body(new ZodValidationPipe(updateVendorSchema)) body: UpdateVendorInput,
  ) {
    return this.vendors.update(auth, id, body);
  }

  @Post(':id/assessments')
  @RequirePermissions('vendor:write')
  assess(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body(new ZodValidationPipe(createVendorAssessmentSchema)) body: CreateVendorAssessmentInput,
  ) {
    return this.vendors.assess(auth, id, body);
  }
}

@Module({
  imports: [AuditModule, UsersModule],
  controllers: [VendorsController],
  providers: [VendorsService],
})
export class VendorsModule {}
