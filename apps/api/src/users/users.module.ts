import { BadRequestException, Body, Controller, Get, Injectable, Module, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createUserSchema, updateUserSchema, type CreateUserInput, type UpdateUserInput } from '@controlmatrix/shared';
import { AuditModule } from '../audit/audit.module';
import { AuditService } from '../audit/audit.service';
import { AuthModule } from '../auth/auth.module';
import { assertStrongPassword, hashPassword } from '../auth/password';
import { SessionService } from '../auth/session.service';
import { AuthContext, CurrentAuth, RequirePermissions } from '../common/auth-context';
import { UuidParam } from '../common/uuid-param';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PrismaService } from '../prisma/prisma.module';

const PUBLIC_USER = {
  id: true,
  email: true,
  name: true,
  role: true,
  isActive: true,
  lastLoginAt: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly sessions: SessionService,
  ) {}

  list(tenantId: string) {
    return this.prisma.user.findMany({ where: { tenantId }, select: PUBLIC_USER, orderBy: { name: 'asc' } });
  }

  /**
   * Admin-provisioned account with an initial password.
   * TODO(security): replace with an emailed one-time invitation link + SCIM provisioning.
   */
  async create(auth: AuthContext, input: CreateUserInput) {
    assertStrongPassword(input.password, [input.email, input.name]);
    const passwordHash = await hashPassword(input.password);
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { tenantId: auth.tenantId, email: input.email, name: input.name, role: input.role, passwordHash },
        select: PUBLIC_USER,
      });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'user.created',
        entityType: 'user',
        entityId: user.id,
        data: { email: user.email, role: user.role },
      });
      return user;
    });
  }

  async update(auth: AuthContext, id: string, input: UpdateUserInput) {
    if (id === auth.userId) {
      throw new BadRequestException('You cannot change your own role or status');
    }
    const existing = await this.prisma.user.findFirst({ where: { id, tenantId: auth.tenantId }, select: PUBLIC_USER });
    if (!existing) throw new NotFoundException('User not found');

    const user = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({ where: { id: existing.id }, data: input, select: PUBLIC_USER });
      await this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'user.updated',
        entityType: 'user',
        entityId: id,
        data: { before: { role: existing.role, isActive: existing.isActive }, after: input },
      });
      return updated;
    });

    // Deactivation or a privilege change invalidates all of the user's sessions.
    if (input.isActive === false || (input.role && input.role !== existing.role)) {
      await this.sessions.revokeAllForUser(id);
    }
    return user;
  }

  /** Ensures a referenced user (e.g. owner) belongs to the caller's tenant. */
  async assertTenantUser(tenantId: string, userId: string | null | undefined): Promise<void> {
    if (!userId) return;
    const found = await this.prisma.user.count({ where: { id: userId, tenantId, isActive: true } });
    if (!found) throw new BadRequestException('Owner must be an active user in your organisation');
  }
}

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @RequirePermissions('user:read')
  list(@CurrentAuth() auth: AuthContext) {
    return this.users.list(auth.tenantId);
  }

  @Post()
  @RequirePermissions('user:manage')
  create(@CurrentAuth() auth: AuthContext, @Body(new ZodValidationPipe(createUserSchema)) body: CreateUserInput) {
    return this.users.create(auth, body);
  }

  @Patch(':id')
  @RequirePermissions('user:manage')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body(new ZodValidationPipe(updateUserSchema)) body: UpdateUserInput,
  ) {
    return this.users.update(auth, id, body);
  }
}

@Module({
  imports: [AuditModule, AuthModule],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
