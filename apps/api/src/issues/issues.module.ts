import { Body, Controller, Delete, Get, HttpCode, Module, Param, Patch, Post, Query } from '@nestjs/common';
import {
  createActionPlanSchema,
  createIssueSchema,
  ISSUE_SEVERITIES,
  ISSUE_STATUSES,
  listQuerySchema,
  updateActionPlanSchema,
  updateIssueSchema,
  type CreateActionPlanInput,
  type CreateIssueInput,
  type UpdateActionPlanInput,
  type UpdateIssueInput,
} from '@controlmatrix/shared';
import { z } from 'zod';
import { AuditModule } from '../audit/audit.module';
import { AuthContext, CurrentAuth, RequirePermissions } from '../common/auth-context';
import { UuidParam } from '../common/uuid-param';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { UsersModule } from '../users/users.module';
import { IssuesService } from './issues.service';

const issueQuerySchema = listQuerySchema.extend({
  status: z.enum(ISSUE_STATUSES).optional(),
  severity: z.enum(ISSUE_SEVERITIES).optional(),
});

@Controller('issues')
export class IssuesController {
  constructor(private readonly issues: IssuesService) {}

  @Get()
  @RequirePermissions('issue:read')
  list(@CurrentAuth() auth: AuthContext, @Query(new ZodValidationPipe(issueQuerySchema)) q: z.infer<typeof issueQuerySchema>) {
    return this.issues.list(auth.tenantId, q);
  }

  @Get(':id')
  @RequirePermissions('issue:read')
  get(@CurrentAuth() auth: AuthContext, @Param('id', UuidParam) id: string) {
    return this.issues.get(auth.tenantId, id);
  }

  @Post()
  @RequirePermissions('issue:write')
  create(@CurrentAuth() auth: AuthContext, @Body(new ZodValidationPipe(createIssueSchema)) body: CreateIssueInput) {
    return this.issues.create(auth, body);
  }

  @Patch(':id')
  @RequirePermissions('issue:write')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body(new ZodValidationPipe(updateIssueSchema)) body: UpdateIssueInput,
  ) {
    return this.issues.update(auth, id, body);
  }

  @Post(':id/action-plans')
  @RequirePermissions('issue:write')
  addActionPlan(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body(new ZodValidationPipe(createActionPlanSchema)) body: CreateActionPlanInput,
  ) {
    return this.issues.addActionPlan(auth, id, body);
  }

  @Patch(':id/action-plans/:planId')
  @RequirePermissions('issue:write')
  updateActionPlan(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Param('planId', UuidParam) planId: string,
    @Body(new ZodValidationPipe(updateActionPlanSchema)) body: UpdateActionPlanInput,
  ) {
    return this.issues.updateActionPlan(auth, id, planId, body);
  }

  @Delete(':id/action-plans/:planId')
  @HttpCode(204)
  @RequirePermissions('issue:write')
  async removeActionPlan(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Param('planId', UuidParam) planId: string,
  ): Promise<void> {
    await this.issues.removeActionPlan(auth, id, planId);
  }
}

@Module({
  imports: [AuditModule, UsersModule],
  controllers: [IssuesController],
  providers: [IssuesService],
})
export class IssuesModule {}
