import { canManageRole, hasPermission, PERMISSIONS, ROLES, type Permission } from './roles';

const ALL = Object.keys(PERMISSIONS) as Permission[];

describe('RBAC', () => {
  it('owner holds every permission', () => {
    for (const p of ALL) expect(hasPermission('owner', p)).toBe(true);
  });

  it('viewer is read-only', () => {
    for (const p of ALL.filter((x) => !x.endsWith(':read'))) expect(hasPermission('viewer', p)).toBe(false);
  });

  it('only owners delete workspaces', () => {
    expect(ROLES.filter((r) => hasPermission(r, 'workspace:delete'))).toEqual(['owner']);
  });

  it('admins cannot manage or grant owner', () => {
    expect(canManageRole('admin', 'owner')).toBe(false);
    expect(canManageRole('admin', 'admin')).toBe(true);
    expect(canManageRole('admin', 'viewer')).toBe(true);
    expect(canManageRole('developer', 'viewer')).toBe(false);
    expect(canManageRole('owner', 'owner')).toBe(true);
  });
});
