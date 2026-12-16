import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { cookieNames, loadConfig } from '../config';
import { safeEqual } from './crypto';

export const CSRF_HEADER = 'x-csrf-token';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Double-submit cookie CSRF protection for every state-changing request,
 * including unauthenticated ones (login/register). Complements SameSite=Strict
 * cookies; we never rely on SameSite alone.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  private readonly cookieName = cookieNames(loadConfig()).csrf;

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(req.method)) return true;

    const cookieToken: unknown = req.cookies?.[this.cookieName];
    const headerToken = req.header(CSRF_HEADER);
    if (typeof cookieToken !== 'string' || !safeEqual(cookieToken, headerToken)) {
      throw new ForbiddenException('Invalid or missing CSRF token');
    }
    return true;
  }
}
