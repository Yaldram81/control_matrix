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
  Patch,
  Post,
} from '@nestjs/common';
import {
  createCampaignSchema,
  submitAttestationSchema,
  updateCampaignStatusSchema,
  type CreateCampaignInput,
  type SubmitAttestationInput,
  type UpdateCampaignStatusInput,
} from '@controlmatrix/shared';
import { canonicalJson } from '../audit/audit-hash';
import { AuditModule } from '../audit/audit.module';
import { AuditService } from '../audit/audit.service';
import { AuthContext, CurrentAuth, RequirePermissions } from '../common/auth-context';
import { sha256Hex } from '../common/crypto';
import { nextRefId } from '../common/ref-id';
import { UuidParam } from '../common/uuid-param';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PrismaService } from '../prisma/prisma.module';

function toDate(value: string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return new Date(`${value}T00:00:00.000Z`);
}

@Injectable()
export class AttestationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(auth: AuthContext) {
    const campaigns = await this.prisma.attestationCampaign.findMany({
      where: { tenantId: auth.tenantId },
      orderBy: { createdAt: 'desc' },
      include: {
        items: {
          include: { recipient: { select: { id: true, name: true, role: true } } },
          orderBy: { recipient: { name: 'asc' } },
        },
      },
    });

    return campaigns.map((c) => {
      const total = c.items.length;
      const completed = c.items.filter((i) => i.decision !== 'PENDING').length;
      const exceptions = c.items.filter(
        (i) => i.decision === 'ATTESTED_WITH_EXCEPTIONS' || i.decision === 'DECLINED',
      ).length;
      const myItem = c.items.find((i) => i.recipientId === auth.userId) ?? null;
      return {
        ...c,
        stats: {
          total,
          completed,
          pending: total - completed,
          exceptions,
          completionPct: total === 0 ? 0 : Math.round((completed / total) * 100),
        },
        myItem,
      };
    });
  }

  async create(auth: AuthContext, input: CreateCampaignInput) {
    const uniqueRecipients = [...new Set(input.recipientIds)];
    const validUsers = await this.prisma.user.findMany({
      where: { tenantId: auth.tenantId, id: { in: uniqueRecipients }, isActive: true },
      select: { id: true },
    });
    if (validUsers.length !== uniqueRecipients.length) {
      throw new BadRequestException('All recipients must be active users in your organisation');
    }

    return this.prisma.$transaction(async (tx) => {
      const refId = await nextRefId(tx, auth.tenantId, 'campaign', 'ATT');
      const campaign = await tx.attestationCampaign.create({
        data: {
          tenantId: auth.tenantId,
          refId,
          title: input.title,
          type: input.type,
          periodLabel: input.periodLabel,
          statement: input.statement,
          dueDate: toDate(input.dueDate) ?? null,
          status: input.status,
          createdById: auth.userId,
          items: {
            create: uniqueRecipients.map((recipientId) => ({
              tenantId: auth.tenantId,
              recipientId,
            })),
          },
        },
        include: { items: true },
      });

      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'attestation.campaign_created',
        entityType: 'attestation_campaign',
        entityId: campaign.id,
        data: { refId, type: campaign.type, periodLabel: campaign.periodLabel, recipients: uniqueRecipients.length },
      });
      return campaign;
    });
  }

  async updateStatus(auth: AuthContext, id: string, input: UpdateCampaignStatusInput) {
    const existing = await this.prisma.attestationCampaign.findFirst({ where: { id, tenantId: auth.tenantId } });
    if (!existing) throw new NotFoundException('Attestation campaign not found');

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.attestationCampaign.update({
        where: { id: existing.id },
        data: { status: input.status },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'attestation.campaign_status_changed',
        entityType: 'attestation_campaign',
        entityId: id,
        data: { refId: existing.refId, before: existing.status, after: updated.status },
      });
      return updated;
    });
  }

  /**
   * Cryptographically signs the authenticated user's own attestation response.
   * TODO(security): require step-up MFA authentication before accepting SOX 302 sign-offs.
   */
  async respond(auth: AuthContext, campaignId: string, input: SubmitAttestationInput) {
    const campaign = await this.prisma.attestationCampaign.findFirst({
      where: { id: campaignId, tenantId: auth.tenantId },
    });
    if (!campaign) throw new NotFoundException('Attestation campaign not found');
    if (campaign.status !== 'ACTIVE') {
      throw new BadRequestException('Responses can only be submitted to ACTIVE campaigns');
    }

    const item = await this.prisma.attestationItem.findUnique({
      where: { campaignId_recipientId: { campaignId: campaign.id, recipientId: auth.userId } },
    });
    if (!item || item.tenantId !== auth.tenantId) {
      throw new ForbiddenException('You are not a designated recipient of this attestation campaign');
    }
    if (item.decision !== 'PENDING') {
      throw new BadRequestException('You have already signed this attestation');
    }

    const signedAt = new Date();
    const signatureHash = sha256Hex(
      canonicalJson({
        tenantId: auth.tenantId,
        campaignId: campaign.id,
        campaignRef: campaign.refId,
        statement: campaign.statement,
        recipientId: auth.userId,
        decision: input.decision,
        responseNotes: input.responseNotes ?? null,
        signedAt: signedAt.toISOString(),
      }),
    );

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.attestationItem.update({
        where: { id: item.id },
        data: {
          decision: input.decision,
          responseNotes: input.responseNotes ?? null,
          signatureHash,
          signedAt,
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'attestation.signed',
        entityType: 'attestation_campaign',
        entityId: campaign.id,
        data: { refId: campaign.refId, decision: input.decision, signatureHash },
      });
      return updated;
    });
  }
}

@Controller('attestations')
export class AttestationsController {
  constructor(private readonly attestations: AttestationsService) {}

  @Get()
  @RequirePermissions('attestation:read')
  list(@CurrentAuth() auth: AuthContext) {
    return this.attestations.list(auth);
  }

  @Post()
  @RequirePermissions('attestation:manage')
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(createCampaignSchema)) body: CreateCampaignInput,
  ) {
    return this.attestations.create(auth, body);
  }

  @Patch(':id/status')
  @RequirePermissions('attestation:manage')
  updateStatus(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body(new ZodValidationPipe(updateCampaignStatusSchema)) body: UpdateCampaignStatusInput,
  ) {
    return this.attestations.updateStatus(auth, id, body);
  }

  @Post(':id/respond')
  @RequirePermissions('attestation:read')
  respond(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body(new ZodValidationPipe(submitAttestationSchema)) body: SubmitAttestationInput,
  ) {
    return this.attestations.respond(auth, id, body);
  }
}

@Module({
  imports: [AuditModule],
  controllers: [AttestationsController],
  providers: [AttestationsService],
})
export class AttestationsModule {}
