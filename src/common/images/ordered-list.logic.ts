/** Pure replacement planner for ordered child rows such as images and attractions. */

export type OrderedRow = { id?: string };
export type OrderedListIssue = { field: string; message: string };

export type OrderedListPlan<T extends OrderedRow> = {
  updates: Array<{ id: string; row: T; sortOrder: number }>;
  adds: Array<{ row: T; sortOrder: number }>;
  archiveIds: string[];
  counts: { updated: number; added: number; archived: number };
};

export type OrderedListResult<T extends OrderedRow> =
  { ok: true; plan: OrderedListPlan<T> } | { ok: false; issues: OrderedListIssue[] };

export function planOrderedListReplace<T extends OrderedRow>(
  savedIds: readonly string[],
  rows: readonly T[],
  field = 'items',
): OrderedListResult<T> {
  const available = new Set(savedIds);
  const used = new Set<string>();
  const updates: OrderedListPlan<T>['updates'] = [];
  const adds: OrderedListPlan<T>['adds'] = [];
  const issues: OrderedListIssue[] = [];

  rows.forEach((row, sortOrder) => {
    if (row.id === undefined) {
      adds.push({ row, sortOrder });
      return;
    }
    if (!available.has(row.id) || used.has(row.id)) {
      issues.push({
        field: `${field}.${sortOrder}.id`,
        message: 'This item does not belong to this destination',
      });
      return;
    }
    used.add(row.id);
    updates.push({ id: row.id, row, sortOrder });
  });

  if (issues.length > 0) return { ok: false, issues };

  const archiveIds = savedIds.filter((id) => !used.has(id));
  return {
    ok: true,
    plan: {
      updates,
      adds,
      archiveIds,
      counts: { updated: updates.length, added: adds.length, archived: archiveIds.length },
    },
  };
}
