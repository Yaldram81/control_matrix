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
  'test:read',
  'test:write',
  'test:review',
  'issue:read',
  'issue:write',
  'evidence:read',
  'evidence:write',
  'audit:read',
  'user:read',
  'user:manage',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const READ_ALL: Permission[] = [
  'risk:read',
  'control:read',
  'framework:read',
  'test:read',
  'issue:read',
  'evidence:read',
];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  ADMIN: [...PERMISSIONS],
  RISK_MANAGER: [
    ...READ_ALL,
    'risk:write',
    'control:write',
    'test:write',
    'test:review',
    'issue:write',
    'evidence:write',
    'user:read',
  ],
  CONTROL_OWNER: [...READ_ALL, 'issue:write', 'evidence:write', 'user:read'],
  AUDITOR: [...READ_ALL, 'test:write', 'test:review', 'issue:write', 'evidence:write', 'audit:read', 'user:read'],
  VIEWER: [...READ_ALL],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}
