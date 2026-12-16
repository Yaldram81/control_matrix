import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateEngagementInput,
  CreateFindingInput,
  CreateWorkpaperInput,
  UpdateEngagementInput,
  UpdateFindingInput,
  UpdateWorkpaperInput,
} from '@controlmatrix/shared';
import { AuditService } from '../audit/audit.service';
import { AuthContext } from '../common/auth-context';
import { nextRefId } from '../common/ref-id';
import { OrgService } from '../org/org.module';
import { PrismaService } from '../prisma/prisma.module';
import { withScores } from '../risks/risks.service';
import { UsersService } from '../users/users.module';

const USER_REF = { select: { id: true, name: true } } as const;

function toDate(value: string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return new Date(`${value}T00:00:00.000Z`);
}

@Injectable()
export class EngagementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly users: UsersService,
    private readonly org: OrgService,
  ) {}

  list(tenantId: string) {
    return this.prisma.auditEngagement.findMany({
      where: { tenantId },
      orderBy: [{ auditYear: 'desc' }, { refId: 'desc' }],
      include: {
        process: { select: { id: true, code: true, name: true } },
        leadAuditor: USER_REF,
        _count: { select: { workpapers: true, findings: true } },
      },
    });
  }

  async get(tenantId: string, id: string) {
    const eng = await this.prisma.auditEngagement.findFirst({
      where: { id, tenantId },
      include: {
        process: { select: { id: true, code: true, name: true } },
        leadAuditor: USER_REF,
        workpapers: {
          orderBy: { refId: 'asc' },
          include: {
            control: { select: { id: true, refId: true, title: true } },
            preparer: USER_REF,
            reviewer: USER_REF,
          },
        },
        findings: {
          orderBy: { refId: 'asc' },
          include: { linkedIssue: { select: { id: true, refId: true, status: true } } },
        },
      },
    });
    if (!eng) throw new NotFoundException('Audit engagement not found');
    return eng;
  }

  async create(auth: AuthContext, input: CreateEngagementInput) {
    await this.users.assertTenantUser(auth.tenantId, input.leadAuditorId);
    await this.org.assertTenantProcess(auth.tenantId, input.processId);

    return this.prisma.$transaction(async (tx) => {
      const refId = await nextRefId(tx, auth.tenantId, 'engagement', 'AUD');
      const eng = await tx.auditEngagement.create({
        data: {
          tenantId: auth.tenantId,
          refId,
          title: input.title,
          auditYear: input.auditYear,
          scope: input.scope ?? null,
          riskRating: input.riskRating,
          processId: input.processId ?? null,
          leadAuditorId: input.leadAuditorId ?? auth.userId,
          budgetHours: input.budgetHours,
          startDate: toDate(input.startDate) ?? null,
          endDate: toDate(input.endDate) ?? null,
          createdById: auth.userId,
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'engagement.created',
        entityType: 'audit_engagement',
        entityId: eng.id,
        data: { refId, title: eng.title, auditYear: eng.auditYear },
      });
      return eng;
    });
  }

  async update(auth: AuthContext, id: string, input: UpdateEngagementInput) {
    const existing = await this.prisma.auditEngagement.findFirst({ where: { id, tenantId: auth.tenantId } });
    if (!existing) throw new NotFoundException('Audit engagement not found');
    if (input.leadAuditorId !== undefined) await this.users.assertTenantUser(auth.tenantId, input.leadAuditorId);

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.auditEngagement.update({
        where: { id: existing.id },
        data: {
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(input.scope !== undefined ? { scope: input.scope } : {}),
          ...(input.executiveSummary !== undefined ? { executiveSummary: input.executiveSummary } : {}),
          ...(input.leadAuditorId !== undefined ? { leadAuditorId: input.leadAuditorId } : {}),
          ...(input.budgetHours !== undefined ? { budgetHours: input.budgetHours } : {}),
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'engagement.updated',
        entityType: 'audit_engagement',
        entityId: id,
        data: { refId: existing.refId, status: updated.status },
      });
      return updated;
    });
  }

  async addWorkpaper(auth: AuthContext, engagementId: string, input: CreateWorkpaperInput) {
    const eng = await this.prisma.auditEngagement.findFirst({ where: { id: engagementId, tenantId: auth.tenantId } });
    if (!eng) throw new NotFoundException('Audit engagement not found');
    if (input.controlId) {
      const ok = await this.prisma.control.count({ where: { id: input.controlId, tenantId: auth.tenantId } });
      if (!ok) throw new BadRequestException('Control not found in your organisation');
    }

    return this.prisma.$transaction(async (tx) => {
      const refId = await nextRefId(tx, auth.tenantId, 'workpaper', 'WP');
      const wp = await tx.workpaper.create({
        data: {
          tenantId: auth.tenantId,
          refId,
          engagementId: eng.id,
          controlId: input.controlId ?? null,
          title: input.title,
          procedures: input.procedures ?? null,
          observations: input.observations ?? null,
          conclusion: input.conclusion ?? null,
          hoursSpent: input.hoursSpent,
          preparerId: auth.userId,
        },
      });

      const agg = await tx.workpaper.aggregate({
        where: { engagementId: eng.id },
        _sum: { hoursSpent: true },
      });
      await tx.auditEngagement.update({
        where: { id: eng.id },
        data: {
          actualHours: agg._sum.hoursSpent ?? 0,
          ...(eng.status === 'PLANNED' ? { status: 'FIELDWORK' } : {}),
        },
      });

      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'workpaper.created',
        entityType: 'workpaper',
        entityId: wp.id,
        data: { refId, engagementRef: eng.refId, title: wp.title },
      });
      return wp;
    });
  }

  async updateWorkpaper(auth: AuthContext, engagementId: string, wpId: string, input: UpdateWorkpaperInput) {
    const wp = await this.prisma.workpaper.findFirst({
      where: { id: wpId, engagementId, tenantId: auth.tenantId },
    });
    if (!wp) throw new NotFoundException('Workpaper not found');
    if (wp.status === 'APPROVED') {
      throw new ForbiddenException('Signed-off workpapers are locked and cannot be edited');
    }
    if (input.status === 'APPROVED' && wp.preparerId === auth.userId) {
      throw new ForbiddenException('Segregation of Duties: preparer cannot approve their own workpaper');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.workpaper.update({
        where: { id: wp.id },
        data: {
          ...(input.procedures !== undefined ? { procedures: input.procedures } : {}),
          ...(input.observations !== undefined ? { observations: input.observations } : {}),
          ...(input.conclusion !== undefined ? { conclusion: input.conclusion } : {}),
          ...(input.hoursSpent !== undefined ? { hoursSpent: input.hoursSpent } : {}),
          ...(input.status !== undefined
            ? {
                status: input.status,
                ...(input.status === 'APPROVED' ? { reviewerId: auth.userId, signedOffAt: new Date() } : {}),
              }
            : {}),
        },
      });

      if (input.hoursSpent !== undefined) {
        const agg = await tx.workpaper.aggregate({ where: { engagementId }, _sum: { hoursSpent: true } });
        await tx.auditEngagement.update({
          where: { id: engagementId },
          data: { actualHours: agg._sum.hoursSpent ?? 0 },
        });
      }

      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: input.status === 'APPROVED' ? 'workpaper.approved' : 'workpaper.updated',
        entityType: 'workpaper',
        entityId: wp.id,
        data: { refId: wp.refId, status: updated.status },
      });
      return updated;
    });
  }

  async addFinding(auth: AuthContext, engagementId: string, input: CreateFindingInput) {
    const eng = await this.prisma.auditEngagement.findFirst({ where: { id: engagementId, tenantId: auth.tenantId } });
    if (!eng) throw new NotFoundException('Audit engagement not found');

    return this.prisma.$transaction(async (tx) => {
      const refId = await nextRefId(tx, auth.tenantId, 'finding', 'F');
      const finding = await tx.auditFinding.create({
        data: {
          tenantId: auth.tenantId,
          refId,
          engagementId: eng.id,
          title: input.title,
          severity: input.severity,
          criteria: input.criteria ?? null,
          condition: input.condition ?? null,
          cause: input.cause ?? null,
          effect: input.effect ?? null,
          recommendation: input.recommendation ?? null,
          managementResponse: input.managementResponse ?? null,
          createdById: auth.userId,
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'finding.created',
        entityType: 'audit_finding',
        entityId: finding.id,
        data: { refId, engagementRef: eng.refId, severity: finding.severity, title: finding.title },
      });
      return finding;
    });
  }

  async updateFinding(auth: AuthContext, engagementId: string, findingId: string, input: UpdateFindingInput) {
    const existing = await this.prisma.auditFinding.findFirst({
      where: { id: findingId, engagementId, tenantId: auth.tenantId },
    });
    if (!existing) throw new NotFoundException('Audit finding not found');

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.auditFinding.update({
        where: { id: existing.id },
        data: {
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(input.severity !== undefined ? { severity: input.severity } : {}),
          ...(input.managementResponse !== undefined ? { managementResponse: input.managementResponse } : {}),
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'finding.updated',
        entityType: 'audit_finding',
        entityId: existing.id,
        data: { refId: existing.refId, status: updated.status },
      });
      return updated;
    });
  }

  async promoteFindingToIssue(auth: AuthContext, engagementId: string, findingId: string) {
    const finding = await this.prisma.auditFinding.findFirst({
      where: { id: findingId, engagementId, tenantId: auth.tenantId },
      include: { engagement: { select: { refId: true } } },
    });
    if (!finding) throw new NotFoundException('Audit finding not found');
    if (finding.linkedIssueId) throw new BadRequestException('Finding is already linked to a remediation issue');

    const issueSeverity =
      finding.severity === 'CRITICAL'
        ? 'MATERIAL_WEAKNESS'
        : finding.severity === 'HIGH'
          ? 'SIGNIFICANT_DEFICIENCY'
          : finding.severity === 'MEDIUM'
            ? 'CONTROL_DEFICIENCY'
            : 'OBSERVATION';

    return this.prisma.$transaction(async (tx) => {
      const issueRef = await nextRefId(tx, auth.tenantId, 'issue', 'I');
      const issue = await tx.issue.create({
        data: {
          tenantId: auth.tenantId,
          refId: issueRef,
          title: `[${finding.engagement.refId} ${finding.refId}] ${finding.title}`.slice(0, 200),
          description: [finding.condition, finding.recommendation].filter(Boolean).join('\n\n') || null,
          rootCause: finding.cause ?? null,
          source: 'INTERNAL_AUDIT',
          severity: issueSeverity,
          createdById: auth.userId,
        },
      });
      await tx.auditFinding.update({ where: { id: finding.id }, data: { linkedIssueId: issue.id } });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'finding.promoted_to_issue',
        entityType: 'audit_finding',
        entityId: finding.id,
        data: { findingRef: finding.refId, issueRef: issue.refId },
      });
      return issue;
    });
  }

  /** Generates an Audit Committee / Board Pack briefing in Markdown from live tenant metrics. */
  async generateBoardPack(tenantId: string): Promise<{ filename: string; markdown: string }> {
    const [tenant, risks, controls, tests, issues, rules, openExceptions, kris, campaigns, engagements, policies] =
      await Promise.all([
        this.prisma.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { name: true } }),
        this.prisma.risk.findMany({ where: { tenantId, archivedAt: null }, include: { _count: { select: { controls: true } } } }),
        this.prisma.control.findMany({ where: { tenantId } }),
        this.prisma.controlTest.findMany({ where: { tenantId } }),
        this.prisma.issue.findMany({ where: { tenantId }, orderBy: { createdAt: 'desc' } }),
        this.prisma.monitorRule.findMany({ where: { tenantId, isEnabled: true } }),
        this.prisma.monitorException.count({ where: { tenantId, status: { in: ['OPEN', 'INVESTIGATING'] } } }),
        this.prisma.kri.findMany({ where: { tenantId } }),
        this.prisma.attestationCampaign.findMany({ where: { tenantId }, include: { items: true } }),
        this.prisma.auditEngagement.findMany({
          where: { tenantId },
          include: { _count: { select: { findings: true, workpapers: true } } },
        }),
        this.prisma.policy.findMany({ where: { tenantId } }),
      ]);

    const scoredRisks = risks.map(withScores);
    const highRisks = scoredRisks.filter((r) => (r.residualRating ?? r.inherentRating) === 'CRITICAL' || (r.residualRating ?? r.inherentRating) === 'HIGH');
    const openIssues = issues.filter((i) => i.status !== 'CLOSED' && i.status !== 'RISK_ACCEPTED');
    const sdMw = openIssues.filter((i) => i.severity === 'SIGNIFICANT_DEFICIENCY' || i.severity === 'MATERIAL_WEAKNESS');
    const approvedTests = tests.filter((t) => t.status === 'APPROVED');
    const effectiveTests = approvedTests.filter((t) => t.conclusion === 'EFFECTIVE').length;
    const redKris = kris.filter((k) => k.status === 'RED');
    const dateStr = new Date().toISOString().slice(0, 10);

    const lines = [
      `# ${tenant.name} — Audit Committee & Board GRC Pack`,
      `Generated: ${dateStr}`,
      '',
      '## 1. Executive Summary',
      `| Area | Metric |`,
      `|---|---|`,
      `| Enterprise Risks | ${risks.length} total (${highRisks.length} High/Critical; ${risks.filter((r) => r._count.controls === 0).length} unmitigated) |`,
      `| Internal Controls | ${controls.filter((c) => c.status === 'ACTIVE').length} active (${controls.filter((c) => c.isKey).length} key) |`,
      `| Control Testing | ${approvedTests.length} signed off (${approvedTests.length ? Math.round((effectiveTests / approvedTests.length) * 100) : 0}% effective) |`,
      `| Continuous Monitoring | ${rules.length} active rules · ${openExceptions} open exceptions · ${redKris.length} Red KRIs |`,
      `| Deficiencies & Issues | ${openIssues.length} open (${sdMw.length} Significant Deficiency / Material Weakness) |`,
      `| Governance Policies | ${policies.filter((p) => p.status === 'PUBLISHED').length} published of ${policies.length} total |`,
      '',
      '## 2. Significant Deficiencies & Material Weaknesses',
      ...(sdMw.length === 0
        ? ['None currently open.']
        : sdMw.map((i) => `- **${i.refId}** [${i.severity}] — ${i.title} (Status: ${i.status})`)),
      '',
      '## 3. Red Key Risk Indicators (Appetite Breaches)',
      ...(redKris.length === 0
        ? ['All measured KRIs are within tolerance.']
        : redKris.map((k) => `- **${k.refId}** — ${k.name}: ${k.currentValue} ${k.metricUnit} (Threshold > ${k.amberMax})`)),
      '',
      '## 4. Internal Audit Plan Status',
      ...(engagements.length === 0
        ? ['No audit engagements scheduled.']
        : engagements.map(
            (e) =>
              `- **${e.refId}** (${e.auditYear}) — ${e.title} | Status: ${e.status} | Hours: ${e.actualHours}/${e.budgetHours} | Findings: ${e._count.findings}`,
          )),
      '',
      '## 5. Attestation & SOX 302 Sub-Certifications',
      ...(campaigns.length === 0
        ? ['No attestation campaigns recorded.']
        : campaigns.map((c) => {
            const done = c.items.filter((i) => i.decision !== 'PENDING').length;
            return `- **${c.refId}** (${c.periodLabel}) — ${c.title}: ${done}/${c.items.length} completed (${c.status})`;
          })),
      '',
    ];

    return { filename: `controlmatrix-board-pack-${dateStr}.md`, markdown: lines.join('\n') };
  }
}
