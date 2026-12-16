import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { CreateControlInput, ListQuery, UpdateControlInput } from '@controlmatrix/shared';
import { AuditService } from '../audit/audit.service';
import { AuthContext } from '../common/auth-context';
import { diff } from '../common/diff';
import { nextRefId } from '../common/ref-id';
import { OrgService } from '../org/org.module';
import { PrismaService } from '../prisma/prisma.module';
import { withScores } from '../risks/risks.service';
import { UsersService } from '../users/users.module';

const OWNER = { select: { id: true, name: true } } as const;
const PROCESS = { select: { id: true, code: true, name: true, entity: { select: { code: true, name: true } } } } as const;

export type ControlListQuery = ListQuery & { status?: string; nature?: string; processId?: string };

@Injectable()
export class ControlsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly users: UsersService,
    private readonly org: OrgService,
  ) {}

  async list(tenantId: string, q: ControlListQuery) {
    const where: Prisma.ControlWhereInput = {
      tenantId,
      ...(q.status ? { status: q.status as Prisma.EnumControlStatusFilter['equals'] } : {}),
      ...(q.nature ? { nature: q.nature as Prisma.EnumControlNatureFilter['equals'] } : {}),
      ...(q.processId ? { processId: q.processId } : {}),
      ...(q.search
        ? {
            OR: [
              { title: { contains: q.search, mode: 'insensitive' } },
              { refId: { contains: q.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [total, items] = await this.prisma.$transaction([
      this.prisma.control.count({ where }),
      this.prisma.control.findMany({
        where,
        include: { owner: OWNER, process: PROCESS, _count: { select: { risks: true, requirements: true } } },
        orderBy: { refId: 'asc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);
    return { total, page: q.page, pageSize: q.pageSize, items };
  }

  async get(tenantId: string, id: string) {
    const control = await this.prisma.control.findFirst({
      where: { id, tenantId },
      include: {
        owner: OWNER,
        risks: {
          where: { risk: { archivedAt: null } },
          include: {
            risk: {
              select: {
                id: true,
                refId: true,
                title: true,
                likelihood: true,
                impact: true,
                residualLikelihood: true,
                residualImpact: true,
              },
            },
          },
        },
        requirements: {
          include: { requirement: { include: { framework: { select: { code: true, name: true } } } } },
        },
      },
    });
    if (!control) throw new NotFoundException('Control not found');
    return {
      ...control,
      risks: control.risks.map((rc) => withScores(rc.risk)),
      requirements: control.requirements.map((cr) => ({
        id: cr.requirement.id,
        code: cr.requirement.code,
        title: cr.requirement.title,
        framework: cr.requirement.framework,
      })),
    };
  }

  async create(auth: AuthContext, input: CreateControlInput) {
    await this.users.assertTenantUser(auth.tenantId, input.ownerId);
    await this.org.assertTenantProcess(auth.tenantId, input.processId);
    return this.prisma.$transaction(async (tx) => {
      const refId = await nextRefId(tx, auth.tenantId, 'control', 'C');
      const control = await tx.control.create({
        data: {
          ...input,
          ownerId: input.ownerId ?? null,
          processId: input.processId ?? null,
          refId,
          tenantId: auth.tenantId,
          createdById: auth.userId,
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'control.created',
        entityType: 'control',
        entityId: control.id,
        data: { refId, ...input },
      });
      return control;
    });
  }

  async update(auth: AuthContext, id: string, input: UpdateControlInput) {
    const existing = await this.findOwned(auth.tenantId, id);
    if (input.ownerId !== undefined) await this.users.assertTenantUser(auth.tenantId, input.ownerId);
    if (input.processId !== undefined) await this.org.assertTenantProcess(auth.tenantId, input.processId);
    const changes = diff(existing, input);
    if (!changes.changed) return existing;

    return this.prisma.$transaction(async (tx) => {
      const control = await tx.control.update({ where: { id: existing.id }, data: input });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'control.updated',
        entityType: 'control',
        entityId: id,
        data: { before: changes.before, after: changes.after },
      });
      return control;
    });
  }

  async linkRisk(auth: AuthContext, controlId: string, riskId: string): Promise<void> {
    const control = await this.findOwned(auth.tenantId, controlId);
    const risk = await this.prisma.risk.findFirst({ where: { id: riskId, tenantId: auth.tenantId, archivedAt: null } });
    if (!risk) throw new NotFoundException('Risk not found');

    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.riskControl.createMany({
        data: [{ riskId, controlId, tenantId: auth.tenantId }],
        skipDuplicates: true,
      });
      if (count === 0) return; // already linked - idempotent
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'rcm.linked',
        entityType: 'control',
        entityId: controlId,
        data: { controlRef: control.refId, riskId, riskRef: risk.refId },
      });
    });
  }

  async unlinkRisk(auth: AuthContext, controlId: string, riskId: string): Promise<void> {
    const control = await this.findOwned(auth.tenantId, controlId);
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.riskControl.deleteMany({ where: { controlId, riskId, tenantId: auth.tenantId } });
      if (count === 0) throw new NotFoundException('Link not found');
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'rcm.unlinked',
        entityType: 'control',
        entityId: controlId,
        data: { controlRef: control.refId, riskId },
      });
    });
  }

  async linkRequirement(auth: AuthContext, controlId: string, requirementId: string): Promise<void> {
    const control = await this.findOwned(auth.tenantId, controlId);
    const requirement = await this.prisma.requirement.findUnique({
      where: { id: requirementId },
      include: { framework: { select: { code: true } } },
    });
    if (!requirement) throw new NotFoundException('Requirement not found');

    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.controlRequirement.createMany({
        data: [{ controlId, requirementId, tenantId: auth.tenantId }],
        skipDuplicates: true,
      });
      if (count === 0) return;
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'mapping.linked',
        entityType: 'control',
        entityId: controlId,
        data: { controlRef: control.refId, requirement: `${requirement.framework.code} ${requirement.code}` },
      });
    });
  }

  async unlinkRequirement(auth: AuthContext, controlId: string, requirementId: string): Promise<void> {
    const control = await this.findOwned(auth.tenantId, controlId);
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.controlRequirement.deleteMany({
        where: { controlId, requirementId, tenantId: auth.tenantId },
      });
      if (count === 0) throw new NotFoundException('Mapping not found');
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'mapping.unlinked',
        entityType: 'control',
        entityId: controlId,
        data: { controlRef: control.refId, requirementId },
      });
    });
  }

  private async findOwned(tenantId: string, id: string) {
    const control = await this.prisma.control.findFirst({ where: { id, tenantId } });
    if (!control) throw new NotFoundException('Control not found');
    return control;
  }
}
