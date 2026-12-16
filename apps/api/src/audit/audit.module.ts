import { Controller, Get, Module, Query } from '@nestjs/common';
import { listQuerySchema } from '@controlmatrix/shared';
import { z } from 'zod';
import { AuthContext, CurrentAuth, RequirePermissions } from '../common/auth-context';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { AuditService } from './audit.service';

const auditQuerySchema = listQuerySchema.extend({
  entityType: z.string().trim().max(64).optional(),
  entityId: z.string().trim().max(64).optional(),
});

@Controller('audit-events')
@RequirePermissions('audit:read')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  list(@CurrentAuth() auth: AuthContext, @Query(new ZodValidationPipe(auditQuerySchema)) q: z.infer<typeof auditQuerySchema>) {
    return this.audit.list(auth.tenantId, q);
  }

  @Get('verify')
  verify(@CurrentAuth() auth: AuthContext) {
    return this.audit.verify(auth.tenantId);
  }
}

@Module({
  controllers: [AuditController],
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
