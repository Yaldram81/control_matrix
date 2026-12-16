import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import {
  createControlSchema,
  createRiskSchema,
  csvImportSchema,
  hasPermission,
  type CsvImportInput,
} from '@controlmatrix/shared';
import type { Response } from 'express';
import { z } from 'zod';
import { AuditModule } from '../audit/audit.module';
import { AuditService } from '../audit/audit.service';
import { AuthContext, CurrentAuth, RequirePermissions } from '../common/auth-context';
import { parseCsv, toCsv } from '../common/csv';
import { nextRefId } from '../common/ref-id';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PrismaService } from '../prisma/prisma.module';
import { withScores } from '../risks/risks.service';

const exportQuerySchema = z.object({ scope: z.enum(['rcm', 'risks', 'controls', 'audit']).default('rcm') }).strict();

@Injectable()
export class RcmService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async exportCsv(auth: AuthContext, scope: 'rcm' | 'risks' | 'controls' | 'audit'): Promise<{ filename: string; csv: string }> {
    const tenantId = auth.tenantId;

    if (scope === 'audit') {
      if (!hasPermission(auth.role, 'audit:read')) {
        throw new ForbiddenException('Insufficient permissions to export audit trail');
      }
      const events = await this.prisma.auditEvent.findMany({
        where: { tenantId },
        orderBy: { seq: 'asc' },
        take: 10_000,
      });
      const csv = toCsv(
        ['Seq', 'Timestamp', 'ActorId', 'Action', 'EntityType', 'EntityId', 'Hash', 'PrevHash'],
        events.map((e) => [e.seq, e.createdAt.toISOString(), e.actorId ?? '', e.action, e.entityType, e.entityId ?? '', e.hash, e.prevHash]),
      );
      return { filename: 'controlmatrix-audit-trail.csv', csv };
    }

    if (scope === 'risks') {
      const risks = await this.prisma.risk.findMany({
        where: { tenantId, archivedAt: null },
        include: { owner: { select: { name: true } }, process: { select: { code: true, name: true } } },
        orderBy: { refId: 'asc' },
      });
      const csv = toCsv(
        [
          'RefId',
          'Title',
          'Category',
          'Process',
          'Owner',
          'Likelihood',
          'Impact',
          'InherentScore',
          'InherentRating',
          'ResidualLikelihood',
          'ResidualImpact',
          'ResidualScore',
          'ResidualRating',
          'Treatment',
          'Status',
        ],
        risks.map((raw) => {
          const r = withScores(raw);
          return [
            r.refId,
            r.title,
            r.category,
            r.process ? `${r.process.code} ${r.process.name}` : '',
            r.owner?.name ?? '',
            r.likelihood,
            r.impact,
            r.inherentScore,
            r.inherentRating,
            r.residualLikelihood ?? '',
            r.residualImpact ?? '',
            r.residualScore ?? '',
            r.residualRating ?? '',
            r.treatment,
            r.status,
          ];
        }),
      );
      return { filename: 'controlmatrix-risks.csv', csv };
    }

    if (scope === 'controls') {
      const controls = await this.prisma.control.findMany({
        where: { tenantId },
        include: {
          owner: { select: { name: true } },
          process: { select: { code: true, name: true } },
          requirements: { include: { requirement: { include: { framework: { select: { code: true } } } } } },
        },
        orderBy: { refId: 'asc' },
      });
      const csv = toCsv(
        ['RefId', 'Title', 'Objective', 'Type', 'Nature', 'Frequency', 'IsKey', 'Process', 'Owner', 'Status', 'Frameworks'],
        controls.map((c) => [
          c.refId,
          c.title,
          c.objective ?? '',
          c.type,
          c.nature,
          c.frequency,
          c.isKey ? 'YES' : 'NO',
          c.process ? `${c.process.code} ${c.process.name}` : '',
          c.owner?.name ?? '',
          c.status,
          c.requirements.map((r) => `${r.requirement.framework.code}:${r.requirement.code}`).join('; '),
        ]),
      );
      return { filename: 'controlmatrix-controls.csv', csv };
    }

