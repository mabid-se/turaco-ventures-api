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

/**
 * M4-14: the stored values a nullable filter matches, plus whether "none" (an
 * empty column) was asked for. The filters file keeps empty rows in or out.
 */
export type ValueSelection = { values: string[]; none: boolean };

/** Trip ids (any case) and `none` (no trip); `null` when no trip value was sent. */
export function resolveTripSelection(values: string[] | undefined): ValueSelection | null {
  if (values === undefined || values.length === 0) {
    return null;
  }
  const ids = new Set(values.map((value) => value.toLowerCase()));
  const none = ids.delete('none');
  return { values: [...ids], none };
}

/** How cities compare: trimmed, any case; a missing or blank city is `''`, as in insights. */
export function cityKey(city: string | null): string {
  return city?.trim().toLowerCase() ?? '';
}

/**
 * M4-14: every stored spelling of the cities asked for (`Lahore` also finds
 * ` lahore `, never `Lahore Cantt`). `none` adds the blank spellings, and the
 * filters file adds the leads with no city at all.
 */
export function resolveCitySelection(
  values: string[] | undefined,
  storedCities: readonly string[],
): ValueSelection | null {
  if (values === undefined || values.length === 0) {
    return null;
  }
  const keys = new Set(
    values.map((value) => (value.trim().toLowerCase() === 'none' ? '' : cityKey(value))),
  );
  const none = keys.has('');
  return { values: storedCities.filter((city) => keys.has(cityKey(city))), none };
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
