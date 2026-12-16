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
    const [risks, controls, frameworks] = await Promise.all([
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
      this.frameworks.listWithCoverage(tenantId),
    ]);

    const scored = risks.map(withScores);
    const byRating = Object.fromEntries(RATINGS.map((r) => [r, 0])) as Record<Rating, number>;
    for (const r of scored) byRating[r.residualRating ?? r.inherentRating] += 1;

    const active = controls.filter((c) => c.status === 'ACTIVE');
    const automated = active.filter((c) => c.nature === 'AUTOMATED').length;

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
