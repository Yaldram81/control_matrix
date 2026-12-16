import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthedRequest, IS_PUBLIC } from '../common/auth-context';
import { SessionService } from './session.service';

/** Authenticates every route by default (fail closed); opt out with @Public(). */
@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [context.getHandler(), context.getClass()])) {
      return true;
    }
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const token = this.sessions.readSessionToken(req);
    const auth = token ? await this.sessions.validate(token) : null;
    if (!auth) throw new UnauthorizedException('Authentication required');
    req.auth = auth;
    return true;
  }
}