    // Full Risk-Control Matrix (RCM)
    const risks = await this.prisma.risk.findMany({
      where: { tenantId, archivedAt: null },
      include: {
        process: { include: { entity: { select: { code: true, name: true } } } },
        controls: {
          include: {
            control: {
              include: {
                owner: { select: { name: true } },
                requirements: { include: { requirement: { include: { framework: { select: { code: true } } } } } },
              },
            },
          },
        },
      },
      orderBy: { refId: 'asc' },
    });

    const rows: Array<Array<unknown>> = [];
    for (const raw of risks) {
      const r = withScores(raw);
      const entityLabel = r.process ? `${r.process.entity.code} - ${r.process.entity.name}` : '';
      const processLabel = r.process ? `${r.process.code} - ${r.process.name}` : '';
      if (r.controls.length === 0) {
        rows.push([
          entityLabel,
          processLabel,
          r.refId,
          r.title,
          r.category,
          `${r.inherentScore} (${r.inherentRating})`,
          r.residualRating ? `${r.residualScore} (${r.residualRating})` : 'Unassessed',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
        ]);
      } else {
        for (const { control: c } of r.controls) {
          rows.push([
            entityLabel,
            processLabel,
            r.refId,
            r.title,
            r.category,
            `${r.inherentScore} (${r.inherentRating})`,
            r.residualRating ? `${r.residualScore} (${r.residualRating})` : 'Unassessed',
            c.refId,
            c.title,
            c.type,
            c.nature,
            c.frequency,
            c.isKey ? 'YES' : 'NO',
            c.requirements.map((req) => `${req.requirement.framework.code}:${req.requirement.code}`).join('; '),
          ]);
        }
      }
    }

