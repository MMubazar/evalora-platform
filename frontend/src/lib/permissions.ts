import type { Role } from './types';

/**
 * UI-side mirror of the backend permission table, used only to hide controls the user can't use.
 * The backend remains the source of truth and enforces every check.
 */
const PERMISSIONS = {
  'workspace:update': ['owner', 'admin'],
  'workspace:delete': ['owner'],
  'members:manage': ['owner', 'admin'],
  'audit:read': ['owner', 'admin'],
} as const satisfies Record<string, readonly Role[]>;

export type UiPermission = keyof typeof PERMISSIONS;

export function can(role: Role | undefined, permission: UiPermission): boolean {
  return !!role && (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

const RANK: Record<Role, number> = { owner: 4, admin: 3, developer: 2, viewer: 1 };
export function canManageRole(actor: Role, target: Role): boolean {
  if (actor === 'owner') return true;
  if (actor === 'admin') return RANK[target] <= RANK.admin;
  return false;
}
