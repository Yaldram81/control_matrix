import { ConflictException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ROLE_PERMISSIONS, type LoginInput, type RegisterInput, type Role } from '@controlmatrix/shared';
import type { Request, Response } from 'express';
import { AuditService } from '../audit/audit.service';
import { AuthContext } from '../common/auth-context';
import { PrismaService } from '../prisma/prisma.module';
import { assertStrongPassword, burnPasswordCheck, hashPassword, verifyPassword } from './password';
import { SessionService } from './session.service';

const INVALID_CREDENTIALS = 'Invalid email or password';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Self-service signup: creates a tenant and its first administrator.
   * TODO(security): require email verification before activating the tenant.
   */
  async register(input: RegisterInput, req: Request, res: Response) {
    assertStrongPassword(input.password, [input.email, input.name, input.organizationName]);
    const passwordHash = await hashPassword(input.password);

    try {
      const user = await this.prisma.$transaction(async (tx) => {
        const tenant = await tx.tenant.create({ data: { name: input.organizationName } });
        const created = await tx.user.create({
          data: { tenantId: tenant.id, email: input.email, name: input.name, passwordHash, role: 'ADMIN' },
        });
        await this.audit.record(tx, {
          tenantId: tenant.id,
          actorId: created.id,
          action: 'tenant.created',
          entityType: 'tenant',
          entityId: tenant.id,
          data: { name: tenant.name, adminUserId: created.id },
        });
        return created;
      });

      await this.sessions.create(user, req, res);
      return this.profile({ userId: user.id, tenantId: user.tenantId });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('An account with this email already exists');
      }
      throw err;
    }
  }

  /**
   * TODO(security): add account lockout/backoff per account, MFA (TOTP/WebAuthn)
   * and enterprise SSO (SAML/OIDC) as described in the plan, section 8.
   */
  async login(input: LoginInput, req: Request, res: Response) {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (!user) {
      await burnPasswordCheck(input.password);
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    const ok = user.isActive && (await verifyPassword(user.passwordHash, input.password));
    if (!ok) {
      await this.prisma.$transaction((tx) =>
        this.audit.record(tx, {
          tenantId: user.tenantId,
          actorId: null,
          action: 'auth.login_failed',
          entityType: 'user',
          entityId: user.id,
          data: { ip: req.ip ?? null, reason: user.isActive ? 'bad_credentials' : 'inactive' },
        }),
      );
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
      await this.audit.record(tx, {
        tenantId: user.tenantId,
        actorId: user.id,
        action: 'auth.login',
        entityType: 'user',
        entityId: user.id,
        data: { ip: req.ip ?? null },
      });
    });

    await this.sessions.create(user, req, res);
    this.logger.log(`User ${user.id} signed in`);
    return this.profile({ userId: user.id, tenantId: user.tenantId });
  }

  async logout(auth: AuthContext, res: Response): Promise<void> {
    await this.sessions.revoke(auth.sessionId);
    this.sessions.clearCookies(res);
    await this.prisma.$transaction((tx) =>
      this.audit.record(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        action: 'auth.logout',
        entityType: 'user',
        entityId: auth.userId,
      }),
    );
  }

  async profile(auth: Pick<AuthContext, 'userId' | 'tenantId'>) {
    const user = await this.prisma.user.findFirstOrThrow({
      where: { id: auth.userId, tenantId: auth.tenantId },
      select: { id: true, email: true, name: true, role: true, tenant: { select: { id: true, name: true } } },
    });
    return { ...user, permissions: ROLE_PERMISSIONS[user.role as Role] };
  }
}
