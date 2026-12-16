import { createHash, randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { BadRequestException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { CreatePbcInput, EvidenceUploadMetaInput, ListQuery, UpdatePbcInput } from '@controlmatrix/shared';
import { AuditService } from '../audit/audit.service';
import { AuthContext } from '../common/auth-context';
import { nextRefId } from '../common/ref-id';
import { PrismaService } from '../prisma/prisma.module';
import { UsersService } from '../users/users.module';
import { resolveSafeStoragePath, validateEvidenceFile } from './file-validator';

export interface UploadedFilePayload {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

const USER_REF = { select: { id: true, name: true } } as const;

function toDate(value: string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return new Date(`${value}T00:00:00.000Z`);
}

@Injectable()
export class EvidenceService {
  // Stored outside any web root; never directly accessible by URL.
  // TODO(security): use S3 / Azure Blob with Object Lock (WORM) and KMS CMKs in production.
  private readonly storageRoot = path.resolve(__dirname, '..', '..', 'storage', 'evidence');

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly users: UsersService,
  ) {}

  async list(tenantId: string, q: ListQuery) {
    const where: Prisma.EvidenceWhereInput = {
      tenantId,
      ...(q.search
        ? {
            OR: [
              { refId: { contains: q.search, mode: 'insensitive' } },
              { title: { contains: q.search, mode: 'insensitive' } },
              { originalName: { contains: q.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, items] = await this.prisma.$transaction([
      this.prisma.evidence.count({ where }),
      this.prisma.evidence.findMany({
        where,
        include: {
          uploadedBy: USER_REF,
          control: { select: { id: true, refId: true, title: true } },
          controlTest: { select: { id: true, refId: true } },
          issue: { select: { id: true, refId: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);

    return { total, page: q.page, pageSize: q.pageSize, items };
  }

  async upload(auth: AuthContext, file: UploadedFilePayload | undefined, meta: EvidenceUploadMetaInput) {
    if (!file || !file.buffer) {
      throw new BadRequestException('A file is required');
    }
    const validated = validateEvidenceFile(file.originalname, file.buffer);

    if (meta.controlId) {
      const ok = await this.prisma.control.count({ where: { id: meta.controlId, tenantId: auth.tenantId } });
      if (!ok) throw new BadRequestException('Control not found in your organisation');
    }
    if (meta.controlTestId) {
      const ok = await this.prisma.controlTest.count({ where: { id: meta.controlTestId, tenantId: auth.tenantId } });
      if (!ok) throw new BadRequestException('Control test not found in your organisation');
    }
    if (meta.issueId) {
      const ok = await this.prisma.issue.count({ where: { id: meta.issueId, tenantId: auth.tenantId } });
      if (!ok) throw new BadRequestException('Issue not found in your organisation');
    }
    if (meta.pbcRequestId) {
      const ok = await this.prisma.evidenceRequest.count({ where: { id: meta.pbcRequestId, tenantId: auth.tenantId } });
      if (!ok) throw new BadRequestException('Evidence request not found in your organisation');
    }

    const sha256 = createHash('sha256').update(file.buffer).digest('hex');
    const storageKey = `${auth.tenantId}/${randomUUID()}`;
    const targetPath = resolveSafeStoragePath(this.storageRoot, storageKey);

    // Ensure non-executable directory/file permissions outside web root.
    await fs.mkdir(path.dirname(targetPath), { recursive: true, mode: 0o700 });
    await fs.writeFile(targetPath, file.buffer, { mode: 0o600, flag: 'wx' });

    try {
      return await this.prisma.$transaction(async (tx) => {
        const refId = await nextRefId(tx, auth.tenantId, 'evidence', 'E');
        const evidence = await tx.evidence.create({
          data: {
            tenantId: auth.tenantId,
            refId,
            title: meta.title || validated.sanitizedOriginalName,
            originalName: validated.sanitizedOriginalName,
            storageKey,
            mimeType: validated.mimeType,
            sizeBytes: file.buffer.length,
            sha256,
            controlId: meta.controlId ?? null,
            controlTestId: meta.controlTestId ?? null,
            issueId: meta.issueId ?? null,
            uploadedById: auth.userId,
          },
        });

        if (meta.pbcRequestId) {
          await tx.evidenceRequest.update({
            where: { id: meta.pbcRequestId },
            data: { evidenceId: evidence.id, status: 'SUBMITTED' },
          });
        }

        await this.audit.record(tx, {
          tenantId: auth.tenantId,
          actorId: auth.userId,
          action: 'evidence.uploaded',
          entityType: 'evidence',
          entityId: evidence.id,
          data: {
            refId,
            originalName: evidence.originalName,
            mimeType: evidence.mimeType,
            sizeBytes: evidence.sizeBytes,
            sha256,
          },
        });
        return evidence;
      });
    } catch (err) {
      await fs.unlink(targetPath).catch(() => undefined);
      throw err;
    }
  }

  /** Reads evidence bytes for authorized tenant users and verifies SHA-256 integrity. */
  async getDownload(tenantId: string, id: string) {
    const evidence = await this.prisma.evidence.findFirst({ where: { id, tenantId } });
    if (!evidence) throw new NotFoundException('Evidence not found');

    const fullPath = resolveSafeStoragePath(this.storageRoot, evidence.storageKey);
    let data: Buffer;
    try {
      data = await fs.readFile(fullPath);
    } catch {
      throw new InternalServerErrorException('Evidence object unavailable');
    }

    const actualHash = createHash('sha256').update(data).digest('hex');
    if (actualHash !== evidence.sha256) {
      throw new InternalServerErrorException('Evidence integrity check failed');
    }

    return {
      buffer: data,
      mimeType: evidence.mimeType,
      originalName: evidence.originalName,
      sha256: evidence.sha256,
    };
  }

  /* ---- PBC (Provided By Client) Requests ---- */

  async listPbc(tenantId: string, q: ListQuery) {
    const where: Prisma.EvidenceRequestWhereInput = {
      tenantId,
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
      this.prisma.evidenceRequest.count({ where }),
      this.prisma.evidenceRequest.findMany({
        where,
        include: {
          assignee: USER_REF,
          control: { select: { id: true, refId: true, title: true } },
          controlTest: { select: { id: true, refId: true } },
          evidence: { select: { id: true, refId: true, originalName: true, sha256: true } },
        },
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);

    return { total, page: q.page, pageSize: q.pageSize, items };
  }

  async createPbc(auth: AuthContext, input: CreatePbcInput) {
    await this.users.assertTenantUser(auth.tenantId, input.assigneeId);
    if (input.controlId) {
      const ok = await this.prisma.control.count({ where: { id: input.controlId, tenantId: auth.tenantId } });
      if (!ok) throw new BadRequestException('Control not found in your organisation');
    }
    if (input.controlTestId) {
      const ok = await this.prisma.controlTest.count({ where: { id: input.controlTestId, tenantId: auth.tenantId } });
      if (!ok) throw new BadRequestException('Control test not found in your organisation');
    }

    return this.prisma.$transaction(async (tx) => {
      const refId = await nextRefId(tx, auth.tenantId, 'pbc', 'PBC');
      const pbc = await tx.evidenceRequest.create({
        data: {
          tenantId: auth.tenantId,
          refId,
          title: input.title,
          description: input.description ?? null,
          controlId: input.controlId ?? null,
          controlTestId: input.controlTestId ?? null,
          assigneeId: input.assigneeId ?? null,
          dueDate: toDate(input.dueDate) ?? null,
          createdById: auth.userId,
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'pbc.created',
        entityType: 'evidence_request',
        entityId: pbc.id,
        data: { refId, title: pbc.title },
      });
      return pbc;
    });
  }

  async updatePbc(auth: AuthContext, id: string, input: UpdatePbcInput) {
    const existing = await this.prisma.evidenceRequest.findFirst({ where: { id, tenantId: auth.tenantId } });
    if (!existing) throw new NotFoundException('Evidence request not found');
    if (input.assigneeId !== undefined) await this.users.assertTenantUser(auth.tenantId, input.assigneeId);

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.evidenceRequest.update({
        where: { id: existing.id },
        data: {
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(input.assigneeId !== undefined ? { assigneeId: input.assigneeId } : {}),
          ...(input.dueDate !== undefined ? { dueDate: toDate(input.dueDate) } : {}),
          ...(input.reviewNotes !== undefined ? { reviewNotes: input.reviewNotes } : {}),
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'pbc.updated',
        entityType: 'evidence_request',
        entityId: id,
        data: { refId: existing.refId, status: updated.status },
      });
      return updated;
    });
  }
}
