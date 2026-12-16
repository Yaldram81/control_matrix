import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import {
  createBusinessProcessSchema,
  createOrgEntitySchema,
  type CreateBusinessProcessInput,
  type CreateOrgEntityInput,
} from '@controlmatrix/shared';
import { AuditModule } from '../audit/audit.module';
import { AuditService } from '../audit/audit.service';
import { AuthContext, CurrentAuth, RequirePermissions } from '../common/auth-context';
import { UuidParam } from '../common/uuid-param';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PrismaService } from '../prisma/prisma.module';
import { UsersModule, UsersService } from '../users/users.module';

@Injectable()
export class OrgService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly users: UsersService,
  ) {}

  listEntities(tenantId: string) {
    return this.prisma.orgEntity.findMany({
      where: { tenantId },
      orderBy: { code: 'asc' },
      include: {
        processes: {
          orderBy: { code: 'asc' },
          include: {
            owner: { select: { id: true, name: true } },
            _count: { select: { risks: true, controls: true } },
          },
        },
      },
    });
  }

  listProcesses(tenantId: string) {
    return this.prisma.businessProcess.findMany({
      where: { tenantId },
      orderBy: [{ entity: { code: 'asc' } }, { code: 'asc' }],
      include: {
        entity: { select: { id: true, code: true, name: true } },
        owner: { select: { id: true, name: true } },
        _count: { select: { risks: true, controls: true } },
      },
    });
  }

  async createEntity(auth: AuthContext, input: CreateOrgEntityInput) {
    const code = input.code.toUpperCase();
    return this.prisma.$transaction(async (tx) => {
      const entity = await tx.orgEntity.create({
        data: {
          tenantId: auth.tenantId,
          code,
          name: input.name,
          region: input.region ?? null,
          description: input.description ?? null,
        },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'org.entity_created',
        entityType: 'org_entity',
        entityId: entity.id,
        data: { code, name: entity.name },
      });
      return entity;
    });
  }

  async deleteEntity(auth: AuthContext, id: string): Promise<void> {
    const existing = await this.prisma.orgEntity.findFirst({ where: { id, tenantId: auth.tenantId } });
    if (!existing) throw new NotFoundException('Entity not found');
    await this.prisma.$transaction(async (tx) => {
      await tx.orgEntity.delete({ where: { id: existing.id } });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'org.entity_deleted',
        entityType: 'org_entity',
        entityId: id,
        data: { code: existing.code, name: existing.name },
      });
    });
  }

  async createProcess(auth: AuthContext, input: CreateBusinessProcessInput) {
    const entity = await this.prisma.orgEntity.findFirst({ where: { id: input.entityId, tenantId: auth.tenantId } });
    if (!entity) throw new BadRequestException('Entity not found in your organisation');
    await this.users.assertTenantUser(auth.tenantId, input.ownerId);

    const code = input.code.toUpperCase();
    return this.prisma.$transaction(async (tx) => {
      const process = await tx.businessProcess.create({
        data: {
          tenantId: auth.tenantId,
          entityId: entity.id,
          code,
          name: input.name,
          description: input.description ?? null,
          ownerId: input.ownerId ?? null,
          inScopeSox: input.inScopeSox,
        },
        include: { entity: { select: { id: true, code: true, name: true } } },
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'org.process_created',
        entityType: 'business_process',
        entityId: process.id,
        data: { code, name: process.name, entityCode: entity.code, inScopeSox: process.inScopeSox },
      });
      return process;
    });
  }

  async deleteProcess(auth: AuthContext, id: string): Promise<void> {
    const existing = await this.prisma.businessProcess.findFirst({ where: { id, tenantId: auth.tenantId } });
    if (!existing) throw new NotFoundException('Business process not found');
    await this.prisma.$transaction(async (tx) => {
      await tx.businessProcess.delete({ where: { id: existing.id } });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'org.process_deleted',
        entityType: 'business_process',
        entityId: id,
        data: { code: existing.code, name: existing.name },
      });
    });
  }

  async assertTenantProcess(tenantId: string, processId: string | null | undefined): Promise<void> {
    if (!processId) return;
    const found = await this.prisma.businessProcess.count({ where: { id: processId, tenantId } });
    if (!found) throw new BadRequestException('Process not found in your organisation');
  }
}

@Controller('org')
export class OrgController {
  constructor(private readonly org: OrgService) {}

  @Get('entities')
  @RequirePermissions('org:read')
  listEntities(@CurrentAuth() auth: AuthContext) {
    return this.org.listEntities(auth.tenantId);
  }

  @Post('entities')
  @RequirePermissions('org:write')
  createEntity(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(createOrgEntitySchema)) body: CreateOrgEntityInput,
  ) {
    return this.org.createEntity(auth, body);
  }

  @Delete('entities/:id')
  @HttpCode(204)
  @RequirePermissions('org:write')
  async deleteEntity(@CurrentAuth() auth: AuthContext, @Param('id', UuidParam) id: string): Promise<void> {
    await this.org.deleteEntity(auth, id);
  }

  @Get('processes')
  @RequirePermissions('org:read')
  listProcesses(@CurrentAuth() auth: AuthContext) {
    return this.org.listProcesses(auth.tenantId);
  }

  @Post('processes')
  @RequirePermissions('org:write')
  createProcess(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(createBusinessProcessSchema)) body: CreateBusinessProcessInput,
  ) {
    return this.org.createProcess(auth, body);
  }

  @Delete('processes/:id')
  @HttpCode(204)
  @RequirePermissions('org:write')
  async deleteProcess(@CurrentAuth() auth: AuthContext, @Param('id', UuidParam) id: string): Promise<void> {
    await this.org.deleteProcess(auth, id);
  }
}

@Module({
  imports: [AuditModule, UsersModule],
  controllers: [OrgController],
  providers: [OrgService],
  exports: [OrgService],
})
export class OrgModule {}
