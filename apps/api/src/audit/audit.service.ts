import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { ListQuery } from '@controlmatrix/shared';
import { PrismaService } from '../prisma/prisma.module';
import { computeEventHash, findChainBreak, GENESIS_HASH, JsonValue } from './audit-hash';

export interface AuditEntry {
  tenantId: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  data?: Record<string, unknown>;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Appends a hash-chained event inside the caller's transaction, so the audit
   * record commits atomically with the change it describes.
   */
  async record(tx: Prisma.TransactionClient, entry: AuditEntry): Promise<void> {
    // Serialise writers per tenant so seq/prevHash stay consistent.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${entry.tenantId}))`;

    const last = await tx.auditEvent.findFirst({
      where: { tenantId: entry.tenantId },
      orderBy: { seq: 'desc' },
      select: { seq: true, hash: true },
    });

    // Normalise to plain JSON (drops undefined, converts Dates to ISO strings).
    const data = JSON.parse(JSON.stringify(entry.data ?? {})) as JsonValue;
    const event = {
      tenantId: entry.tenantId,
      seq: (last?.seq ?? 0) + 1,
      actorId: entry.actorId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      data,
      prevHash: last?.hash ?? GENESIS_HASH,
      createdAt: new Date(),
    };

    await tx.auditEvent.create({
      data: { ...event, data: data as Prisma.InputJsonValue, hash: computeEventHash(event) },
    });
  }

  async list(tenantId: string, q: ListQuery & { entityType?: string; entityId?: string }) {
    const where: Prisma.AuditEventWhereInput = {
      tenantId,
      ...(q.entityType ? { entityType: q.entityType } : {}),
      ...(q.entityId ? { entityId: q.entityId } : {}),
      ...(q.search ? { action: { contains: q.search, mode: 'insensitive' } } : {}),
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.auditEvent.count({ where }),
      this.prisma.auditEvent.findMany({
        where,
        orderBy: { seq: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);

    const actorIds = [...new Set(rows.map((r) => r.actorId).filter((id): id is string => !!id))];
    const actors = await this.prisma.user.findMany({
      where: { tenantId, id: { in: actorIds } },
      select: { id: true, name: true },
    });
    const names = new Map(actors.map((a) => [a.id, a.name]));

    return {
      total,
      page: q.page,
      pageSize: q.pageSize,
      items: rows.map((r) => ({ ...r, actorName: r.actorId ? names.get(r.actorId) ?? null : null })),
    };
  }

  /** Recomputes the whole chain for a tenant to detect tampering. */
  async verify(tenantId: string): Promise<{ valid: boolean; checked: number; brokenAtSeq: number | null }> {
    const batch = 500;
    let prevHash = GENESIS_HASH;
    let nextSeq = 1;
    let checked = 0;

    for (;;) {
      const rows = await this.prisma.auditEvent.findMany({
        where: { tenantId, seq: { gte: nextSeq } },
        orderBy: { seq: 'asc' },
        take: batch,
      });
      if (rows.length === 0) break;

      const broken = findChainBreak(rows, prevHash, nextSeq);
      if (broken !== null) return { valid: false, checked: checked + (broken - nextSeq), brokenAtSeq: broken };

      checked += rows.length;
      const last = rows[rows.length - 1]!;
      prevHash = last.hash;
      nextSeq = last.seq + 1;
      if (rows.length < batch) break;
    }
    return { valid: true, checked, brokenAtSeq: null };
  }
}