    const csv = toCsv(
      [
        'Entity',
        'Process',
        'RiskRef',
        'RiskTitle',
        'RiskCategory',
        'InherentRisk',
        'ResidualRisk',
        'ControlRef',
        'ControlTitle',
        'ControlType',
        'ControlNature',
        'Frequency',
        'KeyControl',
        'FrameworkMappings',
      ],
      rows,
    );
    return { filename: 'controlmatrix-rcm.csv', csv };
  }

  async importRisks(auth: AuthContext, input: CsvImportInput) {
    let records: Array<Record<string, string>>;
    try {
      records = parseCsv(input.csv, 250);
    } catch (err) {
      throw new BadRequestException(err instanceof Error ? err.message : 'Invalid CSV');
    }
    if (records.length === 0) throw new BadRequestException('CSV contains no data rows');

    const processes = await this.prisma.businessProcess.findMany({
      where: { tenantId: auth.tenantId },
      select: { id: true, code: true },
    });
    const procByCode = new Map(processes.map((p) => [p.code.toUpperCase(), p.id]));

    const validRows: Array<z.infer<typeof createRiskSchema>> = [];
    const errors: Array<{ row: number; message: string }> = [];

    records.forEach((rec, i) => {
      const rowNum = i + 2;
      const procCode = (rec.processcode || rec.process || '').toUpperCase();
      const processId = procCode ? procByCode.get(procCode) : undefined;
      if (procCode && !processId) {
        errors.push({ row: rowNum, message: `Unknown process code "${procCode}"` });
        return;
      }

      const candidate = {
        title: rec.title ?? '',
        description: rec.description || undefined,
        category: (rec.category || 'OPERATIONAL').toUpperCase(),
        processId: processId ?? null,
        likelihood: Number(rec.likelihood),
        impact: Number(rec.impact),
        residualLikelihood: rec.residuallikelihood ? Number(rec.residuallikelihood) : null,
        residualImpact: rec.residualimpact ? Number(rec.residualimpact) : null,
        treatment: (rec.treatment || 'MITIGATE').toUpperCase(),
        status: (rec.status || 'OPEN').toUpperCase(),
      };

      const parsed = createRiskSchema.safeParse(candidate);
      if (!parsed.success) {
        errors.push({ row: rowNum, message: parsed.error.issues.map((x) => `${x.path.join('.')}: ${x.message}`).join('; ') });
      } else {
        validRows.push(parsed.data);
      }
    });

    if (validRows.length === 0) {
      return { imported: 0, errors };
    }

    await this.prisma.$transaction(async (tx) => {
      const refs: string[] = [];
      for (const row of validRows) {
        const refId = await nextRefId(tx, auth.tenantId, 'risk', 'R');
        refs.push(refId);
        await tx.risk.create({
          data: {
            ...row,
            ownerId: null,
            processId: row.processId ?? null,
            refId,
            tenantId: auth.tenantId,
            createdById: auth.userId,
          },
        });
      }
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'risk.bulk_imported',
        entityType: 'risk',
        data: { count: validRows.length, refs: refs.slice(0, 20) },
      });
    });

    return { imported: validRows.length, errors };
  }

  async importControls(auth: AuthContext, input: CsvImportInput) {
    let records: Array<Record<string, string>>;
    try {
      records = parseCsv(input.csv, 250);
    } catch (err) {
      throw new BadRequestException(err instanceof Error ? err.message : 'Invalid CSV');
    }
    if (records.length === 0) throw new BadRequestException('CSV contains no data rows');

    const processes = await this.prisma.businessProcess.findMany({
      where: { tenantId: auth.tenantId },
      select: { id: true, code: true },
    });
    const procByCode = new Map(processes.map((p) => [p.code.toUpperCase(), p.id]));

    const validRows: Array<z.infer<typeof createControlSchema>> = [];
    const errors: Array<{ row: number; message: string }> = [];

    records.forEach((rec, i) => {
      const rowNum = i + 2;
      const procCode = (rec.processcode || rec.process || '').toUpperCase();
      const processId = procCode ? procByCode.get(procCode) : undefined;
      if (procCode && !processId) {
        errors.push({ row: rowNum, message: `Unknown process code "${procCode}"` });
        return;
      }

      const keyRaw = (rec.iskey || rec.key || '').toLowerCase();
      const candidate = {
        title: rec.title ?? '',
        objective: rec.objective || undefined,
        description: rec.description || undefined,
        type: (rec.type || 'PREVENTIVE').toUpperCase(),
        nature: (rec.nature || 'MANUAL').toUpperCase(),
        frequency: (rec.frequency || 'MONTHLY').toUpperCase(),
        isKey: keyRaw === 'true' || keyRaw === 'yes' || keyRaw === '1',
        processId: processId ?? null,
        status: (rec.status || 'DRAFT').toUpperCase(),
      };

      const parsed = createControlSchema.safeParse(candidate);
      if (!parsed.success) {
        errors.push({ row: rowNum, message: parsed.error.issues.map((x) => `${x.path.join('.')}: ${x.message}`).join('; ') });
      } else {
        validRows.push(parsed.data);
      }
    });

    if (validRows.length === 0) {
      return { imported: 0, errors };
    }

    await this.prisma.$transaction(async (tx) => {
      const refs: string[] = [];
      for (const row of validRows) {
        const refId = await nextRefId(tx, auth.tenantId, 'control', 'C');
        refs.push(refId);
        await tx.control.create({
          data: {
            ...row,
            ownerId: null,
            processId: row.processId ?? null,
            refId,
            tenantId: auth.tenantId,
            createdById: auth.userId,
          },
        });
      }
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'control.bulk_imported',
        entityType: 'control',
        data: { count: validRows.length, refs: refs.slice(0, 20) },
      });
    });

    return { imported: validRows.length, errors };
  }
}

@Controller('rcm')
export class RcmController {
  constructor(private readonly rcm: RcmService) {}

  @Get('export')
  @RequirePermissions('risk:read', 'control:read')
  async exportCsv(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(exportQuerySchema)) q: z.infer<typeof exportQuerySchema>,
    @Res() res: Response,
  ): Promise<void> {
    const { filename, csv } = await this.rcm.exportCsv(auth, q.scope);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(csv);
  }

  @Post('import/risks')
  @RequirePermissions('risk:write')
  importRisks(@CurrentAuth() auth: AuthContext, @Body(new ZodValidationPipe(csvImportSchema)) body: CsvImportInput) {
    return this.rcm.importRisks(auth, body);
  }

  @Post('import/controls')
  @RequirePermissions('control:write')
  importControls(@CurrentAuth() auth: AuthContext, @Body(new ZodValidationPipe(csvImportSchema)) body: CsvImportInput) {
    return this.rcm.importControls(auth, body);
  }
}

@Module({
  imports: [AuditModule],
  controllers: [RcmController],
  providers: [RcmService],
})
export class RcmModule {}
