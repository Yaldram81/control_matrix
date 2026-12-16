import type { Role } from './enums';

/**
 * Central permission catalogue (RBAC). The API enforces these server-side;
 * the web client only uses them to hide controls the user cannot use.
 */
export const PERMISSIONS = [
  'risk:read',
  'risk:write',
  'control:read',
  'control:write',
  'framework:read',
  'audit:read',
  'user:read',
  'user:manage',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const READ_ALL: Permission[] = ['risk:read', 'control:read', 'framework:read'];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  ADMIN: [...PERMISSIONS],
  RISK_MANAGER: [...READ_ALL, 'risk:write', 'control:write', 'user:read'],
  CONTROL_OWNER: [...READ_ALL, 'user:read'],
  AUDITOR: [...READ_ALL, 'audit:read', 'user:read'],
  VIEWER: [...READ_ALL],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}
