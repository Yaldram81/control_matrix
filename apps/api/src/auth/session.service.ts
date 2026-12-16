import { Injectable } from '@nestjs/common';
import type { Role } from '@controlmatrix/shared';
import type { CookieOptions, Request, Response } from 'express';
import { AuthContext } from '../common/auth-context';
import { generateToken, sha256Hex } from '../common/crypto';
import { cookieNames, loadConfig } from '../config';
import { PrismaService } from '../prisma/prisma.module';

const TOUCH_INTERVAL_MS = 60_000;

@Injectable()
export class SessionService {
  private readonly config = loadConfig();
  private readonly names = cookieNames(this.config);

  constructor(private readonly prisma: PrismaService) {}

  private baseCookie(): CookieOptions {
    // No Domain attribute (host-only); required for the __Host- prefix.
    return { secure: this.config.COOKIE_SECURE, sameSite: 'strict', path: '/' };
  }

  private get absoluteMs() {
    return this.config.SESSION_ABSOLUTE_HOURS * 3_600_000;
  }

  private get idleMs() {
    return this.config.SESSION_IDLE_MINUTES * 60_000;
  }

  readSessionToken(req: Request): string | undefined {
    const value: unknown = req.cookies?.[this.names.session];
    return typeof value === 'string' && value.length > 0 && value.length <= 128 ? value : undefined;
  }

  async create(user: { id: string; tenantId: string }, req: Request, res: Response): Promise<void> {
    const token = generateToken();
    await this.prisma.session.create({
      data: {
        tokenHash: sha256Hex(token),
        userId: user.id,
        tenantId: user.tenantId,
        expiresAt: new Date(Date.now() + this.absoluteMs),
        ipAddress: req.ip?.slice(0, 64) ?? null,
        userAgent: req.header('user-agent')?.slice(0, 512) ?? null,
      },
    });
    res.cookie(this.names.session, token, { ...this.baseCookie(), httpOnly: true, maxAge: this.absoluteMs });
    this.issueCsrf(res); // rotate CSRF token on privilege change
  }

  /** Resolves a session token to an auth context, enforcing absolute + idle expiry. */
  async validate(token: string): Promise<AuthContext | null> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: sha256Hex(token) },
      include: { user: { select: { id: true, tenantId: true, role: true, email: true, name: true, isActive: true } } },
    });
    if (!session) return null;

    const now = Date.now();
    const expired = session.expiresAt.getTime() <= now || session.lastSeenAt.getTime() + this.idleMs <= now;
    if (expired || !session.user.isActive || session.user.tenantId !== session.tenantId) {
      await this.prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
      return null;
    }

    if (now - session.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
      await this.prisma.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date(now) } });
    }

    return {
      sessionId: session.id,
      userId: session.user.id,
      tenantId: session.user.tenantId,
      role: session.user.role as Role,
      email: session.user.email,
      name: session.user.name,
    };
  }

  async revoke(sessionId: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { id: sessionId } });
  }

  async revokeAllForUser(userId: string): Promise<number> {
    const { count } = await this.prisma.session.deleteMany({ where: { userId } });
    return count;
  }

  clearCookies(res: Response): void {
    res.clearCookie(this.names.session, { ...this.baseCookie(), httpOnly: true });
    this.issueCsrf(res);
  }

  /** Double-submit CSRF token: readable by same-origin JS, echoed in X-CSRF-Token. */
  issueCsrf(res: Response): string {
    const token = generateToken();
    res.cookie(this.names.csrf, token, { ...this.baseCookie(), httpOnly: false, maxAge: this.absoluteMs });
    return token;
  }
}
