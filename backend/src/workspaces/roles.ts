export const ROLES = ['owner', 'admin', 'developer', 'viewer'] as const;
export type Role = (typeof ROLES)[number];

/**
 * Single source of truth for authorization. Controllers declare the permission they need;
 * this table decides which roles hold it. Later phases add their permissions here.
 */
export const PERMISSIONS = {
  'workspace:read': ['owner', 'admin', 'developer', 'viewer'],
  'workspace:update': ['owner', 'admin'],
  'workspace:delete': ['owner'],
  'members:read': ['owner', 'admin', 'developer', 'viewer'],
  'members:manage': ['owner', 'admin'],
  'audit:read': ['owner', 'admin'],
  // Phase 2+
  'agents:read': ['owner', 'admin', 'developer', 'viewer'],
  'agents:write': ['owner', 'admin', 'developer'],
  'providers:read': ['owner', 'admin', 'developer', 'viewer'],
  'providers:manage': ['owner', 'admin'],
  'evaluations:run': ['owner', 'admin', 'developer'],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function hasPermission(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

const RANK: Record<Role, number> = { owner: 4, admin: 3, developer: 2, viewer: 1 };

/**
 * Whether `actor` may assign `target` role or act on a member currently holding `target`.
 * Owners can do anything; admins can manage developer/viewer and other admins but never owners.
 */
export function canManageRole(actor: Role, target: Role): boolean {
  if (actor === 'owner') return true;
  if (actor === 'admin') return RANK[target] <= RANK.admin;
  return false;
}
