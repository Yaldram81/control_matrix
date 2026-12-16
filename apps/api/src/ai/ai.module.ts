import { Body, Controller, Get, Module, Post } from '@nestjs/common';
import {
  aiDraftControlSchema,
  aiQuerySchema,
  aiSuggestMappingsSchema,
  type AiDraftControlInput,
  type AiQueryInput,
  type AiSuggestMappingsInput,
} from '@controlmatrix/shared';
import { AuditModule } from '../audit/audit.module';
import { AuthContext, CurrentAuth, RequirePermissions } from '../common/auth-context';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { AiService } from './ai.service';

@Controller('ai')
@RequirePermissions('ai:use')
export class AiController {
  constructor(private readonly ai: AiService) {}

  @Post('query')
  query(@CurrentAuth() auth: AuthContext, @Body(new ZodValidationPipe(aiQuerySchema)) body: AiQueryInput) {
    return this.ai.query(auth, body);
  }

  @Post('draft-control')
  draftControl(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(aiDraftControlSchema)) body: AiDraftControlInput,
  ) {
    return this.ai.draftControl(auth, body);
  }

  @Post('suggest-mappings')
  suggestMappings(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(aiSuggestMappingsSchema)) body: AiSuggestMappingsInput,
  ) {
    return this.ai.suggestMappings(auth, body);
  }

  @Get('history')
  history(@CurrentAuth() auth: AuthContext) {
    return this.ai.listHistory(auth.tenantId);
  }
}

@Module({
  imports: [AuditModule],
  controllers: [AiController],
  providers: [AiService],
})
export class AiModule {}
