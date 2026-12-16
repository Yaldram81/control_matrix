import {
  Body,
  Controller,
  Get,
  Module,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  createPbcSchema,
  evidenceUploadMetaSchema,
  listQuerySchema,
  updatePbcSchema,
  type CreatePbcInput,
  type ListQuery,
  type UpdatePbcInput,
} from '@controlmatrix/shared';
import type { Response } from 'express';
import { AuditModule } from '../audit/audit.module';
import { AuthContext, CurrentAuth, RequirePermissions } from '../common/auth-context';
import { UuidParam } from '../common/uuid-param';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { UsersModule } from '../users/users.module';
import { EvidenceService, UploadedFilePayload } from './evidence.service';
import { MAX_EVIDENCE_BYTES } from './file-validator';

@Controller('evidence')
export class EvidenceController {
  constructor(private readonly evidence: EvidenceService) {}

  @Get()
  @RequirePermissions('evidence:read')
  list(@CurrentAuth() auth: AuthContext, @Query(new ZodValidationPipe(listQuerySchema)) q: ListQuery) {
    return this.evidence.list(auth.tenantId, q);
  }

  @Post()
  @RequirePermissions('evidence:write')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_EVIDENCE_BYTES, files: 1 } }))
  upload(
    @CurrentAuth() auth: AuthContext,
    @UploadedFile() file: UploadedFilePayload | undefined,
    @Body() rawBody: Record<string, unknown>,
  ) {
    // Strip empty strings from multipart form fields before strict Zod validation.
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rawBody ?? {})) {
      if (typeof v === 'string' && v.trim() !== '') cleaned[k] = v.trim();
    }
    const meta = new ZodValidationPipe(evidenceUploadMetaSchema).transform(cleaned);
    return this.evidence.upload(auth, file, meta);
  }

  @Get(':id/download')
  @RequirePermissions('evidence:read')
  async download(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Res() res: Response,
  ): Promise<void> {
    const file = await this.evidence.getDownload(auth.tenantId, id);
    const asciiSafe = file.originalName.replace(/["\\\r\n]/g, '_');
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${asciiSafe}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Evidence-SHA256', file.sha256);
    res.send(file.buffer);
  }
}

@Controller('pbc')
export class PbcController {
  constructor(private readonly evidence: EvidenceService) {}

  @Get()
  @RequirePermissions('evidence:read')
  list(@CurrentAuth() auth: AuthContext, @Query(new ZodValidationPipe(listQuerySchema)) q: ListQuery) {
    return this.evidence.listPbc(auth.tenantId, q);
  }

  @Post()
  @RequirePermissions('evidence:write')
  create(@CurrentAuth() auth: AuthContext, @Body(new ZodValidationPipe(createPbcSchema)) body: CreatePbcInput) {
    return this.evidence.createPbc(auth, body);
  }

  @Patch(':id')
  @RequirePermissions('evidence:write')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body(new ZodValidationPipe(updatePbcSchema)) body: UpdatePbcInput,
  ) {
    return this.evidence.updatePbc(auth, id, body);
  }
}

@Module({
  imports: [AuditModule, UsersModule],
  controllers: [EvidenceController, PbcController],
  providers: [EvidenceService],
})
export class EvidenceModule {}
