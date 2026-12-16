import { randomInt } from 'node:crypto';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  recommendedSampleSize,
  selectSampleIndices,
  type ControlFrequency,
  type CreateControlTestInput,
  type ListQuery,
  type ReviewTestInput,
  type SubmitTestInput,
  type UpdateControlTestInput,
  type UpdateSampleInput,
} from '@controlmatrix/shared';
import { AuditService } from '../audit/audit.service';
import { AuthContext } from '../common/auth-context';
import { nextRefId } from '../common/ref-id';
import { PrismaService } from '../prisma/prisma.module';

const USER_REF = { select: { id: true, name: true } } as const;

@Injectable()
export class TestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(tenantId: string, q: ListQuery) {
    const where: Prisma.ControlTestWhereInput = {
      tenantId,
      ...(q.search
        ? {
            OR: [
              { refId: { contains: q.search, mode: 'insensitive' } },
              { periodLabel: { contains: q.search, mode: 'insensitive' } },
              { control: { title: { contains: q.search, mode: 'insensitive' } } },
              { control: { refId: { contains: q.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [total, items] = await this.prisma.$transaction([
      this.prisma.controlTest.count({ where }),
      this.prisma.controlTest.findMany({
        where,
        include: {
          control: { select: { id: true, refId: true, title: true, frequency: true, isKey: true } },
          preparer: USER_REF,
          reviewer: USER_REF,
          _count: { select: { samples: true, issues: true, evidences: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);

    return { total, page: q.page, pageSize: q.pageSize, items };
  }

  async get(tenantId: string, id: string) {
    const test = await this.prisma.controlTest.findFirst({
      where: { id, tenantId },
      include: {
        control: { select: { id: true, refId: true, title: true, frequency: true, nature: true, isKey: true } },
        preparer: USER_REF,
        reviewer: USER_REF,
        samples: { orderBy: { sampleIndex: 'asc' } },
        issues: { select: { id: true, refId: true, title: true, severity: true, status: true } },
        evidences: { select: { id: true, refId: true, title: true, originalName: true, sha256: true, createdAt: true } },
      },
    });
    if (!test) throw new NotFoundException('Control test not found');
    return test;
  }

  async create(auth: AuthContext, input: CreateControlTestInput) {
    const control = await this.prisma.control.findFirst({
      where: { id: input.controlId, tenantId: auth.tenantId },
      select: { id: true, refId: true, frequency: true },
    });
    if (!control) throw new NotFoundException('Control not found');

    const popSize = input.testType === 'TOD' ? 1 : input.populationSize;
    const sampleSize =
      input.testType === 'TOD'
        ? 1
        : (input.sampleSize ?? recommendedSampleSize(control.frequency as ControlFrequency, popSize));
    const seed = input.samplingSeed ?? randomInt(1, 2_147_483_647);
    const indices = selectSampleIndices(popSize, sampleSize, input.samplingMethod, seed);

    return this.prisma.$transaction(async (tx) => {
      const refId = await nextRefId(tx, auth.tenantId, 'test', 'T');
      const test = await tx.controlTest.create({
        data: {
          tenantId: auth.tenantId,
          refId,
          controlId: control.id,
          testType: input.testType,
          periodLabel: input.periodLabel,
          procedures: input.procedures ?? null,
          populationSize: popSize,
          sampleSize,
          samplingMethod: input.samplingMethod,
          samplingSeed: seed,
          status: 'IN_PROGRESS',
          preparerId: auth.userId,
          samples: {
            create: indices.map((itemNumber, idx) => ({
              tenantId: auth.tenantId,
              sampleIndex: idx + 1,
              itemRef: input.testType === 'TOD' ? 'Walkthrough / Design Inquiry' : `Pop #${itemNumber}`,
            })),
          },
        },
        include: {
          control: { select: { id: true, refId: true, title: true } },
          samples: { orderBy: { sampleIndex: 'asc' } },
        },
      });

      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'test.created',
        entityType: 'control_test',
        entityId: test.id,
        data: {
          refId,
          controlRef: control.refId,
          testType: input.testType,
          periodLabel: input.periodLabel,
          populationSize: popSize,
          sampleSize,
          samplingMethod: input.samplingMethod,
          samplingSeed: seed,
        },
      });
      return test;
    });
  }

  async update(auth: AuthContext, id: string, input: UpdateControlTestInput) {
    const existing = await this.findOwned(auth.tenantId, id);
    if (existing.status === 'APPROVED') {
      throw new ForbiddenException('Signed-off tests are locked and cannot be modified');
    }
    if (existing.status === 'IN_REVIEW') {
      throw new BadRequestException('Cannot edit a test while it is awaiting review');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.controlTest.update({
        where: { id: existing.id },
        data: {
          ...(input.procedures !== undefined ? { procedures: input.procedures } : {}),
          ...(input.summaryNotes !== undefined ? { summaryNotes: input.summaryNotes } : {}),
          ...(input.conclusion !== undefined ? { conclusion: input.conclusion } : {}),
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'test.updated',
        entityType: 'control_test',
        entityId: id,
        data: { refId: existing.refId, changes: input },
      });
      return updated;
    });
  }

  async updateSample(auth: AuthContext, testId: string, sampleId: string, input: UpdateSampleInput) {
    const test = await this.findOwned(auth.tenantId, testId);
    if (test.status === 'APPROVED' || test.status === 'IN_REVIEW') {
      throw new ForbiddenException('Samples cannot be edited when a test is in review or signed off');
    }

    const sample = await this.prisma.testSample.findFirst({
      where: { id: sampleId, controlTestId: test.id, tenantId: auth.tenantId },
    });
    if (!sample) throw new NotFoundException('Sample not found');

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.testSample.update({
        where: { id: sample.id },
        data: {
          ...(input.itemRef !== undefined ? { itemRef: input.itemRef } : {}),
          ...(input.result !== undefined ? { result: input.result } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'test.sample_updated',
        entityType: 'control_test',
        entityId: test.id,
        data: { refId: test.refId, sampleIndex: sample.sampleIndex, result: updated.result },
      });
      return updated;
    });
  }

  async submit(auth: AuthContext, id: string, input: SubmitTestInput) {
    const test = await this.prisma.controlTest.findFirst({
      where: { id, tenantId: auth.tenantId },
      include: { samples: { select: { result: true } } },
    });
    if (!test) throw new NotFoundException('Control test not found');
    if (test.status === 'APPROVED') throw new ForbiddenException('Test is already signed off');
    if (test.status === 'IN_REVIEW') throw new BadRequestException('Test is already submitted for review');

    const pendingCount = test.samples.filter((s) => s.result === 'PENDING').length;
    if (pendingCount > 0) {
      throw new BadRequestException(`All samples must be evaluated before submission (${pendingCount} pending)`);
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.controlTest.update({
        where: { id: test.id },
        data: {
          status: 'IN_REVIEW',
          conclusion: input.conclusion,
          summaryNotes: input.summaryNotes ?? test.summaryNotes,
          submittedAt: new Date(),
          preparerId: auth.userId,
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'test.submitted',
        entityType: 'control_test',
        entityId: id,
        data: { refId: test.refId, conclusion: input.conclusion },
      });
      return updated;
    });
  }

  /**
   * Enforces Segregation of Duties (SoD): the reviewer approving or rejecting
   * a test must be a different user from the preparer who submitted it.
   */
  async review(auth: AuthContext, id: string, input: ReviewTestInput) {
    const test = await this.findOwned(auth.tenantId, id);
    if (test.status !== 'IN_REVIEW') {
      throw new BadRequestException('Only tests in review can be approved or rejected');
    }
    if (test.preparerId === auth.userId) {
      throw new ForbiddenException('Segregation of Duties violation: the preparer cannot review their own test');
    }

    const approved = input.decision === 'APPROVE';
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.controlTest.update({
        where: { id: test.id },
        data: {
          status: approved ? 'APPROVED' : 'IN_PROGRESS',
          reviewerId: auth.userId,
          reviewNotes: input.reviewNotes ?? null,
          signedOffAt: approved ? new Date() : null,
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: approved ? 'test.approved' : 'test.rejected',
        entityType: 'control_test',
        entityId: id,
        data: { refId: test.refId, decision: input.decision, reviewNotes: input.reviewNotes ?? null },
      });
      return updated;
    });
  }

  private async findOwned(tenantId: string, id: string) {
    const test = await this.prisma.controlTest.findFirst({ where: { id, tenantId } });
    if (!test) throw new NotFoundException('Control test not found');
    return test;
  }
}
