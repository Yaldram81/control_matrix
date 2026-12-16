import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { rate, residualIssue, type CreateRiskInput, type ListQuery, type UpdateRiskInput } from '@controlmatrix/shared';
import { AuditService } from '../audit/audit.service';
import { AuthContext } from '../common/auth-context';
import { diff } from '../common/diff';
import { nextRefId } from '../common/ref-id';
import { PrismaService } from '../prisma/prisma.module';
import { OrgService } from '../org/org.module';
import { UsersService } from '../users/users.module';

type ScorableRisk = { likelihood: number; impact: number; residualLikelihood: number | null; residualImpact: number | null };

export function withScores<T extends ScorableRisk>(risk: T) {
  const inherent = rate(risk.likelihood, risk.impact);
  const residual =
    risk.residualLikelihood !== null && risk.residualImpact !== null ? rate(risk.residualLikelihood, risk.residualImpact) : null;
  return {
    ...risk,
    inherentScore: inherent.score,
    inherentRating: inherent.rating,
    residualScore: residual?.score ?? null,
    residualRating: residual?.rating ?? null,
  };
}

const OWNER = { select: { id: true, name: true } } as const;
const PROCESS = { select: { id: true, code: true, name: true, entity: { select: { code: true, name: true } } } } as const;

export type RiskListQuery = ListQuery & { category?: string; status?: string; processId?: string };

@Injectable()
export class RisksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly users: UsersService,
    private readonly org: OrgService,
  ) {}

  async list(tenantId: string, q: RiskListQuery) {
    const where: Prisma.RiskWhereInput = {
      tenantId,
      archivedAt: null,
      ...(q.category ? { category: q.category as Prisma.EnumRiskCategoryFilter['equals'] } : {}),
      ...(q.status ? { status: q.status as Prisma.EnumRiskStatusFilter['equals'] } : {}),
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
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.risk.count({ where }),
      this.prisma.risk.findMany({
        where,
        include: { owner: OWNER, process: PROCESS, _count: { select: { controls: true } } },
        orderBy: { refId: 'asc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);
    return { total, page: q.page, pageSize: q.pageSize, items: rows.map(withScores) };
  }

  async get(tenantId: string, id: string) {
    const risk = await this.prisma.risk.findFirst({
      where: { id, tenantId, archivedAt: null },
      include: {
        owner: OWNER,
        process: PROCESS,
        controls: {
          include: { control: { select: { id: true, refId: true, title: true, status: true, isKey: true, nature: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!risk) throw new NotFoundException('Risk not found');
    return withScores({ ...risk, controls: risk.controls.map((rc) => rc.control) });
  }

  async create(auth: AuthContext, input: CreateRiskInput) {
    await this.users.assertTenantUser(auth.tenantId, input.ownerId);
    await this.org.assertTenantProcess(auth.tenantId, input.processId);
    return this.prisma.$transaction(async (tx) => {
      const refId = await nextRefId(tx, auth.tenantId, 'risk', 'R');
      const risk = await tx.risk.create({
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
        action: 'risk.created',
        entityType: 'risk',
        entityId: risk.id,
        data: { refId, ...input },
      });
      return withScores(risk);
    });
  }

  async update(auth: AuthContext, id: string, input: UpdateRiskInput) {
    const existing = await this.prisma.risk.findFirst({ where: { id, tenantId: auth.tenantId, archivedAt: null } });
    if (!existing) throw new NotFoundException('Risk not found');

    const merged = { ...existing, ...input };
    const issue = residualIssue(merged);
    if (issue) throw new BadRequestException({ message: 'Validation failed', errors: [{ path: 'residualLikelihood', message: issue }] });
    if (input.ownerId !== undefined) await this.users.assertTenantUser(auth.tenantId, input.ownerId);
    if (input.processId !== undefined) await this.org.assertTenantProcess(auth.tenantId, input.processId);

    const changes = diff(existing, input);
    if (!changes.changed) return withScores(existing);

    return this.prisma.$transaction(async (tx) => {
      const risk = await tx.risk.update({ where: { id: existing.id }, data: input });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'risk.updated',
        entityType: 'risk',
        entityId: id,
        data: { before: changes.before, after: changes.after },
      });
      return withScores(risk);
    });
  }

  /** Soft-delete: risks are retained for audit history. */
  async archive(auth: AuthContext, id: string): Promise<void> {
    const existing = await this.prisma.risk.findFirst({ where: { id, tenantId: auth.tenantId, archivedAt: null } });
    if (!existing) throw new NotFoundException('Risk not found');
    await this.prisma.$transaction(async (tx) => {
      await tx.risk.update({ where: { id: existing.id }, data: { archivedAt: new Date() } });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'risk.archived',
        entityType: 'risk',
        entityId: id,
        data: { refId: existing.refId },
      });
    });
  }
}
