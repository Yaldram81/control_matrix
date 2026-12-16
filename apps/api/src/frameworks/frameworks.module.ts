import { Controller, Get, Injectable, Module, NotFoundException, Param } from '@nestjs/common';
import { AuthContext, CurrentAuth, RequirePermissions } from '../common/auth-context';
import { UuidParam } from '../common/uuid-param';
import { PrismaService } from '../prisma/prisma.module';

@Injectable()
export class FrameworksService {
  constructor(private readonly prisma: PrismaService) {}

  /** Framework catalogue with this tenant's coverage (requirements mapped to an ACTIVE control). */
  async listWithCoverage(tenantId: string) {
    const [frameworks, covered] = await Promise.all([
      this.prisma.framework.findMany({
        orderBy: { code: 'asc' },
        include: { _count: { select: { requirements: true } } },
      }),
      this.prisma.requirement.findMany({
        where: { controls: { some: { tenantId, control: { status: 'ACTIVE' } } } },
        select: { frameworkId: true },
      }),
    ]);
    const coveredBy = new Map<string, number>();
    for (const r of covered) coveredBy.set(r.frameworkId, (coveredBy.get(r.frameworkId) ?? 0) + 1);

    return frameworks.map((f) => {
      const total = f._count.requirements;
      const coveredCount = coveredBy.get(f.id) ?? 0;
      return {
        id: f.id,
        code: f.code,
        name: f.name,
        version: f.version,
        requirementCount: total,
        coveredCount,
        coveragePct: total === 0 ? 0 : Math.round((coveredCount / total) * 100),
      };
    });
  }

  async requirements(tenantId: string, frameworkId: string) {
    const framework = await this.prisma.framework.findUnique({
      where: { id: frameworkId },
      include: {
        requirements: {
          orderBy: { code: 'asc' },
          include: {
            controls: {
              where: { tenantId },
              include: { control: { select: { id: true, refId: true, title: true, status: true } } },
            },
          },
        },
      },
    });
    if (!framework) throw new NotFoundException('Framework not found');
    return {
      id: framework.id,
      code: framework.code,
      name: framework.name,
      version: framework.version,
      requirements: framework.requirements.map((r) => ({
        id: r.id,
        code: r.code,
        title: r.title,
        controls: r.controls.map((c) => c.control),
      })),
    };
  }
}

@Controller('frameworks')
@RequirePermissions('framework:read')
export class FrameworksController {
  constructor(private readonly frameworks: FrameworksService) {}

  @Get()
  list(@CurrentAuth() auth: AuthContext) {
    return this.frameworks.listWithCoverage(auth.tenantId);
  }

  @Get(':id')
  get(@CurrentAuth() auth: AuthContext, @Param('id', UuidParam) id: string) {
    return this.frameworks.requirements(auth.tenantId, id);
  }
}

@Module({
  controllers: [FrameworksController],
  providers: [FrameworksService],
  exports: [FrameworksService],
})
export class FrameworksModule {}
