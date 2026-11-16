import { describe, expect, it } from 'vitest';
import { planOrderedListReplace } from './ordered-list.logic.js';

describe('planOrderedListReplace', () => {
  it('splits a sent list into update, add and archive with sortOrder from position', () => {
    const result = planOrderedListReplace(
      ['a', 'b'],
      [{ id: 'b', name: 'changed' }, { name: 'new' }],
    );

    expect(result).toEqual({
      ok: true,
      plan: {
        updates: [{ id: 'b', row: { id: 'b', name: 'changed' }, sortOrder: 0 }],
        adds: [{ row: { name: 'new' }, sortOrder: 1 }],
        archiveIds: ['a'],
        counts: { updated: 1, added: 1, archived: 1 },
      },
    });
  });

  it('reports an unknown id on its row without producing a write plan', () => {
    expect(planOrderedListReplace(['a'], [{ id: 'missing', name: 'x' }])).toEqual({
      ok: false,
      issues: [{ field: 'items.0.id', message: 'This item does not belong to this destination' }],
    });
  });

  it('archives every saved row for an empty replacement', () => {
    const result = planOrderedListReplace(['a', 'b'], []);
    expect(result).toMatchObject({
      ok: true,
      plan: { archiveIds: ['a', 'b'], counts: { updated: 0, added: 0, archived: 2 } },
    });
  });
});
