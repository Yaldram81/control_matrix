import { Controller, Get, Injectable, Module } from '@nestjs/common';
import { buildHeatMap, RATINGS, type Rating } from '@controlmatrix/shared';
import { AuthContext, CurrentAuth, RequirePermissions } from '../common/auth-context';
import { FrameworksModule, FrameworksService } from '../frameworks/frameworks.module';
import { PrismaService } from '../prisma/prisma.module';
import { withScores } from '../risks/risks.service';

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly frameworks: FrameworksService,
  ) {}

  async summary(tenantId: string) {
    const [
      risks,
      controls,
      tests,
      issues,
      evidenceCount,
      openPbcCount,
      rules,
      openExceptions,
      kris,
      pendingAttestations,
      frameworks,
    ] = await Promise.all([
      this.prisma.risk.findMany({
        where: { tenantId, archivedAt: null },
        select: {
          likelihood: true,
          impact: true,
          residualLikelihood: true,
          residualImpact: true,
          status: true,
          _count: { select: { controls: true } },
        },
      }),
      this.prisma.control.findMany({
        where: { tenantId },
        select: { status: true, isKey: true, nature: true },
      }),
      this.prisma.controlTest.findMany({
        where: { tenantId },
        select: { status: true, conclusion: true },
      }),
      this.prisma.issue.findMany({
        where: { tenantId },
        select: { status: true, severity: true, dueDate: true },
      }),
      this.prisma.evidence.count({ where: { tenantId } }),
      this.prisma.evidenceRequest.count({ where: { tenantId, status: { in: ['OPEN', 'REJECTED'] } } }),
      this.prisma.monitorRule.findMany({ where: { tenantId, isEnabled: true }, select: { lastHealth: true } }),
      this.prisma.monitorException.count({ where: { tenantId, status: { in: ['OPEN', 'INVESTIGATING'] } } }),
      this.prisma.kri.findMany({ where: { tenantId }, select: { status: true } }),
      this.prisma.attestationItem.count({
        where: { tenantId, decision: 'PENDING', campaign: { status: 'ACTIVE' } },
      }),
      this.frameworks.listWithCoverage(tenantId),
    ]);

    const scored = risks.map(withScores);
    const byRating = Object.fromEntries(RATINGS.map((r) => [r, 0])) as Record<Rating, number>;
    for (const r of scored) byRating[r.residualRating ?? r.inherentRating] += 1;

    const active = controls.filter((c) => c.status === 'ACTIVE');
    const automated = active.filter((c) => c.nature === 'AUTOMATED').length;

    const approvedTests = tests.filter((t) => t.status === 'APPROVED');
    const effectiveTests = approvedTests.filter((t) => t.conclusion === 'EFFECTIVE').length;

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const openIssues = issues.filter((i) => i.status !== 'CLOSED' && i.status !== 'RISK_ACCEPTED');
    const overdueIssues = openIssues.filter((i) => i.dueDate !== null && i.dueDate.getTime() < today.getTime()).length;
    const significantOrMaterial = openIssues.filter(
      (i) => i.severity === 'SIGNIFICANT_DEFICIENCY' || i.severity === 'MATERIAL_WEAKNESS',
    ).length;

    const measuredRules = rules.filter((r) => r.lastHealth !== null);
    const avgHealthPct =
      measuredRules.length === 0
        ? null
        : Math.round(measuredRules.reduce((acc, r) => acc + (r.lastHealth ?? 0), 0) / measuredRules.length);

    return {
      risks: {
        total: risks.length,
        open: risks.filter((r) => r.status !== 'CLOSED').length,
        withoutControls: risks.filter((r) => r._count.controls === 0).length,
        notAssessed: risks.filter((r) => r.residualLikelihood === null).length,
        byRating,
        inherentHeatMap: buildHeatMap(risks),
        residualHeatMap: buildHeatMap(
          risks
            .filter((r) => r.residualLikelihood !== null && r.residualImpact !== null)
            .map((r) => ({ likelihood: r.residualLikelihood!, impact: r.residualImpact! })),
        ),
      },
      controls: {
        total: controls.length,
        active: active.length,
        draft: controls.filter((c) => c.status === 'DRAFT').length,
        key: active.filter((c) => c.isKey).length,
        automationPct: active.length === 0 ? 0 : Math.round((automated / active.length) * 100),
      },
      tests: {
        total: tests.length,
        inReview: tests.filter((t) => t.status === 'IN_REVIEW').length,
        approved: approvedTests.length,
        effectivePct: approvedTests.length === 0 ? 0 : Math.round((effectiveTests / approvedTests.length) * 100),
      },
      issues: {
        total: issues.length,
        open: openIssues.length,
        overdue: overdueIssues,
        significantOrMaterial,
      },
      evidence: {
        total: evidenceCount,
        openPbc: openPbcCount,
      },
      ccm: {
        activeRules: rules.length,
        avgHealthPct,
        openExceptions,
        redKris: kris.filter((k) => k.status === 'RED').length,
        totalKris: kris.length,
        pendingAttestations,
      },
      frameworks,
    };
  }
}

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('summary')
  @RequirePermissions('risk:read', 'control:read')
  summary(@CurrentAuth() auth: AuthContext) {
    return this.dashboard.summary(auth.tenantId);
  }
}

@Module({
  imports: [FrameworksModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
