import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  CreateActionPlanInput,
  CreateIssueInput,
  ListQuery,
  UpdateActionPlanInput,
  UpdateIssueInput,
} from '@controlmatrix/shared';
import { AuditService } from '../audit/audit.service';
import { AuthContext } from '../common/auth-context';
import { diff } from '../common/diff';
import { nextRefId } from '../common/ref-id';
import { PrismaService } from '../prisma/prisma.module';
import { UsersService } from '../users/users.module';

const USER_REF = { select: { id: true, name: true } } as const;

function toDate(value: string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return new Date(`${value}T00:00:00.000Z`);
}

@Injectable()
export class IssuesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly users: UsersService,
  ) {}

  async list(tenantId: string, q: ListQuery & { status?: string; severity?: string }) {
    const where: Prisma.IssueWhereInput = {
      tenantId,
      ...(q.status ? { status: q.status as Prisma.EnumIssueStatusFilter['equals'] } : {}),
      ...(q.severity ? { severity: q.severity as Prisma.EnumIssueSeverityFilter['equals'] } : {}),
      ...(q.search
        ? {
            OR: [
              { refId: { contains: q.search, mode: 'insensitive' } },
              { title: { contains: q.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, items] = await this.prisma.$transaction([
      this.prisma.issue.count({ where }),
      this.prisma.issue.findMany({
        where,
        include: {
          owner: USER_REF,
          control: { select: { id: true, refId: true, title: true } },
          controlTest: { select: { id: true, refId: true } },
          actionPlans: { select: { status: true } },
        },
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    return {
      total,
      page: q.page,
      pageSize: q.pageSize,
      items: items.map(({ actionPlans, ...rest }) => ({
        ...rest,
        actionPlanTotal: actionPlans.length,
        actionPlanDone: actionPlans.filter((a) => a.status === 'COMPLETED').length,
        isOverdue:
          rest.dueDate !== null &&
          rest.status !== 'CLOSED' &&
          rest.status !== 'RISK_ACCEPTED' &&
          rest.dueDate.getTime() < today.getTime(),
      })),
    };
  }

  async get(tenantId: string, id: string) {
    const issue = await this.prisma.issue.findFirst({
      where: { id, tenantId },
      include: {
        owner: USER_REF,
        control: { select: { id: true, refId: true, title: true } },
        controlTest: { select: { id: true, refId: true, periodLabel: true } },
        actionPlans: { include: { owner: USER_REF }, orderBy: { createdAt: 'asc' } },
        evidences: { select: { id: true, refId: true, title: true, originalName: true, sha256: true, createdAt: true } },
      },
    });
    if (!issue) throw new NotFoundException('Issue not found');
    return issue;
  }

  async create(auth: AuthContext, input: CreateIssueInput) {
    await this.users.assertTenantUser(auth.tenantId, input.ownerId);
    if (input.controlId) {
      const ok = await this.prisma.control.count({ where: { id: input.controlId, tenantId: auth.tenantId } });
      if (!ok) throw new BadRequestException('Control not found in your organisation');
    }
    if (input.controlTestId) {
      const ok = await this.prisma.controlTest.count({ where: { id: input.controlTestId, tenantId: auth.tenantId } });
      if (!ok) throw new BadRequestException('Control test not found in your organisation');
    }

    return this.prisma.$transaction(async (tx) => {
      const refId = await nextRefId(tx, auth.tenantId, 'issue', 'I');
      const issue = await tx.issue.create({
        data: {
          tenantId: auth.tenantId,
          refId,
          title: input.title,
          description: input.description ?? null,
          source: input.source,
          severity: input.severity,
          rootCause: input.rootCause ?? null,
          controlId: input.controlId ?? null,
          controlTestId: input.controlTestId ?? null,
          ownerId: input.ownerId ?? null,
          dueDate: toDate(input.dueDate) ?? null,
          createdById: auth.userId,
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'issue.created',
        entityType: 'issue',
        entityId: issue.id,
        data: { refId, severity: issue.severity, source: issue.source, title: issue.title },
      });
      return issue;
    });
  }

  async update(auth: AuthContext, id: string, input: UpdateIssueInput) {
    const existing = await this.prisma.issue.findFirst({
      where: { id, tenantId: auth.tenantId },
      include: { actionPlans: { select: { status: true } } },
    });
    if (!existing) throw new NotFoundException('Issue not found');

    if (input.ownerId !== undefined) await this.users.assertTenantUser(auth.tenantId, input.ownerId);

    if (input.status === 'CLOSED') {
      const openPlans = existing.actionPlans.filter((p) => p.status !== 'COMPLETED').length;
      if (openPlans > 0) {
        throw new BadRequestException(`Complete all ${openPlans} open action plan(s) before closing this issue`);
      }
    }

    const patch: Prisma.IssueUncheckedUpdateInput = {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.severity !== undefined ? { severity: input.severity } : {}),
      ...(input.status !== undefined
        ? { status: input.status, closedAt: input.status === 'CLOSED' ? new Date() : null }
        : {}),
      ...(input.rootCause !== undefined ? { rootCause: input.rootCause } : {}),
      ...(input.ownerId !== undefined ? { ownerId: input.ownerId } : {}),
      ...(input.dueDate !== undefined ? { dueDate: toDate(input.dueDate) } : {}),
    };

    const comparableBefore = {
      ...existing,
      dueDate: existing.dueDate ? existing.dueDate.toISOString().slice(0, 10) : null,
    };
    const changes = diff(comparableBefore, input);
    if (!changes.changed) return existing;

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.issue.update({ where: { id: existing.id }, data: patch });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'issue.updated',
        entityType: 'issue',
        entityId: id,
        data: { refId: existing.refId, before: changes.before, after: changes.after },
      });
      return updated;
    });
  }

  async addActionPlan(auth: AuthContext, issueId: string, input: CreateActionPlanInput) {
    const issue = await this.prisma.issue.findFirst({ where: { id: issueId, tenantId: auth.tenantId } });
    if (!issue) throw new NotFoundException('Issue not found');
    await this.users.assertTenantUser(auth.tenantId, input.ownerId);

    return this.prisma.$transaction(async (tx) => {
      const plan = await tx.actionPlan.create({
        data: {
          tenantId: auth.tenantId,
          issueId: issue.id,
          title: input.title,
          description: input.description ?? null,
          ownerId: input.ownerId ?? null,
          dueDate: toDate(input.dueDate) ?? null,
        },
        include: { owner: USER_REF },
      });
      if (issue.status === 'OPEN') {
        await tx.issue.update({ where: { id: issue.id }, data: { status: 'IN_REMEDIATION' } });
      }
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'issue.action_plan_added',
        entityType: 'issue',
        entityId: issue.id,
        data: { refId: issue.refId, actionPlanId: plan.id, title: plan.title },
      });
      return plan;
    });
  }

  async updateActionPlan(auth: AuthContext, issueId: string, planId: string, input: UpdateActionPlanInput) {
    const plan = await this.prisma.actionPlan.findFirst({
      where: { id: planId, issueId, tenantId: auth.tenantId },
    });
    if (!plan) throw new NotFoundException('Action plan not found');
    if (input.ownerId !== undefined) await this.users.assertTenantUser(auth.tenantId, input.ownerId);

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.actionPlan.update({
        where: { id: plan.id },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.ownerId !== undefined ? { ownerId: input.ownerId } : {}),
          ...(input.dueDate !== undefined ? { dueDate: toDate(input.dueDate) } : {}),
          ...(input.status !== undefined
            ? { status: input.status, completedAt: input.status === 'COMPLETED' ? new Date() : null }
            : {}),
        },
        include: { owner: USER_REF },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'issue.action_plan_updated',
        entityType: 'issue',
        entityId: issueId,
        data: { actionPlanId: plan.id, status: updated.status },
      });
      return updated;
    });
  }

  async removeActionPlan(auth: AuthContext, issueId: string, planId: string): Promise<void> {
    const plan = await this.prisma.actionPlan.findFirst({
      where: { id: planId, issueId, tenantId: auth.tenantId },
    });
    if (!plan) throw new NotFoundException('Action plan not found');

    await this.prisma.$transaction(async (tx) => {
      await tx.actionPlan.delete({ where: { id: plan.id } });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'issue.action_plan_removed',
        entityType: 'issue',
        entityId: issueId,
        data: { actionPlanId: plan.id, title: plan.title },
      });
    });
  }
}
