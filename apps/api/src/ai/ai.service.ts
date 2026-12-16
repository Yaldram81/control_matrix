import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AiDraftControlInput, AiQueryInput, AiSuggestMappingsInput } from '@controlmatrix/shared';
import { AuditService } from '../audit/audit.service';
import { AuthContext } from '../common/auth-context';
import { PrismaService } from '../prisma/prisma.module';
import { withScores } from '../risks/risks.service';
import { buildControlDraft, rankFrameworkMappings } from './ai-matcher';

export interface AiCitation {
  refId: string;
  entityType: string;
  label: string;
}

/**
 * Tenant-isolated Responsible-AI GRC Assistant (ISO 42001 governed).
 * Every interaction is strictly scoped to `auth.tenantId`, cites source records,
 * labels outputs `aiGenerated: true`, and records an audit log entry.
 *
 * TODO(security): optionally connect a private-VPC LLM endpoint (Azure OpenAI / Vertex AI /
 * Bedrock with zero data retention) while preserving tenant-scoped RAG citations and audit logging.
 */
@Injectable()
export class AiService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async query(auth: AuthContext, input: AiQueryInput) {
    const q = input.prompt.toLowerCase();
    const tenantId = auth.tenantId;
    const citations: AiCitation[] = [];
    const bullets: string[] = [];

    const wantsRisk = /risk|unmitigat|critical|high|heat|fraud/.test(q);
    const wantsCcm = /ccm|exception|monitor|sod|fail|health|kri|red|breach/.test(q);
    const wantsIssue = /issue|deficien|overdue|remediat|material|weakness/.test(q);
    const wantsFramework = /framework|gap|coverage|iso|soc|coso|nist|sox/.test(q);
    const wantsAudit = /audit|engagement|finding|policy|waiver|attest/.test(q);
    const general = !(wantsRisk || wantsCcm || wantsIssue || wantsFramework || wantsAudit);

    if (wantsRisk || general) {
      const risks = await this.prisma.risk.findMany({
        where: { tenantId, archivedAt: null },
        include: { _count: { select: { controls: true } } },
        orderBy: { refId: 'asc' },
      });
      const scored = risks.map(withScores);
      const unmitigated = scored.filter((r) => r._count.controls === 0);
      const criticalHigh = scored.filter((r) => {
        const rating = r.residualRating ?? r.inherentRating;
        return rating === 'CRITICAL' || rating === 'HIGH';
      });
      bullets.push(
        `Risks: ${risks.length} active (${criticalHigh.length} High/Critical residual/inherent; ${unmitigated.length} unmitigated).`,
      );
      for (const r of (unmitigated.length > 0 ? unmitigated : criticalHigh).slice(0, 5)) {
        citations.push({
          refId: r.refId,
          entityType: 'risk',
          label: `${r.title} (${r.residualRating ?? r.inherentRating})`,
        });
      }
    }

    if (wantsCcm || general) {
      const [exceptions, redKris, rules] = await Promise.all([
        this.prisma.monitorException.findMany({
          where: { tenantId, status: { in: ['OPEN', 'INVESTIGATING'] } },
          orderBy: { createdAt: 'desc' },
          take: 5,
        }),
        this.prisma.kri.findMany({ where: { tenantId, status: 'RED' }, take: 5 }),
        this.prisma.monitorRule.findMany({ where: { tenantId, isEnabled: true }, select: { refId: true, lastHealth: true } }),
      ]);
      bullets.push(
        `Continuous Monitoring: ${rules.length} active rule(s), ${exceptions.length} open exception(s) sampled, ${redKris.length} Red KRI(s).`,
      );
      for (const ex of exceptions) {
        citations.push({ refId: ex.refId, entityType: 'monitor_exception', label: ex.summary });
      }
      for (const k of redKris) {
        citations.push({
          refId: k.refId,
          entityType: 'kri',
          label: `${k.name}: ${k.currentValue} ${k.metricUnit} (RED > ${k.amberMax})`,
        });
      }
    }

    if (wantsIssue || general) {
      const issues = await this.prisma.issue.findMany({
        where: { tenantId, status: { notIn: ['CLOSED', 'RISK_ACCEPTED'] } },
        orderBy: { createdAt: 'desc' },
        take: 6,
      });
      const today = new Date();
      today.setUTCHours(0, 0, 0, 0);
      const overdue = issues.filter((i) => i.dueDate && i.dueDate.getTime() < today.getTime());
      bullets.push(`Issues & Deficiencies: ${issues.length} open (${overdue.length} overdue).`);
      for (const i of issues.slice(0, 5)) {
        citations.push({ refId: i.refId, entityType: 'issue', label: `${i.title} [${i.severity}]` });
      }
    }

