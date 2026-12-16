import { Body, Controller, Get, Module, Param, Patch, Post, Query } from '@nestjs/common';
import {
  createConnectorSchema,
  createKriSchema,
  createMonitorRuleSchema,
  EXCEPTION_SEVERITIES,
  EXCEPTION_STATUSES,
  ingestSnapshotSchema,
  listQuerySchema,
  measureKriSchema,
  triageExceptionSchema,
  type CreateConnectorInput,
  type CreateKriInput,
  type CreateMonitorRuleInput,
  type IngestSnapshotInput,
  type MeasureKriInput,
  type TriageExceptionInput,
} from '@controlmatrix/shared';
import { z } from 'zod';
import { AuditModule } from '../audit/audit.module';
import { AuthContext, CurrentAuth, RequirePermissions } from '../common/auth-context';
import { UuidParam } from '../common/uuid-param';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { UsersModule } from '../users/users.module';
import { CcmService } from './ccm.service';

const exceptionQuerySchema = listQuerySchema.extend({
  status: z.enum(EXCEPTION_STATUSES).optional(),
  severity: z.enum(EXCEPTION_SEVERITIES).optional(),
});

@Controller('ccm')
export class CcmController {
  constructor(private readonly ccm: CcmService) {}

  @Get('analytics')
  @RequirePermissions('ccm:read')
  analytics() {
    return this.ccm.analyticCatalogue();
  }

  @Get('connectors')
  @RequirePermissions('ccm:read')
  listConnectors(@CurrentAuth() auth: AuthContext) {
    return this.ccm.listConnectors(auth.tenantId);
  }

  @Post('connectors')
  @RequirePermissions('ccm:write')
  createConnector(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(createConnectorSchema)) body: CreateConnectorInput,
  ) {
    return this.ccm.createConnector(auth, body);
  }

  @Post('connectors/:id/ingest')
  @RequirePermissions('ccm:write')
  ingest(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body(new ZodValidationPipe(ingestSnapshotSchema)) body: IngestSnapshotInput,
  ) {
    return this.ccm.ingestSnapshot(auth, id, body);
  }

  @Post('connectors/:id/sync')
  @RequirePermissions('ccm:write')
  syncSample(@CurrentAuth() auth: AuthContext, @Param('id', UuidParam) id: string) {
    return this.ccm.syncSampleFeed(auth, id);
  }

  @Get('rules')
  @RequirePermissions('ccm:read')
  listRules(@CurrentAuth() auth: AuthContext) {
    return this.ccm.listRules(auth.tenantId);
  }

  @Post('rules')
  @RequirePermissions('ccm:write')
  createRule(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(createMonitorRuleSchema)) body: CreateMonitorRuleInput,
  ) {
    return this.ccm.createRule(auth, body);
  }

  @Post('rules/:id/run')
  @RequirePermissions('ccm:write')
  executeRule(@CurrentAuth() auth: AuthContext, @Param('id', UuidParam) id: string) {
    return this.ccm.executeRule(auth, id);
  }

  @Get('exceptions')
  @RequirePermissions('ccm:read')
  listExceptions(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(exceptionQuerySchema)) q: z.infer<typeof exceptionQuerySchema>,
  ) {
    return this.ccm.listExceptions(auth.tenantId, q);
  }

  @Patch('exceptions/:id')
  @RequirePermissions('ccm:write')
  triageException(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body(new ZodValidationPipe(triageExceptionSchema)) body: TriageExceptionInput,
  ) {
    return this.ccm.triageException(auth, id, body);
  }

  @Post('exceptions/:id/escalate')
  @RequirePermissions('ccm:write', 'issue:write')
  escalateException(@CurrentAuth() auth: AuthContext, @Param('id', UuidParam) id: string) {
    return this.ccm.escalateException(auth, id);
  }

  @Get('kris')
  @RequirePermissions('risk:read')
  listKris(@CurrentAuth() auth: AuthContext) {
    return this.ccm.listKris(auth.tenantId);
  }

  @Post('kris')
  @RequirePermissions('risk:write')
  createKri(@CurrentAuth() auth: AuthContext, @Body(new ZodValidationPipe(createKriSchema)) body: CreateKriInput) {
    return this.ccm.createKri(auth, body);
  }

  @Post('kris/:id/measure')
  @RequirePermissions('risk:write')
  measureKri(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body(new ZodValidationPipe(measureKriSchema)) body: MeasureKriInput,
  ) {
    return this.ccm.measureKri(auth, id, body);
  }
}

@Module({
  imports: [AuditModule, UsersModule],
  controllers: [CcmController],
  providers: [CcmService],
})
export class CcmModule {}
