import { Body, Controller, Delete, Get, HttpCode, Module, Param, Patch, Post, Query } from '@nestjs/common';
import {
  CONTROL_NATURES,
  CONTROL_STATUSES,
  createControlSchema,
  linkRequirementSchema,
  linkRiskSchema,
  listQuerySchema,
  updateControlSchema,
  uuid,
  type CreateControlInput,
  type UpdateControlInput,
} from '@controlmatrix/shared';
import { z } from 'zod';
import { AuditModule } from '../audit/audit.module';
import { AuthContext, CurrentAuth, RequirePermissions } from '../common/auth-context';
import { UuidParam } from '../common/uuid-param';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { OrgModule } from '../org/org.module';
import { UsersModule } from '../users/users.module';
import { ControlsService } from './controls.service';

const controlQuerySchema = listQuerySchema.extend({
  status: z.enum(CONTROL_STATUSES).optional(),
  nature: z.enum(CONTROL_NATURES).optional(),
  processId: uuid.optional(),
});

@Controller('controls')
export class ControlsController {
  constructor(private readonly controls: ControlsService) {}

  @Get()
  @RequirePermissions('control:read')
  list(@CurrentAuth() auth: AuthContext, @Query(new ZodValidationPipe(controlQuerySchema)) q: z.infer<typeof controlQuerySchema>) {
    return this.controls.list(auth.tenantId, q);
  }

  @Get(':id')
  @RequirePermissions('control:read')
  get(@CurrentAuth() auth: AuthContext, @Param('id', UuidParam) id: string) {
    return this.controls.get(auth.tenantId, id);
  }

  @Post()
  @RequirePermissions('control:write')
  create(@CurrentAuth() auth: AuthContext, @Body(new ZodValidationPipe(createControlSchema)) body: CreateControlInput) {
    return this.controls.create(auth, body);
  }

  @Patch(':id')
  @RequirePermissions('control:write')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body(new ZodValidationPipe(updateControlSchema)) body: UpdateControlInput,
  ) {
    return this.controls.update(auth, id, body);
  }

  @Post(':id/risks')
  @HttpCode(204)
  @RequirePermissions('control:write')
  async linkRisk(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body(new ZodValidationPipe(linkRiskSchema)) body: { riskId: string },
  ): Promise<void> {
    await this.controls.linkRisk(auth, id, body.riskId);
  }

  @Delete(':id/risks/:riskId')
  @HttpCode(204)
  @RequirePermissions('control:write')
  async unlinkRisk(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Param('riskId', UuidParam) riskId: string,
  ): Promise<void> {
    await this.controls.unlinkRisk(auth, id, riskId);
  }

  @Post(':id/requirements')
  @HttpCode(204)
  @RequirePermissions('control:write')
  async linkRequirement(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body(new ZodValidationPipe(linkRequirementSchema)) body: { requirementId: string },
  ): Promise<void> {
    await this.controls.linkRequirement(auth, id, body.requirementId);
  }

  @Delete(':id/requirements/:requirementId')
  @HttpCode(204)
  @RequirePermissions('control:write')
  async unlinkRequirement(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Param('requirementId', UuidParam) requirementId: string,
  ): Promise<void> {
    await this.controls.unlinkRequirement(auth, id, requirementId);
  }
}

@Module({
  imports: [AuditModule, UsersModule, OrgModule],
  controllers: [ControlsController],
  providers: [ControlsService],
})
export class ControlsModule {}