    if (wantsFramework || general) {
      const frameworks = await this.prisma.framework.findMany({
        include: {
          requirements: {
            include: { controls: { where: { tenantId, control: { status: 'ACTIVE' } }, select: { controlId: true } } },
          },
        },
        orderBy: { code: 'asc' },
      });
      const summary = frameworks.map((f) => {
        const covered = f.requirements.filter((r) => r.controls.length > 0).length;
        const pct = f.requirements.length ? Math.round((covered / f.requirements.length) * 100) : 0;
        return `${f.code}: ${pct}% (${covered}/${f.requirements.length})`;
      });
      bullets.push(`Framework Coverage: ${summary.join(' · ')}.`);
      for (const f of frameworks) {
        const gap = f.requirements.find((r) => r.controls.length === 0);
        if (gap) {
          citations.push({
            refId: `${f.code}:${gap.code}`,
            entityType: 'requirement',
            label: `Uncovered gap — ${gap.title}`,
          });
        }
      }
    }

    if (wantsAudit) {
      const [engs, policies, waivers] = await Promise.all([
        this.prisma.auditEngagement.findMany({ where: { tenantId }, take: 5 }),
        this.prisma.policy.findMany({ where: { tenantId }, take: 5 }),
        this.prisma.policyException.findMany({ where: { tenantId, status: 'PENDING' }, take: 5 }),
      ]);
      bullets.push(
        `Audit & Policy: ${engs.length} engagement(s), ${policies.length} policy/policies, ${waivers.length} pending waiver(s).`,
      );
      for (const e of engs) citations.push({ refId: e.refId, entityType: 'audit_engagement', label: `${e.title} (${e.status})` });
      for (const w of waivers) citations.push({ refId: w.refId, entityType: 'policy_exception', label: `${w.title} (PENDING)` });
    }

    const answer = bullets.join('\n');
    const payload = { aiGenerated: true as const, answer, citations: citations.slice(0, 12) };

    await this.logInteraction(auth, 'nl_query', input.prompt, payload, payload.citations);
    return payload;
  }

  async draftControl(auth: AuthContext, input: AiDraftControlInput) {
    let subject = input.narrative ?? '';
    let category: string | undefined;
    const citations: AiCitation[] = [];

    if (input.riskId) {
      const risk = await this.prisma.risk.findFirst({
        where: { id: input.riskId, tenantId: auth.tenantId, archivedAt: null },
      });
      if (!risk) throw new NotFoundException('Risk not found');
      subject = `${risk.title}${risk.description ? ` — ${risk.description}` : ''}`;
      category = risk.category;
      citations.push({ refId: risk.refId, entityType: 'risk', label: risk.title });
    }

    const draft = buildControlDraft(subject, category);
    const reqs = await this.prisma.requirement.findMany({ include: { framework: true } });
    const suggestedMappings = rankFrameworkMappings(
      `${draft.title} ${draft.objective} ${draft.description}`,
      reqs.map((r) => ({
        id: r.id,
        code: r.code,
        title: r.title,
        frameworkCode: r.framework.code,
        frameworkName: r.framework.name,
      })),
      4,
    );

    const result = { ...draft, suggestedMappings, citations };
    await this.logInteraction(auth, 'draft_control', subject.slice(0, 500), result, citations);
    return result;
  }

  async suggestMappings(auth: AuthContext, input: AiSuggestMappingsInput) {
    const control = await this.prisma.control.findFirst({
      where: { id: input.controlId, tenantId: auth.tenantId },
      include: { requirements: { select: { requirementId: true } } },
    });
    if (!control) throw new NotFoundException('Control not found');

    const alreadyMapped = new Set(control.requirements.map((r) => r.requirementId));
    const allReqs = await this.prisma.requirement.findMany({ include: { framework: true } });
    const candidates = allReqs
      .filter((r) => !alreadyMapped.has(r.id))
      .map((r) => ({
        id: r.id,
        code: r.code,
        title: r.title,
        frameworkCode: r.framework.code,
        frameworkName: r.framework.name,
      }));

    const suggestions = rankFrameworkMappings(
      `${control.title} ${control.objective ?? ''} ${control.description ?? ''}`,
      candidates,
      6,
    );
    const citations: AiCitation[] = [{ refId: control.refId, entityType: 'control', label: control.title }];
    const result = { aiGenerated: true as const, controlRef: control.refId, suggestions, citations };

    await this.logInteraction(auth, 'suggest_mappings', control.refId, result, citations);
    return result;
  }

  listHistory(tenantId: string) {
    return this.prisma.aiInteractionLog.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: { id: true, feature: true, prompt: true, citations: true, createdAt: true },
    });
  }

  private async logInteraction(
    auth: AuthContext,
    feature: string,
    prompt: string,
    response: unknown,
    citations: AiCitation[],
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const log = await tx.aiInteractionLog.create({
        data: {
          tenantId: auth.tenantId,
          actorId: auth.userId,
          feature,
          prompt: prompt.slice(0, 1000),
          response: JSON.parse(JSON.stringify(response)) as Prisma.InputJsonValue,
          citations: JSON.parse(JSON.stringify(citations)) as Prisma.InputJsonValue,
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: `ai.${feature}`,
        entityType: 'ai_interaction',
        entityId: log.id,
        data: { feature, citationCount: citations.length },
      });
    });
  }
}
