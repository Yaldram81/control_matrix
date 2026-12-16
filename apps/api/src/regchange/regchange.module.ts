import { BadRequestException, Body, Controller, Get, Injectable, Module, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import {
  createRegUpdateSchema,
  updateRegUpdateSchema,
  type CreateRegUpdateInput,
  type UpdateRegUpdateInput,
} from '@controlmatrix/shared';
import { AuditModule } from '../audit/audit.module';
import { AuditService } from '../audit/audit.service';
import { AuthContext, CurrentAuth, RequirePermissions } from '../common/auth-context';
import { nextRefId } from '../common/ref-id';
import { UuidParam } from '../common/uuid-param';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PrismaService } from '../prisma/prisma.module';
import { UsersModule, UsersService } from '../users/users.module';

const CURATED_REG_FEED = [
  {
    sourceKey: 'DORA-2026-ICT-REGISTER',
    regulator: 'EBA / ESMA / EIOPA',
    jurisdiction: 'European Union',
    title: 'DORA Register of Information & Critical ICT Third-Party Oversight',
    summary:
      'Financial entities must maintain a complete register of ICT third-party arrangements, conduct threat-led penetration testing (TLPT), and report major ICT incidents within strict timelines.',
    impactLevel: 'CRITICAL' as const,
    effectiveDate: '2026-04-30',
    frameworkCode: 'DORA',
  },
  {
    sourceKey: 'PCIDSS-401-MFA-SCRIPTS',
    regulator: 'PCI SSC',
    jurisdiction: 'Global',
    title: 'PCI DSS 4.0.1 Mandatory MFA & Client-Side Payment Script Integrity',
    summary:
      'Enforces MFA for all access into the cardholder data environment (Req 8.4.2), automated log review (Req 10.4.1.1), and HTTP header / script integrity controls on payment pages (Req 6.4.3).',
    impactLevel: 'HIGH' as const,
    effectiveDate: '2026-03-31',
    frameworkCode: 'PCI-DSS-4.0',
  },
  {
    sourceKey: 'PCAOB-AS2201-IPE-CCM',
    regulator: 'PCAOB / SEC',
    jurisdiction: 'United States',
    title: 'PCAOB Inspection Focus on IPE Completeness & Automated Control Reliance',
    summary:
      'Heightened external-auditor scrutiny over Information Produced by the Entity (IPE) report parameters, key-report completeness checks, and continuous monitoring rule change management.',
    impactLevel: 'HIGH' as const,
    effectiveDate: '2026-12-31',
    frameworkCode: 'SOX-ITGC',
  },
  {
    sourceKey: 'EU-AI-ACT-HIGHRISK-2026',
    regulator: 'European Commission',
    jurisdiction: 'European Union',
    title: 'EU AI Act High-Risk System Governance & Human Oversight Mandate',
    summary:
      'Requires documented AI risk management, data provenance logging, human-in-the-loop oversight, and transparency disclosures aligned with ISO/IEC 42001.',
    impactLevel: 'HIGH' as const,
    effectiveDate: '2026-08-02',
    frameworkCode: 'GDPR',
  },
  {
    sourceKey: 'NIST-CSF-20-GOVERN',
    regulator: 'NIST',
    jurisdiction: 'United States / Global',
    title: 'NIST CSF 2.0 Govern (GV) & Supply Chain Risk Management Alignment',
    summary:
      'Elevates cybersecurity governance, board oversight, and third-party supply-chain risk monitoring to a top-level framework function.',
    impactLevel: 'MEDIUM' as const,
    effectiveDate: '2026-06-01',
    frameworkCode: 'NIST-CSF-2.0',
  },
];

function toDate(value: string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return new Date(`${value}T00:00:00.000Z`);
}

