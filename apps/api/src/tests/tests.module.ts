import { Body, Controller, Get, Module, Param, Patch, Post, Query } from '@nestjs/common';
import {
  createControlTestSchema,
  listQuerySchema,
  reviewTestSchema,
  submitTestSchema,
  updateControlTestSchema,
  updateSampleSchema,
  type CreateControlTestInput,
  type ListQuery,
  type ReviewTestInput,
  type SubmitTestInput,
  type UpdateControlTestInput,
  type UpdateSampleInput,
} from '@controlmatrix/shared';
import { AuditModule } from '../audit/audit.module';
import { AuthContext, CurrentAuth, RequirePermissions } from '../common/auth-context';
import { UuidParam } from '../common/uuid-param';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { TestsService } from './tests.service';

@Controller('tests')
export class TestsController {
  constructor(private readonly tests: TestsService) {}

  @Get()
  @RequirePermissions('test:read')
  list(@CurrentAuth() auth: AuthContext, @Query(new ZodValidationPipe(listQuerySchema)) q: ListQuery) {
    return this.tests.list(auth.tenantId, q);
  }

  @Get(':id')
  @RequirePermissions('test:read')
  get(@CurrentAuth() auth: AuthContext, @Param('id', UuidParam) id: string) {
    return this.tests.get(auth.tenantId, id);
  }

  @Post()
  @RequirePermissions('test:write')
  create(@CurrentAuth() auth: AuthContext, @Body(new ZodValidationPipe(createControlTestSchema)) body: CreateControlTestInput) {
    return this.tests.create(auth, body);
  }

  @Patch(':id')
  @RequirePermissions('test:write')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body(new ZodValidationPipe(updateControlTestSchema)) body: UpdateControlTestInput,
  ) {
    return this.tests.update(auth, id, body);
  }

  @Patch(':id/samples/:sampleId')
  @RequirePermissions('test:write')
  updateSample(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Param('sampleId', UuidParam) sampleId: string,
    @Body(new ZodValidationPipe(updateSampleSchema)) body: UpdateSampleInput,
  ) {
    return this.tests.updateSample(auth, id, sampleId, body);
  }

  @Post(':id/submit')
  @RequirePermissions('test:write')
  submit(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body(new ZodValidationPipe(submitTestSchema)) body: SubmitTestInput,
  ) {
    return this.tests.submit(auth, id, body);
  }

  @Post(':id/review')
  @RequirePermissions('test:review')
  review(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body(new ZodValidationPipe(reviewTestSchema)) body: ReviewTestInput,
  ) {
    return this.tests.review(auth, id, body);
  }
}

@Module({
  imports: [AuditModule],
  controllers: [TestsController],
  providers: [TestsService],
})
export class TestsModule {}
