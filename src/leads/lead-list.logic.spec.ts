import {
  cityKey,
  resolveAssigneeSelection,
  resolveCitySelection,
  resolveLeadSort,
  resolveTripSelection,
} from './lead-list.logic.js';

const ME = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

describe('lead list logic (pure)', () => {
  it('AC-6 resolveAssigneeSelection maps me, none and user ids; no values means no filter', () => {
    expect(resolveAssigneeSelection(undefined, ME)).toBeNull();
    expect(resolveAssigneeSelection([], ME)).toBeNull();
    expect(resolveAssigneeSelection(['me'], ME)).toEqual({ userIds: [ME], none: false });
    expect(resolveAssigneeSelection(['none'], ME)).toEqual({ userIds: [], none: true });
    expect(resolveAssigneeSelection(['me', 'none', OTHER], ME)).toEqual({
      userIds: [ME, OTHER],
      none: true,
    });
  });

  it('AC-6 resolveAssigneeSelection lists each user once, any case', () => {
    expect(resolveAssigneeSelection(['me', ME.toUpperCase(), 'NONE'], ME)).toEqual({
      userIds: [ME],
      none: true,
    });
  });

  it('AC-8 resolveLeadSort defaults to newest received first', () => {
    expect(resolveLeadSort(undefined, undefined)).toEqual({
      field: 'received_on',
      order: 'desc',
    });
    expect(resolveLeadSort(undefined, 'asc')).toEqual({ field: 'received_on', order: 'asc' });
  });

  it('AC-8 resolveLeadSort keeps the order sent, else A to Z or soonest first', () => {
    expect(resolveLeadSort('name', undefined)).toEqual({ field: 'name', order: 'asc' });
    expect(resolveLeadSort('name', 'desc')).toEqual({ field: 'name', order: 'desc' });
    expect(resolveLeadSort('travel_dates', undefined)).toEqual({
      field: 'travel_dates',
      order: 'asc',
    });
    expect(resolveLeadSort('received_on', undefined)).toEqual({
      field: 'received_on',
      order: 'desc',
    });
  });

  it('M4-14 AC-3 resolveTripSelection splits trip ids and none; no values means no filter', () => {
    expect(resolveTripSelection(undefined)).toBeNull();
    expect(resolveTripSelection([])).toBeNull();
    expect(resolveTripSelection([OTHER.toUpperCase(), 'None', OTHER])).toEqual({
      values: [OTHER],
      none: true,
    });
  });

  it('M4-14 AC-5 cityKey trims and lowercases; empty and null are the same key', () => {
    expect(cityKey(' Lahore ')).toBe('lahore');
    expect(cityKey('   ')).toBe('');
    expect(cityKey(null)).toBe('');
  });

  it('M4-14 AC-5 resolveCitySelection picks every stored spelling of the cities asked for', () => {
    const stored = ['Lahore', ' lahore ', 'Lahore Cantt', 'Karachi', '   ', ''];
    expect(resolveCitySelection(undefined, stored)).toBeNull();
    expect(resolveCitySelection(['LAHORE'], stored)).toEqual({
      values: ['Lahore', ' lahore '],
      none: false,
    });
    // `none` is a lead with no city: null, or only spaces.
    expect(resolveCitySelection(['none', 'karachi '], stored)).toEqual({
      values: ['Karachi', '   ', ''],
      none: true,
    });
    // A city nobody has still filters (it matches nothing).
    expect(resolveCitySelection(['Quetta'], stored)).toEqual({ values: [], none: false });
  });
});
