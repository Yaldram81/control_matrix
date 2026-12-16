import { Body, Controller, Delete, Get, HttpCode, Module, Param, Patch, Post, Query } from '@nestjs/common';
import {
  createRiskSchema,
  listQuerySchema,
  RISK_CATEGORIES,
  RISK_STATUSES,
  updateRiskSchema,
  uuid,
  type CreateRiskInput,
  type UpdateRiskInput,
} from '@controlmatrix/shared';
import { z } from 'zod';
import { AuditModule } from '../audit/audit.module';
import { AuthContext, CurrentAuth, RequirePermissions } from '../common/auth-context';
import { UuidParam } from '../common/uuid-param';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { OrgModule } from '../org/org.module';
import { UsersModule } from '../users/users.module';
import { RisksService } from './risks.service';

const riskQuerySchema = listQuerySchema.extend({
  category: z.enum(RISK_CATEGORIES).optional(),
  status: z.enum(RISK_STATUSES).optional(),
  processId: uuid.optional(),
});

@Controller('risks')
export class RisksController {
  constructor(private readonly risks: RisksService) {}

  @Get()
  @RequirePermissions('risk:read')
  list(@CurrentAuth() auth: AuthContext, @Query(new ZodValidationPipe(riskQuerySchema)) q: z.infer<typeof riskQuerySchema>) {
    return this.risks.list(auth.tenantId, q);
  }

  @Get(':id')
  @RequirePermissions('risk:read')
  get(@CurrentAuth() auth: AuthContext, @Param('id', UuidParam) id: string) {
    return this.risks.get(auth.tenantId, id);
  }

  @Post()
  @RequirePermissions('risk:write')
  create(@CurrentAuth() auth: AuthContext, @Body(new ZodValidationPipe(createRiskSchema)) body: CreateRiskInput) {
    return this.risks.create(auth, body);
  }

  @Patch(':id')
  @RequirePermissions('risk:write')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body(new ZodValidationPipe(updateRiskSchema)) body: UpdateRiskInput,
  ) {
    return this.risks.update(auth, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermissions('risk:write')
  async archive(@CurrentAuth() auth: AuthContext, @Param('id', UuidParam) id: string): Promise<void> {
    await this.risks.archive(auth, id);
  }
}

@Module({
  imports: [AuditModule, UsersModule, OrgModule],
  controllers: [RisksController],
  providers: [RisksService],
  exports: [RisksService],
})
export class RisksModule {}
