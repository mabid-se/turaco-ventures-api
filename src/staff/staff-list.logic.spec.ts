import { resolveStaffActive, resolveStaffRoles } from './staff-list.logic.js';

describe('staff list filters (M2-14 AC-10)', () => {
  it('resolveStaffRoles keeps the sent roles, or every staff role but them', () => {
    expect(resolveStaffRoles(undefined, undefined)).toEqual([
      'super_admin',
      'admin',
      'sales',
      'operations',
      'accounts',
    ]);
    expect(resolveStaffRoles(['sales', 'admin'], undefined)).toEqual(['admin', 'sales']);
    expect(resolveStaffRoles(['sales', 'admin'], 'include')).toEqual(['admin', 'sales']);
    expect(resolveStaffRoles(['sales', 'admin'], 'exclude')).toEqual([
      'super_admin',
      'operations',
      'accounts',
    ]);
    // A mode with no values is ignored.
    expect(resolveStaffRoles([], 'exclude')).toHaveLength(5);
  });

  it('resolveStaffActive gives the isActive values that match, or null for no filter', () => {
    expect(resolveStaffActive(undefined, undefined)).toBeNull();
    expect(resolveStaffActive([], 'exclude')).toBeNull();
    expect(resolveStaffActive(['active'], undefined)).toEqual([true]);
    expect(resolveStaffActive(['deactivated'], 'include')).toEqual([false]);
    expect(resolveStaffActive(['active'], 'exclude')).toEqual([false]);
    expect(resolveStaffActive(['active', 'deactivated'], 'include')).toBeNull();
    expect(resolveStaffActive(['active', 'deactivated'], 'exclude')).toEqual([]);
  });
});
