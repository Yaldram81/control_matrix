import type { Role } from './enums';

/**
 * Central permission catalogue (RBAC). The API enforces these server-side;
 * the web client only uses them to hide controls the user cannot use.
 */
export const PERMISSIONS = [
  'org:read',
  'org:write',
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
  'ccm:read',
  'ccm:write',
  'attestation:read',
  'attestation:manage',
  'engagement:read',
  'engagement:write',
  'policy:read',
  'policy:write',
  'vendor:read',
  'vendor:write',
  'regchange:read',
  'regchange:write',
  'portal:read',
  'portal:manage',
  'ai:use',
  'audit:read',
  'user:read',
  'user:manage',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const READ_ALL: Permission[] = [
  'org:read',
  'risk:read',
  'control:read',
  'framework:read',
  'test:read',
  'issue:read',
  'evidence:read',
  'ccm:read',
  'attestation:read',
  'engagement:read',
  'policy:read',
  'vendor:read',
  'regchange:read',
  'portal:read',
  'ai:use',
];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  ADMIN: [...PERMISSIONS],
  RISK_MANAGER: [
    ...READ_ALL,
    'org:write',
    'risk:write',
    'control:write',
    'test:write',
    'test:review',
    'issue:write',
    'evidence:write',
    'ccm:write',
    'attestation:manage',
    'policy:write',
    'vendor:write',
    'regchange:write',
    'portal:manage',
    'user:read',
  ],
  CONTROL_OWNER: [...READ_ALL, 'issue:write', 'evidence:write', 'user:read'],
  AUDITOR: [
    ...READ_ALL,
    'test:write',
    'test:review',
    'issue:write',
    'evidence:write',
    'ccm:write',
    'engagement:write',
    'vendor:write',
    'regchange:write',
    'audit:read',
    'user:read',
  ],
  // Strictly scoped, read-only reliance permissions for external audit firms.
  EXTERNAL_AUDITOR: ['portal:read', 'evidence:read', 'framework:read', 'audit:read'],
  VIEWER: [...READ_ALL],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}
