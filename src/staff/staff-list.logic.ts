/**
 * Pure rules for the staff list filters (M2-14): several values per filter and
 * an include or exclude form, in the style set by the leads inbox (M2-13).
 * A mode with no values for its filter is ignored.
 */

import { STAFF_ROLES, type StaffRole } from '../auth/permissions.js';
import type { FilterMode } from '../leads/lead-list.logic.js';

export const STAFF_STATUSES = ['active', 'deactivated'] as const;
export type StaffStatus = (typeof STAFF_STATUSES)[number];

/** The staff roles a row may have: the ones sent, or every staff role but them. */
export function resolveStaffRoles(
  values: StaffRole[] | undefined,
  mode: FilterMode | undefined,
): StaffRole[] {
  if (values === undefined || values.length === 0) {
    return [...STAFF_ROLES];
  }
  const exclude = mode === 'exclude';
  return STAFF_ROLES.filter((role) => values.includes(role) !== exclude);
}

/**
 * The `isActive` values a row may have, or `null` when every value matches
 * (no filter). An empty list means nothing matches.
 */
export function resolveStaffActive(
  values: StaffStatus[] | undefined,
  mode: FilterMode | undefined,
): boolean[] | null {
  if (values === undefined || values.length === 0) {
    return null;
  }
  const exclude = mode === 'exclude';
  const allowed = STAFF_STATUSES.filter((status) => values.includes(status) !== exclude).map(
    (status) => status === 'active',
  );
  return allowed.length === STAFF_STATUSES.length ? null : allowed;
}