@Injectable()
export class RegChangeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly users: UsersService,
  ) {}

  list(tenantId: string) {
    return this.prisma.regulatoryUpdate.findMany({
      where: { tenantId },
      orderBy: [{ status: 'asc' }, { effectiveDate: 'asc' }],
      include: {
        framework: { select: { id: true, code: true, name: true } },
        owner: { select: { id: true, name: true } },
      },
    });
  }

  async create(auth: AuthContext, input: CreateRegUpdateInput) {
    await this.users.assertTenantUser(auth.tenantId, input.ownerId);
    if (input.frameworkId) {
      const ok = await this.prisma.framework.count({ where: { id: input.frameworkId } });
      if (!ok) throw new BadRequestException('Framework not found');
    }

    return this.prisma.$transaction(async (tx) => {
      const refId = await nextRefId(tx, auth.tenantId, 'reg', 'REG');
      const item = await tx.regulatoryUpdate.create({
        data: {
          tenantId: auth.tenantId,
          refId,
          regulator: input.regulator,
          jurisdiction: input.jurisdiction,
          title: input.title,
          summary: input.summary,
          impactLevel: input.impactLevel,
          effectiveDate: toDate(input.effectiveDate) ?? null,
          frameworkId: input.frameworkId ?? null,
          ownerId: input.ownerId ?? auth.userId,
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'regchange.created',
        entityType: 'regulatory_update',
        entityId: item.id,
        data: { refId, regulator: item.regulator, title: item.title },
      });
      return item;
    });
  }

  async update(auth: AuthContext, id: string, input: UpdateRegUpdateInput) {
    const existing = await this.prisma.regulatoryUpdate.findFirst({ where: { id, tenantId: auth.tenantId } });
    if (!existing) throw new NotFoundException('Regulatory update not found');
    if (input.ownerId !== undefined) await this.users.assertTenantUser(auth.tenantId, input.ownerId);

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.regulatoryUpdate.update({
        where: { id: existing.id },
        data: {
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(input.impactLevel !== undefined ? { impactLevel: input.impactLevel } : {}),
          ...(input.impactNotes !== undefined ? { impactNotes: input.impactNotes } : {}),
          ...(input.frameworkId !== undefined ? { frameworkId: input.frameworkId } : {}),
          ...(input.ownerId !== undefined ? { ownerId: input.ownerId } : {}),
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'regchange.updated',
        entityType: 'regulatory_update',
        entityId: id,
        data: { refId: existing.refId, status: updated.status },
      });
      return updated;
    });
  }

  /** Syncs curated regulatory horizon updates, deduplicating by sourceKey. */
  async syncFeed(auth: AuthContext) {
    const [existing, frameworks] = await Promise.all([
      this.prisma.regulatoryUpdate.findMany({
        where: { tenantId: auth.tenantId, sourceKey: { not: null } },
        select: { sourceKey: true },
      }),
      this.prisma.framework.findMany({ select: { id: true, code: true } }),
    ]);
    const seen = new Set(existing.map((e) => e.sourceKey));
    const fwByCode = new Map(frameworks.map((f) => [f.code, f.id]));

    let added = 0;
    await this.prisma.$transaction(async (tx) => {
      for (const item of CURATED_REG_FEED) {
        if (seen.has(item.sourceKey)) continue;
        const refId = await nextRefId(tx, auth.tenantId, 'reg', 'REG');
        await tx.regulatoryUpdate.create({
          data: {
            tenantId: auth.tenantId,
            refId,
            sourceKey: item.sourceKey,
            regulator: item.regulator,
            jurisdiction: item.jurisdiction,
            title: item.title,
            summary: item.summary,
            impactLevel: item.impactLevel,
            effectiveDate: new Date(`${item.effectiveDate}T00:00:00.000Z`),
            frameworkId: fwByCode.get(item.frameworkCode) ?? null,
          },
        });
        added += 1;
      }
      if (added > 0) {
        await this.audit.record(tx, {
          tenantId: auth.tenantId,
          actorId: auth.userId,
          action: 'regchange.feed_synced',
          entityType: 'regulatory_update',
          data: { added },
        });
      }
    });

    return { added, totalFeed: CURATED_REG_FEED.length };
  }
}

@Controller('regchange')
export class RegChangeController {
  constructor(private readonly reg: RegChangeService) {}

  @Get()
  @RequirePermissions('regchange:read')
  list(@CurrentAuth() auth: AuthContext) {
    return this.reg.list(auth.tenantId);
  }

  @Post()
  @RequirePermissions('regchange:write')
  create(@CurrentAuth() auth: AuthContext, @Body(new ZodValidationPipe(createRegUpdateSchema)) body: CreateRegUpdateInput) {
    return this.reg.create(auth, body);
  }

  @Patch(':id')
  @RequirePermissions('regchange:write')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body(new ZodValidationPipe(updateRegUpdateSchema)) body: UpdateRegUpdateInput,
  ) {
    return this.reg.update(auth, id, body);
  }

  @Post('sync')
  @RequirePermissions('regchange:write')
  sync(@CurrentAuth() auth: AuthContext) {
    return this.reg.syncFeed(auth);
  }
}

@Module({
  imports: [AuditModule, UsersModule],
  controllers: [RegChangeController],
  providers: [RegChangeService],
})
export class RegChangeModule {}
