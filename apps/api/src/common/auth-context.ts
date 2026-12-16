import { createParamDecorator, ExecutionContext, SetMetadata, UnauthorizedException } from '@nestjs/common';
import type { Permission, Role } from '@controlmatrix/shared';
import type { Request } from 'express';

/** Authenticated principal attached to the request by SessionAuthGuard. */
export interface AuthContext {
  sessionId: string;
  userId: string;
  tenantId: string;
  role: Role;
  email: string;
  name: string;
}

export type AuthedRequest = Request & { auth?: AuthContext };

export const IS_PUBLIC = 'cm:isPublic';
/** Marks a route as not requiring a session (CSRF is still enforced on writes). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const PERMISSIONS_KEY = 'cm:permissions';
/** Requires all listed permissions for the caller's role. */
export const RequirePermissions = (...permissions: Permission[]) => SetMetadata(PERMISSIONS_KEY, permissions);

export const CurrentAuth = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthContext => {
  const req = ctx.switchToHttp().getRequest<AuthedRequest>();
  if (!req.auth) throw new UnauthorizedException();
  return req.auth;
});
