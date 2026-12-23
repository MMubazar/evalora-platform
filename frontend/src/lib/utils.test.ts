import { describe, expect, it } from 'vitest';
import { initials, safeRedirectPath } from './utils';
import { can, canManageRole } from './permissions';

describe('safeRedirectPath', () => {
  it.each([
    ['/dashboard', '/dashboard'],
    ['/workspace/settings?tab=x', '/workspace/settings?tab=x'],
    ['//evil.com', '/dashboard'],
    ['/\\evil.com', '/dashboard'],
    ['https://evil.com', '/dashboard'],
    ['javascript:alert(1)', '/dashboard'],
    [null, '/dashboard'],
  ])('%s -> %s', (input, expected) => {
    expect(safeRedirectPath(input)).toBe(expected);
  });
});

describe('permissions mirror', () => {
  it('matches backend semantics', () => {
    expect(can('owner', 'workspace:delete')).toBe(true);
    expect(can('admin', 'workspace:delete')).toBe(false);
    expect(can('viewer', 'members:manage')).toBe(false);
    expect(can(undefined, 'audit:read')).toBe(false);
    expect(canManageRole('admin', 'owner')).toBe(false);
    expect(canManageRole('admin', 'developer')).toBe(true);
  });
});

it('initials', () => {
  expect(initials('Grace Brewster Hopper')).toBe('GB');
  expect(initials('')).toBe('');
});
