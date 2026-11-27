/**
 * Pure rules for the inbox list query (M2-13): several assignee values and the
 * sort. No Nest, no Prisma: the filters file turns the results into a `where`
 * and an `orderBy`.
 */

export const FILTER_MODES = ['include', 'exclude'] as const;
export type FilterMode = (typeof FILTER_MODES)[number];

export const LEAD_SORT_FIELDS = ['received_on', 'name', 'travel_dates'] as const;
export type LeadSortField = (typeof LEAD_SORT_FIELDS)[number];

export const SORT_ORDERS = ['asc', 'desc'] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];

export type LeadSort = { field: LeadSortField; order: SortOrder };

/** The assignee values as user ids (`me` is the caller) plus "unassigned". */
export type AssigneeSelection = { userIds: string[]; none: boolean };

/** `null` when no assignee value was sent (no filter). Values are already validated. */
export function resolveAssigneeSelection(
  values: string[] | undefined,
  actorId: string,
): AssigneeSelection | null {
  if (values === undefined || values.length === 0) {
    return null;
  }

  const userIds = new Set<string>();
  let none = false;
  for (const value of values) {
    const lower = value.toLowerCase();
    if (lower === 'none') {
      none = true;
    } else {
      userIds.add(lower === 'me' ? actorId.toLowerCase() : lower);
    }
  }
  return { userIds: [...userIds], none };
}

/** Received on sorts newest first by default; name and travel dates A to Z, soonest first. */
export function resolveLeadSort(
  sort: LeadSortField | undefined,
  order: SortOrder | undefined,
): LeadSort {
  const field = sort ?? 'received_on';
  const defaultOrder: SortOrder = field === 'received_on' ? 'desc' : 'asc';
  return { field, order: order ?? defaultOrder };
}
