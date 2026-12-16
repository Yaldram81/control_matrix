import { Body, Controller, Get, Module, Param, Patch, Post, Res } from '@nestjs/common';
import {
  createEngagementSchema,
  createFindingSchema,
  createWorkpaperSchema,
  updateEngagementSchema,
  updateFindingSchema,
  updateWorkpaperSchema,
  type CreateEngagementInput,
  type CreateFindingInput,
  type CreateWorkpaperInput,
  type UpdateEngagementInput,
  type UpdateFindingInput,
  type UpdateWorkpaperInput,
} from '@controlmatrix/shared';
import type { Response } from 'express';
import { AuditModule } from '../audit/audit.module';
import { AuthContext, CurrentAuth, RequirePermissions } from '../common/auth-context';
import { UuidParam } from '../common/uuid-param';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { OrgModule } from '../org/org.module';
import { UsersModule } from '../users/users.module';
import { EngagementsService } from './engagements.service';

@Controller('engagements')
export class EngagementsController {
  constructor(private readonly engagements: EngagementsService) {}

  @Get()
  @RequirePermissions('engagement:read')
  list(@CurrentAuth() auth: AuthContext) {
    return this.engagements.list(auth.tenantId);
  }

  @Get('board-pack')
  @RequirePermissions('engagement:read')
  async boardPack(@CurrentAuth() auth: AuthContext, @Res() res: Response): Promise<void> {
    const pack = await this.engagements.generateBoardPack(auth.tenantId);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${pack.filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(pack.markdown);
  }

  @Get(':id')
  @RequirePermissions('engagement:read')
  get(@CurrentAuth() auth: AuthContext, @Param('id', UuidParam) id: string) {
    return this.engagements.get(auth.tenantId, id);
  }

  @Post()
  @RequirePermissions('engagement:write')
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(createEngagementSchema)) body: CreateEngagementInput,
  ) {
    return this.engagements.create(auth, body);
  }

  @Patch(':id')
  @RequirePermissions('engagement:write')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body(new ZodValidationPipe(updateEngagementSchema)) body: UpdateEngagementInput,
  ) {
    return this.engagements.update(auth, id, body);
  }

  @Post(':id/workpapers')
  @RequirePermissions('engagement:write')
  addWorkpaper(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body(new ZodValidationPipe(createWorkpaperSchema)) body: CreateWorkpaperInput,
  ) {
    return this.engagements.addWorkpaper(auth, id, body);
  }

  @Patch(':id/workpapers/:wpId')
  @RequirePermissions('engagement:write')
  updateWorkpaper(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Param('wpId', UuidParam) wpId: string,
    @Body(new ZodValidationPipe(updateWorkpaperSchema)) body: UpdateWorkpaperInput,
  ) {
    return this.engagements.updateWorkpaper(auth, id, wpId, body);
  }

  @Post(':id/findings')
  @RequirePermissions('engagement:write')
  addFinding(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body(new ZodValidationPipe(createFindingSchema)) body: CreateFindingInput,
  ) {
    return this.engagements.addFinding(auth, id, body);
  }

  @Patch(':id/findings/:findingId')
  @RequirePermissions('engagement:write')
  updateFinding(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Param('findingId', UuidParam) findingId: string,
    @Body(new ZodValidationPipe(updateFindingSchema)) body: UpdateFindingInput,
  ) {
    return this.engagements.updateFinding(auth, id, findingId, body);
  }

  @Post(':id/findings/:findingId/promote-issue')
  @RequirePermissions('engagement:write', 'issue:write')
  promoteFinding(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Param('findingId', UuidParam) findingId: string,
  ) {
    return this.engagements.promoteFindingToIssue(auth, id, findingId);
  }
}

@Module({
  imports: [AuditModule, UsersModule, OrgModule],
  controllers: [EngagementsController],
  providers: [EngagementsService],
})
export class EngagementsModule {}
