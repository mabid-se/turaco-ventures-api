/**
 * Pure rule for the "Added by" filter of the content lists (M3-11): staff ids
 * and `unknown` (items added before the creator was recorded), included or
 * excluded like the other M3-09 filters.
 */

import type { FilterMode } from '../../leads/lead-list.logic.js';
import { readValueFilter } from './list-filter.logic.js';

export const UNKNOWN_CREATOR = 'unknown';

type CreatorCondition =
  null | { in: string[] } | { notIn: string[] } | { not: null } | { notIn: string[]; not: null };

export type CreatedByWhere =
  { createdById: CreatorCondition } | { OR: Array<{ createdById: CreatorCondition }> };

function includeCreators(ids: string[], unknown: boolean): CreatedByWhere {
  if (ids.length === 0) return { createdById: null };
  if (!unknown) return { createdById: { in: ids } };
  return { OR: [{ createdById: { in: ids } }, { createdById: null }] };
}

/** "Not these people" keeps items with no creator; SQL `NOT IN` alone would drop them. */
function excludeCreators(ids: string[], unknown: boolean): CreatedByWhere {
  if (ids.length === 0) return { createdById: { not: null } };
  if (unknown) return { createdById: { notIn: ids, not: null } };
  return { OR: [{ createdById: { notIn: ids } }, { createdById: null }] };
}

/** The filter as a database condition, or null when no value is sent. */
export function createdByWhere(
  values: string[] | undefined,
  mode: FilterMode | undefined,
): CreatedByWhere | null {
  const filter = readValueFilter(values, mode);
  if (filter === null) return null;
  const ids = filter.values.filter((value) => value !== UNKNOWN_CREATOR);
  const unknown = ids.length < filter.values.length;
  return filter.exclude ? excludeCreators(ids, unknown) : includeCreators(ids, unknown);
}
