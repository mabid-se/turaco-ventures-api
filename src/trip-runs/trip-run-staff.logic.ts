/**
 * Pure rules for the staff on a trip run (M6-01b). No Nest, no Prisma: the
 * staff service loads the rows and applies these.
 */

/** Q2 A: only operations people are put on a run. */
export const TRIP_RUN_STAFF_ROLE = 'operations';
export const STAFF_MAX = 20;
export const STAFF_NOT_ELIGIBLE_MESSAGE = 'Only active operations staff can be assigned';

/** AC-3: someone who can be added now (also the `active` flag on the run's list). */
export function canBeOnRun(user: { role: string; isActive: boolean }): boolean {
  return user.isActive && user.role === TRIP_RUN_STAFF_ROLE;
}

/** AC-2: the new list replaces the old one; people on both stay untouched. */
export function planStaffChange(
  current: readonly string[],
  wanted: readonly string[],
): { add: string[]; remove: string[] } {
  const now = new Set(current);
  const keep = new Set(wanted);
  return {
    add: wanted.filter((id) => !now.has(id)),
    remove: current.filter((id) => !keep.has(id)),
  };
}
