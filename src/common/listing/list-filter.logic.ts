/**
 * Pure rules for the admin list filters (M3-09): several values per filter,
 * each included or excluded, in the style of the leads and staff lists. A mode
 * with no values for its filter is ignored.
 */

import type { FilterMode } from '../../leads/lead-list.logic.js';

export interface ValueFilter<T> {
  values: T[];
  exclude: boolean;
}

/** The yes/no columns the status chips read. */
export type StatusFlag = 'isPublished' | 'isFeatured' | 'isPricePublic';

/** Each status chip sets one yes/no column of the row. */
export type StatusFlagMap = Readonly<Record<string, { flag: StatusFlag; value: boolean }>>;

/** Destinations and trips: Published, Draft, Featured. */
export const FEATURED_STATUS_FLAGS = {
  published: { flag: 'isPublished', value: true },
  draft: { flag: 'isPublished', value: false },
  featured: { flag: 'isFeatured', value: true },
} as const satisfies StatusFlagMap;

/** Hotels and vehicles: Published, Draft, Price shown, Price hidden. */
export const PRICE_STATUS_FLAGS = {
  published: { flag: 'isPublished', value: true },
  draft: { flag: 'isPublished', value: false },
  price_shown: { flag: 'isPricePublic', value: true },
  price_hidden: { flag: 'isPricePublic', value: false },
} as const satisfies StatusFlagMap;

export const FEATURED_STATUSES = ['published', 'draft', 'featured'] as const;
export type FeaturedStatus = (typeof FEATURED_STATUSES)[number];
export const PRICE_STATUSES = ['published', 'draft', 'price_shown', 'price_hidden'] as const;
export type PriceStatus = (typeof PRICE_STATUSES)[number];

export interface StatusFlags {
  /** The value each column must have; a column left out is not filtered. */
  flags: Partial<Record<StatusFlag, boolean>>;
  /** True when the chosen values rule out every row. */
  none: boolean;
}

/** A single value or a repeated param (`?type=guide&type=hotel`) becomes a list. */
export function toQueryList({ value }: { value: unknown }): unknown {
  if (value === undefined) {
    return undefined;
  }
  return Array.isArray(value) ? value : [value];
}

export function readValueFilter<T>(
  values: T[] | undefined,
  mode: FilterMode | undefined,
): ValueFilter<T> | null {
  if (values === undefined || values.length === 0) {
    return null;
  }
  return { values: [...new Set(values)], exclude: mode === 'exclude' };
}

/** Like `readValueFilter`, for typed text: values are trimmed and empty ones dropped. */
export function readTextFilter(
  values: string[] | undefined,
  mode: FilterMode | undefined,
): ValueFilter<string> | null {
  const typed = (values ?? []).map((value) => value.trim()).filter((value) => value.length > 0);
  return readValueFilter(typed, mode);
}

/**
 * Status chips (Q3 B): values that set the same column match any of them, and
 * different columns must all match. Exclude keeps the column values not chosen.
 */
export function resolveStatusFlags(
  map: StatusFlagMap,
  values: string[] | undefined,
  mode: FilterMode | undefined,
): StatusFlags {
  const filter = readValueFilter(values, mode);
  const result: StatusFlags = { flags: {}, none: false };
  if (filter === null) {
    return result;
  }

  const chosen = new Map<StatusFlag, Set<boolean>>();
  for (const value of filter.values) {
    const { flag, value: flagValue } = map[value];
    chosen.set(flag, (chosen.get(flag) ?? new Set<boolean>()).add(flagValue));
  }

  for (const [flag, picked] of chosen) {
    const allowed = [true, false].filter((option) => picked.has(option) !== filter.exclude);
    if (allowed.length === 0) {
      result.none = true;
    } else if (allowed.length === 1) {
      result.flags[flag] = allowed[0];
    }
  }
  return result;
}

/** A value filter as a database condition on one column. */
export function inOrNotIn<T>(filter: ValueFilter<T>): { in: T[] } | { notIn: T[] } {
  return filter.exclude ? { notIn: filter.values } : { in: filter.values };
}

/** The status chips as a database condition; no id is in an empty list, so `none` matches no row. */
export function statusWhere(
  map: StatusFlagMap,
  values: string[] | undefined,
  mode: FilterMode | undefined,
): Partial<Record<StatusFlag, boolean>> | { id: { in: string[] } } {
  const { flags, none } = resolveStatusFlags(map, values, mode);
  return none ? { id: { in: [] } } : flags;
}
