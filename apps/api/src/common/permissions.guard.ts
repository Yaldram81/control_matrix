import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { hasPermission, type Permission } from '@controlmatrix/shared';
import { AuthedRequest, IS_PUBLIC, PERMISSIONS_KEY } from './auth-context';

/** Enforces @RequirePermissions(...) against the caller's role. Fails closed. */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const required = this.reflector.getAllAndOverride<Permission[] | undefined>(PERMISSIONS_KEY, targets) ?? [];
    if (required.length === 0) return true; // authenticated-only route

    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const role = req.auth?.role;
    if (!role || !required.every((p) => hasPermission(role, p))) {
      throw new ForbiddenException('Insufficient permissions');
    }
    return true;
  }
}
