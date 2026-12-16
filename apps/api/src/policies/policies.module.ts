import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  createPolicySchema,
  createWaiverSchema,
  decideWaiverSchema,
  updatePolicySchema,
  type CreatePolicyInput,
  type CreateWaiverInput,
  type DecideWaiverInput,
  type UpdatePolicyInput,
} from '@controlmatrix/shared';
import { AuditModule } from '../audit/audit.module';
import { AuditService } from '../audit/audit.service';
import { AuthContext, CurrentAuth, RequirePermissions } from '../common/auth-context';
import { nextRefId } from '../common/ref-id';
import { UuidParam } from '../common/uuid-param';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PrismaService } from '../prisma/prisma.module';
import { UsersModule, UsersService } from '../users/users.module';

const USER_REF = { select: { id: true, name: true } } as const;

function toDate(value: string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return new Date(`${value}T00:00:00.000Z`);
}

@Injectable()
export class PoliciesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly users: UsersService,
  ) {}

  async list(tenantId: string) {
    const rows = await this.prisma.policy.findMany({
      where: { tenantId },
      orderBy: { refId: 'asc' },
      include: {
        owner: USER_REF,
        controls: { include: { control: { select: { id: true, refId: true, title: true } } } },
        _count: { select: { waivers: true } },
      },
    });
    return rows.map((p) => ({
      ...p,
      controls: p.controls.map((pc) => pc.control),
    }));
  }

  async create(auth: AuthContext, input: CreatePolicyInput) {
    await this.users.assertTenantUser(auth.tenantId, input.ownerId);
    const controlIds = [...new Set(input.controlIds)];
    if (controlIds.length > 0) {
      const count = await this.prisma.control.count({ where: { tenantId: auth.tenantId, id: { in: controlIds } } });
      if (count !== controlIds.length) throw new BadRequestException('All linked controls must belong to your organisation');
    }

    return this.prisma.$transaction(async (tx) => {
      const refId = await nextRefId(tx, auth.tenantId, 'policy', 'POL');
      const policy = await tx.policy.create({
        data: {
          tenantId: auth.tenantId,
          refId,
          title: input.title,
          category: input.category,
          summary: input.summary ?? null,
          content: input.content,
          ownerId: input.ownerId ?? auth.userId,
          effectiveDate: toDate(input.effectiveDate) ?? null,
          reviewDate: toDate(input.reviewDate) ?? null,
          createdById: auth.userId,
          controls: {
            create: controlIds.map((controlId) => ({ tenantId: auth.tenantId, controlId })),
          },
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'policy.created',
        entityType: 'policy',
        entityId: policy.id,
        data: { refId, title: policy.title, category: policy.category },
      });
      return policy;
    });
  }

  async update(auth: AuthContext, id: string, input: UpdatePolicyInput) {
    const existing = await this.prisma.policy.findFirst({ where: { id, tenantId: auth.tenantId } });
    if (!existing) throw new NotFoundException('Policy not found');
    if (input.ownerId !== undefined) await this.users.assertTenantUser(auth.tenantId, input.ownerId);

    if (input.controlIds !== undefined) {
      const unique = [...new Set(input.controlIds)];
      const count = await this.prisma.control.count({ where: { tenantId: auth.tenantId, id: { in: unique } } });
      if (count !== unique.length) throw new BadRequestException('All linked controls must belong to your organisation');
    }

    const contentChanged = input.content !== undefined && input.content !== existing.content;
    return this.prisma.$transaction(async (tx) => {
      if (input.controlIds !== undefined) {
        await tx.policyControl.deleteMany({ where: { policyId: existing.id, tenantId: auth.tenantId } });
        const unique = [...new Set(input.controlIds)];
        if (unique.length > 0) {
          await tx.policyControl.createMany({
            data: unique.map((controlId) => ({ tenantId: auth.tenantId, policyId: existing.id, controlId })),
          });
        }
      }

      const updated = await tx.policy.update({
        where: { id: existing.id },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.category !== undefined ? { category: input.category } : {}),
          ...(input.summary !== undefined ? { summary: input.summary } : {}),
          ...(input.content !== undefined ? { content: input.content } : {}),
          ...(contentChanged ? { version: { increment: 1 } } : {}),
          ...(input.ownerId !== undefined ? { ownerId: input.ownerId } : {}),
          ...(input.effectiveDate !== undefined ? { effectiveDate: toDate(input.effectiveDate) } : {}),
          ...(input.reviewDate !== undefined ? { reviewDate: toDate(input.reviewDate) } : {}),
          ...(input.status !== undefined
            ? {
                status: input.status,
                ...(input.status === 'APPROVED' || input.status === 'PUBLISHED' ? { approvedAt: new Date() } : {}),
              }
            : {}),
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'policy.updated',
        entityType: 'policy',
        entityId: id,
        data: { refId: existing.refId, version: updated.version, status: updated.status },
      });
      return updated;
    });
  }

  /* ---- Policy Exceptions / Waivers ---- */

  listWaivers(tenantId: string) {
    return this.prisma.policyException.findMany({
      where: { tenantId },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      include: {
        policy: { select: { id: true, refId: true, title: true } },
        requester: USER_REF,
        approver: USER_REF,
      },
    });
  }

  async createWaiver(auth: AuthContext, input: CreateWaiverInput) {
    const policy = await this.prisma.policy.findFirst({ where: { id: input.policyId, tenantId: auth.tenantId } });
    if (!policy) throw new BadRequestException('Policy not found in your organisation');

    return this.prisma.$transaction(async (tx) => {
      const refId = await nextRefId(tx, auth.tenantId, 'waiver', 'WAIV');
      const waiver = await tx.policyException.create({
        data: {
          tenantId: auth.tenantId,
          refId,
          policyId: policy.id,
          title: input.title,
          justification: input.justification,
          compensatingControls: input.compensatingControls,
          requesterId: auth.userId,
          expiresAt: new Date(`${input.expiresAt}T00:00:00.000Z`),
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'policy.waiver_requested',
        entityType: 'policy_exception',
        entityId: waiver.id,
        data: { refId, policyRef: policy.refId, expiresAt: input.expiresAt },
      });
      return waiver;
    });
  }

  /** Enforces SoD: a requester cannot approve their own policy waiver. */
  async decideWaiver(auth: AuthContext, id: string, input: DecideWaiverInput) {
    const waiver = await this.prisma.policyException.findFirst({ where: { id, tenantId: auth.tenantId } });
    if (!waiver) throw new NotFoundException('Policy waiver not found');
    if (waiver.status !== 'PENDING') throw new BadRequestException('Waiver has already been decided');
    if (waiver.requesterId === auth.userId) {
      throw new ForbiddenException('Segregation of Duties: requester cannot approve or reject their own policy waiver');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.policyException.update({
        where: { id: waiver.id },
        data: {
          status: input.status,
          approverId: auth.userId,
          decisionNotes: input.decisionNotes ?? null,
          decidedAt: new Date(),
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: input.status === 'APPROVED' ? 'policy.waiver_approved' : 'policy.waiver_rejected',
        entityType: 'policy_exception',
        entityId: waiver.id,
        data: { refId: waiver.refId, status: updated.status },
      });
      return updated;
    });
  }
}

