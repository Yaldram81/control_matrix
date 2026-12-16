import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  evaluateKriStatus,
  type AnalyticType,
  type CreateConnectorInput,
  type CreateKriInput,
  type CreateMonitorRuleInput,
  type DatasetType,
  type IngestSnapshotInput,
  type ListQuery,
  type MeasureKriInput,
  type TriageExceptionInput,
} from '@controlmatrix/shared';
import { canonicalJson } from '../audit/audit-hash';
import { AuditService } from '../audit/audit.service';
import { AuthContext } from '../common/auth-context';
import { sha256Hex } from '../common/crypto';
import { nextRefId } from '../common/ref-id';
import { PrismaService } from '../prisma/prisma.module';
import { UsersService } from '../users/users.module';
import { ANALYTIC_METADATA, runAnalytic, type DatasetMap } from './analytics-engine';
import { generateSampleDataset } from './sample-feeds';

const USER_REF = { select: { id: true, name: true } } as const;

@Injectable()
export class CcmService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly users: UsersService,
  ) {}

  /* ------------------------------------------------------------------ */
  /* Connectors & Data Snapshots                                          */
  /* ------------------------------------------------------------------ */

  listConnectors(tenantId: string) {
    return this.prisma.dataConnector.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      include: {
        snapshots: {
          orderBy: { ingestedAt: 'desc' },
          take: 1,
          select: { id: true, recordCount: true, payloadHash: true, ingestedAt: true },
        },
        _count: { select: { snapshots: true } },
      },
    });
  }

  async createConnector(auth: AuthContext, input: CreateConnectorInput) {
    return this.prisma.$transaction(async (tx) => {
      const connector = await tx.dataConnector.create({
        data: {
          tenantId: auth.tenantId,
          name: input.name,
          type: input.type,
          datasetType: input.datasetType,
          endpointHost: input.endpointHost ?? null,
          description: input.description ?? null,
          createdById: auth.userId,
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'ccm.connector_created',
        entityType: 'data_connector',
        entityId: connector.id,
        data: { name: connector.name, type: connector.type, datasetType: connector.datasetType },
      });
      return connector;
    });
  }

  async ingestSnapshot(auth: AuthContext, connectorId: string, input: IngestSnapshotInput) {
    const connector = await this.prisma.dataConnector.findFirst({ where: { id: connectorId, tenantId: auth.tenantId } });
    if (!connector) throw new NotFoundException('Connector not found');

    const normalized = JSON.parse(JSON.stringify(input.records)) as Prisma.InputJsonValue;
    const payloadHash = sha256Hex(canonicalJson(normalized));

    return this.prisma.$transaction(async (tx) => {
      const snapshot = await tx.dataSnapshot.create({
        data: {
          tenantId: auth.tenantId,
          connectorId: connector.id,
          datasetType: connector.datasetType,
          recordCount: input.records.length,
          payloadHash,
          records: normalized,
        },
      });
      await tx.dataConnector.update({
        where: { id: connector.id },
        data: { lastSyncAt: snapshot.ingestedAt, status: 'HEALTHY' },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'ccm.snapshot_ingested',
        entityType: 'data_snapshot',
        entityId: snapshot.id,
        data: {
          connectorName: connector.name,
          datasetType: connector.datasetType,
          recordCount: snapshot.recordCount,
          payloadHash,
        },
      });
      return {
        id: snapshot.id,
        connectorId: snapshot.connectorId,
        datasetType: snapshot.datasetType,
        recordCount: snapshot.recordCount,
        payloadHash: snapshot.payloadHash,
        ingestedAt: snapshot.ingestedAt,
      };
    });
  }

  async syncSampleFeed(auth: AuthContext, connectorId: string) {
    const connector = await this.prisma.dataConnector.findFirst({ where: { id: connectorId, tenantId: auth.tenantId } });
    if (!connector) throw new NotFoundException('Connector not found');
    const records = generateSampleDataset(connector.datasetType as DatasetType);
    return this.ingestSnapshot(auth, connectorId, { records });
  }

  /* ------------------------------------------------------------------ */
  /* CCM Rules & Analytic Execution                                       */
  /* ------------------------------------------------------------------ */

  analyticCatalogue() {
    return Object.entries(ANALYTIC_METADATA).map(([type, meta]) => ({ type, ...meta }));
  }

  async listRules(tenantId: string) {
    const rules = await this.prisma.monitorRule.findMany({
      where: { tenantId },
      orderBy: { refId: 'asc' },
      include: {
        control: { select: { id: true, refId: true, title: true, isKey: true } },
        runs: { orderBy: { executedAt: 'desc' }, take: 1 },
        _count: { select: { exceptions: { where: { status: { in: ['OPEN', 'INVESTIGATING'] } } }, runs: true } },
      },
    });
    return rules.map((r) => ({
      ...r,
      openExceptions: r._count.exceptions,
      totalRuns: r._count.runs,
      latestRun: r.runs[0] ?? null,
    }));
  }

  async createRule(auth: AuthContext, input: CreateMonitorRuleInput) {
    const control = await this.prisma.control.findFirst({ where: { id: input.controlId, tenantId: auth.tenantId } });
    if (!control) throw new BadRequestException('Control not found in your organisation');

    return this.prisma.$transaction(async (tx) => {
      const refId = await nextRefId(tx, auth.tenantId, 'rule', 'M');
      const rule = await tx.monitorRule.create({
        data: {
          tenantId: auth.tenantId,
          refId,
          name: input.name,
          description: input.description ?? null,
          controlId: control.id,
          analyticType: input.analyticType,
          schedule: input.schedule,
          severity: input.severity,
          params: input.params as Prisma.InputJsonValue,
          isEnabled: input.isEnabled,
          createdById: auth.userId,
        },
        include: { control: { select: { id: true, refId: true, title: true } } },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'ccm.rule_created',
        entityType: 'monitor_rule',
        entityId: rule.id,
        data: { refId, controlRef: control.refId, analyticType: rule.analyticType, schedule: rule.schedule },
      });
      return rule;
    });
  }

  /**
   * Executes a CCM rule against the latest ingested snapshots for its required datasets,
   * seals the run lineage with SHA-256, raises deduplicated exceptions, and auto-updates bound KRIs.
   */
  async executeRule(auth: AuthContext, ruleId: string) {
    const rule = await this.prisma.monitorRule.findFirst({
      where: { id: ruleId, tenantId: auth.tenantId },
      include: { control: { select: { refId: true } }, kris: true },
    });
    if (!rule) throw new NotFoundException('Monitor rule not found');

    const meta = ANALYTIC_METADATA[rule.analyticType as AnalyticType];
    const datasets: DatasetMap = {};
    const snapshotHashes: Record<string, string> = {};

    for (const ds of meta.requiredDatasets) {
      const latest = await this.prisma.dataSnapshot.findFirst({
        where: { tenantId: auth.tenantId, datasetType: ds },
        orderBy: { ingestedAt: 'desc' },
      });
      if (!latest) {
        throw new BadRequestException(
          `No ingested data snapshot for dataset "${ds}". Create & sync a connector for ${ds} first.`,
        );
      }
      datasets[ds] = Array.isArray(latest.records) ? (latest.records as Array<Record<string, unknown>>) : [];
      snapshotHashes[ds] = latest.payloadHash;
    }

    const result = runAnalytic(
      rule.analyticType as AnalyticType,
      datasets,
      (rule.params as Record<string, unknown>) ?? {},
    );

    const exceptionCount = result.findings.length;
    const passRate =
      result.recordsEvaluated === 0
        ? 100
        : Math.max(0, Math.round(((result.recordsEvaluated - exceptionCount) / result.recordsEvaluated) * 100));
    const status = exceptionCount === 0 ? 'PASSED' : 'EXCEPTIONS_FOUND';

    const resultHash = sha256Hex(
      canonicalJson({
        ruleId: rule.id,
        ruleVersion: rule.version,
        snapshotHashes,
        recordsEvaluated: result.recordsEvaluated,
        findings: result.findings.map((f) => ({ recordKey: f.recordKey, summary: f.summary })),
      }),
    );

    return this.prisma.$transaction(async (tx) => {
      const run = await tx.ruleRun.create({
        data: {
          tenantId: auth.tenantId,
          ruleId: rule.id,
          ruleVersion: rule.version,
          status,
          recordsEvaluated: result.recordsEvaluated,
          exceptionCount,
          passRate,
          snapshotHashes: snapshotHashes as Prisma.InputJsonValue,
          resultHash,
          executedById: auth.userId,
        },
      });

      // Deduplicate: do not re-raise exceptions already active or explicitly suppressed/dismissed.
      const existing = await tx.monitorException.findMany({
        where: {
          tenantId: auth.tenantId,
          ruleId: rule.id,
          status: { in: ['OPEN', 'INVESTIGATING', 'SUPPRESSED', 'FALSE_POSITIVE'] },
        },
        select: { recordKey: true },
      });
      const existingKeys = new Set(existing.map((e) => e.recordKey));

      let newExceptions = 0;
      for (const f of result.findings) {
        if (existingKeys.has(f.recordKey)) continue;
        const exRef = await nextRefId(tx, auth.tenantId, 'exception', 'EX');
        await tx.monitorException.create({
          data: {
            tenantId: auth.tenantId,
            refId: exRef,
            ruleId: rule.id,
            runId: run.id,
            recordKey: f.recordKey.slice(0, 160),
            summary: f.summary.slice(0, 400),
            details: f.details as Prisma.InputJsonValue,
            severity: rule.severity,
          },
        });
        existingKeys.add(f.recordKey);
        newExceptions += 1;
      }

      await tx.monitorRule.update({
        where: { id: rule.id },
        data: { lastRunAt: run.executedAt, lastHealth: passRate },
      });

      // Automatically feed linked KRIs with current exception count
      const openCount = await tx.monitorException.count({
        where: { tenantId: auth.tenantId, ruleId: rule.id, status: { in: ['OPEN', 'INVESTIGATING'] } },
      });
      for (const kri of rule.kris) {
        const kriStatus = evaluateKriStatus(openCount, kri.greenMax, kri.amberMax);
        await tx.kriMeasurement.create({
          data: {
            tenantId: auth.tenantId,
            kriId: kri.id,
            value: openCount,
            status: kriStatus,
            notes: `Auto-updated by CCM rule ${rule.refId} (${exceptionCount} detected in run)`,
          },
        });
        await tx.kri.update({
          where: { id: kri.id },
          data: { currentValue: openCount, status: kriStatus, lastMeasuredAt: run.executedAt },
        });
        if (kriStatus === 'RED') {
          await this.audit.record(tx, {
            tenantId: auth.tenantId,
            actorId: auth.userId,
            action: 'kri.breach',
            entityType: 'kri',
            entityId: kri.id,
            data: { kriRef: kri.refId, value: openCount, amberMax: kri.amberMax, ruleRef: rule.refId },
          });
        }
      }

      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'ccm.rule_executed',
        entityType: 'rule_run',
        entityId: run.id,
        data: {
          ruleRef: rule.refId,
          controlRef: rule.control.refId,
          recordsEvaluated: result.recordsEvaluated,
          exceptionCount,
          newExceptions,
          passRate,
          resultHash,
        },
      });

      return { run, newExceptions, openExceptions: openCount };
    });
  }

  /* ------------------------------------------------------------------ */
  /* Exception Management & Escalation to Issue                           */
  /* ------------------------------------------------------------------ */

  async listExceptions(tenantId: string, q: ListQuery & { status?: string; severity?: string }) {
    const where: Prisma.MonitorExceptionWhereInput = {
      tenantId,
      ...(q.status ? { status: q.status as Prisma.EnumExceptionStatusFilter['equals'] } : {}),
      ...(q.severity ? { severity: q.severity as Prisma.EnumExceptionSeverityFilter['equals'] } : {}),
      ...(q.search
        ? {
            OR: [
              { refId: { contains: q.search, mode: 'insensitive' } },
              { summary: { contains: q.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, items] = await this.prisma.$transaction([
      this.prisma.monitorException.count({ where }),
      this.prisma.monitorException.findMany({
        where,
        include: {
          rule: { select: { id: true, refId: true, name: true, control: { select: { id: true, refId: true } } } },
          assignee: USER_REF,
          escalatedIssue: { select: { id: true, refId: true, status: true } },
        },
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);

    return { total, page: q.page, pageSize: q.pageSize, items };
  }

  async triageException(auth: AuthContext, id: string, input: TriageExceptionInput) {
    const existing = await this.prisma.monitorException.findFirst({ where: { id, tenantId: auth.tenantId } });
    if (!existing) throw new NotFoundException('Exception not found');
    if (input.assigneeId !== undefined) await this.users.assertTenantUser(auth.tenantId, input.assigneeId);

    const terminal = input.status === 'RESOLVED' || input.status === 'FALSE_POSITIVE' || input.status === 'SUPPRESSED';
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.monitorException.update({
        where: { id: existing.id },
        data: {
          status: input.status,
          ...(input.justification !== undefined ? { justification: input.justification } : {}),
          ...(input.assigneeId !== undefined ? { assigneeId: input.assigneeId } : {}),
          resolvedAt: terminal ? new Date() : null,
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'ccm.exception_triaged',
        entityType: 'monitor_exception',
        entityId: id,
        data: {
          refId: existing.refId,
          before: existing.status,
          after: updated.status,
          justification: input.justification ?? null,
        },
      });
      return updated;
    });
  }

  /** Escalates a CCM exception into a tracked Issue / Deficiency for formal remediation. */
  async escalateException(auth: AuthContext, id: string) {
    const ex = await this.prisma.monitorException.findFirst({
      where: { id, tenantId: auth.tenantId },
      include: { rule: { select: { refId: true, name: true, controlId: true } } },
    });
    if (!ex) throw new NotFoundException('Exception not found');
    if (ex.escalatedIssueId) throw new BadRequestException('Exception has already been escalated to an issue');

    const issueSeverity =
      ex.severity === 'CRITICAL'
        ? 'SIGNIFICANT_DEFICIENCY'
        : ex.severity === 'HIGH'
          ? 'CONTROL_DEFICIENCY'
          : 'OBSERVATION';

    return this.prisma.$transaction(async (tx) => {
      const issueRef = await nextRefId(tx, auth.tenantId, 'issue', 'I');
      const issue = await tx.issue.create({
        data: {
          tenantId: auth.tenantId,
          refId: issueRef,
          title: `[CCM ${ex.refId}] ${ex.summary}`.slice(0, 200),
          description: `Escalated from Continuous Control Monitoring rule ${ex.rule.refId} (${ex.rule.name}).\nDetails: ${JSON.stringify(ex.details)}`,
          source: 'CONTINUOUS_MONITORING',
          severity: issueSeverity,
          controlId: ex.rule.controlId,
          ownerId: ex.assigneeId ?? null,
          createdById: auth.userId,
        },
      });
      await tx.monitorException.update({
        where: { id: ex.id },
        data: { status: 'ESCALATED', escalatedIssueId: issue.id },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'ccm.exception_escalated',
        entityType: 'monitor_exception',
        entityId: ex.id,
        data: { exceptionRef: ex.refId, issueRef: issue.refId, issueId: issue.id },
      });
      return issue;
    });
  }

  /* ------------------------------------------------------------------ */
  /* Key Risk Indicators (KRIs)                                           */
  /* ------------------------------------------------------------------ */

  listKris(tenantId: string) {
    return this.prisma.kri.findMany({
      where: { tenantId },
      orderBy: { refId: 'asc' },
      include: {
        risk: { select: { id: true, refId: true, title: true } },
        monitorRule: { select: { id: true, refId: true, name: true } },
        owner: USER_REF,
        measurements: { orderBy: { measuredAt: 'desc' }, take: 5 },
      },
    });
  }

  async createKri(auth: AuthContext, input: CreateKriInput) {
    const risk = await this.prisma.risk.findFirst({ where: { id: input.riskId, tenantId: auth.tenantId, archivedAt: null } });
    if (!risk) throw new BadRequestException('Risk not found in your organisation');
    if (input.monitorRuleId) {
      const ok = await this.prisma.monitorRule.count({ where: { id: input.monitorRuleId, tenantId: auth.tenantId } });
      if (!ok) throw new BadRequestException('Monitor rule not found in your organisation');
    }
    await this.users.assertTenantUser(auth.tenantId, input.ownerId);

    return this.prisma.$transaction(async (tx) => {
      const refId = await nextRefId(tx, auth.tenantId, 'kri', 'KRI');
      const kri = await tx.kri.create({
        data: {
          tenantId: auth.tenantId,
          refId,
          name: input.name,
          description: input.description ?? null,
          riskId: risk.id,
          monitorRuleId: input.monitorRuleId ?? null,
          metricUnit: input.metricUnit,
          greenMax: input.greenMax,
          amberMax: input.amberMax,
          ownerId: input.ownerId ?? null,
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'kri.created',
        entityType: 'kri',
        entityId: kri.id,
        data: { refId, riskRef: risk.refId, greenMax: kri.greenMax, amberMax: kri.amberMax },
      });
      return kri;
    });
  }

  async measureKri(auth: AuthContext, id: string, input: MeasureKriInput) {
    const kri = await this.prisma.kri.findFirst({ where: { id, tenantId: auth.tenantId } });
    if (!kri) throw new NotFoundException('KRI not found');

    const status = evaluateKriStatus(input.value, kri.greenMax, kri.amberMax);
    return this.prisma.$transaction(async (tx) => {
      const measurement = await tx.kriMeasurement.create({
        data: { tenantId: auth.tenantId, kriId: kri.id, value: input.value, status, notes: input.notes ?? null },
      });
      const updated = await tx.kri.update({
        where: { id: kri.id },
        data: { currentValue: input.value, status, lastMeasuredAt: measurement.measuredAt },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: status === 'RED' ? 'kri.breach' : 'kri.measured',
        entityType: 'kri',
        entityId: kri.id,
        data: { refId: kri.refId, value: input.value, status },
      });
      return updated;
    });
  }
}
