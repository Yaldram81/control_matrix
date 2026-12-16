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
  Post,
} from '@nestjs/common';
import { createAuditorGrantSchema, type CreateAuditorGrantInput } from '@controlmatrix/shared';
import { AuditModule } from '../audit/audit.module';
import { AuditService } from '../audit/audit.service';
import { AuthModule } from '../auth/auth.module';
import { SessionService } from '../auth/session.service';
import { AuthContext, CurrentAuth, RequirePermissions } from '../common/auth-context';
import { nextRefId } from '../common/ref-id';
import { UuidParam } from '../common/uuid-param';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { FrameworksModule, FrameworksService } from '../frameworks/frameworks.module';
import { PrismaService } from '../prisma/prisma.module';

@Injectable()
export class PortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly frameworks: FrameworksService,
    private readonly sessions: SessionService,
  ) {}

  /**
   * Read-only reliance overview for External Auditors (and internal oversight).
   * Runs inside PostgreSQL Row-Level Security (`withTenantRls`) for defence-in-depth.
   */
  async overview(auth: AuthContext) {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    let activeGrant = null;
    if (auth.role === 'EXTERNAL_AUDITOR') {
      activeGrant = await this.prisma.externalAuditorGrant.findFirst({
        where: {
          tenantId: auth.tenantId,
          auditorUserId: auth.userId,
          revokedAt: null,
          expiresAt: { gte: today },
        },
        orderBy: { createdAt: 'desc' },
      });
      if (!activeGrant) {
        throw new ForbiddenException('Your external auditor access grant is expired or revoked');
      }
    }

    const [rlsData, frameworkCoverage, chainIntegrity] = await Promise.all([
      this.prisma.withTenantRls(auth.tenantId, async (tx) => {
        const [approvedTests, evidences, publishedPolicies, ccmRuns] = await Promise.all([
          tx.controlTest.findMany({
            where: { tenantId: auth.tenantId, status: 'APPROVED' },
            orderBy: { signedOffAt: 'desc' },
            take: 50,
            select: {
              id: true,
              refId: true,
              testType: true,
              periodLabel: true,
              conclusion: true,
              sampleSize: true,
              populationSize: true,
              signedOffAt: true,
              control: { select: { refId: true, title: true, isKey: true } },
              preparer: { select: { name: true } },
              reviewer: { select: { name: true } },
            },
          }),
          tx.evidence.findMany({
            where: { tenantId: auth.tenantId },
            orderBy: { createdAt: 'desc' },
            take: 50,
            select: {
              id: true,
              refId: true,
              title: true,
              originalName: true,
              sizeBytes: true,
              sha256: true,
              createdAt: true,
              control: { select: { refId: true } },
              controlTest: { select: { refId: true } },
            },
          }),
          tx.policy.findMany({
            where: { tenantId: auth.tenantId, status: 'PUBLISHED' },
            orderBy: { refId: 'asc' },
            select: { id: true, refId: true, title: true, category: true, version: true, approvedAt: true },
          }),
          tx.ruleRun.findMany({
            where: { tenantId: auth.tenantId },
            orderBy: { executedAt: 'desc' },
            take: 20,
            select: {
              id: true,
              status: true,
              recordsEvaluated: true,
              exceptionCount: true,
              passRate: true,
              resultHash: true,
              executedAt: true,
              rule: { select: { refId: true, name: true, control: { select: { refId: true } } } },
            },
          }),
        ]);
        return { approvedTests, evidences, publishedPolicies, ccmRuns };
      }),
      this.frameworks.listWithCoverage(auth.tenantId),
      this.audit.verify(auth.tenantId),
    ]);

    return {
      activeGrant,
      chainIntegrity,
      frameworks: frameworkCoverage,
      ...rlsData,
    };
  }

  listGrants(tenantId: string) {
    return this.prisma.externalAuditorGrant.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      include: { auditorUser: { select: { id: true, name: true, role: true, isActive: true } } },
    });
  }

  async createGrant(auth: AuthContext, input: CreateAuditorGrantInput) {
    const user = await this.prisma.user.findFirst({
      where: { id: input.auditorUserId, tenantId: auth.tenantId, isActive: true },
      select: { id: true, name: true, role: true },
    });
    if (!user) throw new BadRequestException('Auditor user not found in your organisation');
    if (user.role !== 'EXTERNAL_AUDITOR') {
      throw new BadRequestException('Selected user must have the EXTERNAL_AUDITOR role');
    }

    return this.prisma.$transaction(async (tx) => {
      const refId = await nextRefId(tx, auth.tenantId, 'grant', 'EXT');
      const grant = await tx.externalAuditorGrant.create({
        data: {
          tenantId: auth.tenantId,
          refId,
          firmName: input.firmName,
          auditorUserId: user.id,
          periodLabel: input.periodLabel,
          scopeNotes: input.scopeNotes ?? null,
          expiresAt: new Date(`${input.expiresAt}T00:00:00.000Z`),
          grantedById: auth.userId,
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'portal.grant_created',
        entityType: 'external_auditor_grant',
        entityId: grant.id,
        data: { refId, firmName: grant.firmName, auditorUserId: user.id, periodLabel: grant.periodLabel },
      });
      return grant;
    });
  }

  async revokeGrant(auth: AuthContext, id: string) {
    const grant = await this.prisma.externalAuditorGrant.findFirst({ where: { id, tenantId: auth.tenantId } });
    if (!grant) throw new NotFoundException('Grant not found');

    const updated = await this.prisma.$transaction(async (tx) => {
      const rev = await tx.externalAuditorGrant.update({
        where: { id: grant.id },
        data: { revokedAt: new Date() },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'portal.grant_revoked',
        entityType: 'external_auditor_grant',
        entityId: grant.id,
        data: { refId: grant.refId, firmName: grant.firmName, auditorUserId: grant.auditorUserId },
      });
      return rev;
    });

    // Immediately terminate active sessions of the revoked external auditor.
    await this.sessions.revokeAllForUser(grant.auditorUserId);
    return updated;
  }
}

@Controller('portal')
export class PortalController {
  constructor(private readonly portal: PortalService) {}

  @Get('overview')
  @RequirePermissions('portal:read')
  overview(@CurrentAuth() auth: AuthContext) {
    return this.portal.overview(auth);
  }

  @Get('grants')
  @RequirePermissions('portal:manage')
  listGrants(@CurrentAuth() auth: AuthContext) {
    return this.portal.listGrants(auth.tenantId);
  }

  @Post('grants')
  @RequirePermissions('portal:manage')
  createGrant(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(createAuditorGrantSchema)) body: CreateAuditorGrantInput,
  ) {
    return this.portal.createGrant(auth, body);
  }

  @Post('grants/:id/revoke')
  @RequirePermissions('portal:manage')
  revokeGrant(@CurrentAuth() auth: AuthContext, @Param('id', UuidParam) id: string) {
    return this.portal.revokeGrant(auth, id);
  }
}

@Module({
  imports: [AuditModule, AuthModule, FrameworksModule],
  controllers: [PortalController],
  providers: [PortalService],
})
export class PortalModule {}