@Controller('policies')
export class PoliciesController {
  constructor(private readonly policies: PoliciesService) {}

  @Get()
  @RequirePermissions('policy:read')
  list(@CurrentAuth() auth: AuthContext) {
    return this.policies.list(auth.tenantId);
  }

  @Post()
  @RequirePermissions('policy:write')
  create(@CurrentAuth() auth: AuthContext, @Body(new ZodValidationPipe(createPolicySchema)) body: CreatePolicyInput) {
    return this.policies.create(auth, body);
  }

  @Patch(':id')
  @RequirePermissions('policy:write')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body(new ZodValidationPipe(updatePolicySchema)) body: UpdatePolicyInput,
  ) {
    return this.policies.update(auth, id, body);
  }

  @Get('waivers')
  @RequirePermissions('policy:read')
  listWaivers(@CurrentAuth() auth: AuthContext) {
    return this.policies.listWaivers(auth.tenantId);
  }

  @Post('waivers')
  @RequirePermissions('policy:read')
  requestWaiver(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(createWaiverSchema)) body: CreateWaiverInput,
  ) {
    return this.policies.createWaiver(auth, body);
  }

  @Post('waivers/:id/decide')
  @RequirePermissions('policy:write')
  decideWaiver(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body(new ZodValidationPipe(decideWaiverSchema)) body: DecideWaiverInput,
  ) {
    return this.policies.decideWaiver(auth, id, body);
  }
}

@Module({
  imports: [AuditModule, UsersModule],
  controllers: [PoliciesController],
  providers: [PoliciesService],
})
export class PoliciesModule {}
