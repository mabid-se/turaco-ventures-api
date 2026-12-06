import {
  FEATURED_STATUS_FLAGS,
  inOrNotIn,
  PRICE_STATUS_FLAGS,
  readTextFilter,
  readValueFilter,
  resolveStatusFlags,
  statusWhere,
  toQueryList,
} from './list-filter.logic.js';

/**
 * Admin list filters (M3-09): several values per filter, each included or
 * excluded, and the status chips of the content lists (Q3 B).
 */

describe('toQueryList', () => {
  it('turns one value or a repeated param into a list', () => {
    expect(toQueryList({ value: undefined })).toBeUndefined();
    expect(toQueryList({ value: 'guide' })).toEqual(['guide']);
    expect(toQueryList({ value: ['guide', 'hotel'] })).toEqual(['guide', 'hotel']);
  });
});

describe('readValueFilter (M3-09 AC-3, AC-8)', () => {
  it('keeps the values and the mode, without repeats', () => {
    expect(readValueFilter(['guide', 'hotel'], undefined)).toEqual({
      values: ['guide', 'hotel'],
      exclude: false,
    });
    expect(readValueFilter(['guide', 'guide'], 'include')).toEqual({
      values: ['guide'],
      exclude: false,
    });
    expect(readValueFilter(['guide'], 'exclude')).toEqual({ values: ['guide'], exclude: true });
  });

  it('is no filter when no value is sent, whatever the mode', () => {
    expect(readValueFilter(undefined, undefined)).toBeNull();
    expect(readValueFilter([], 'exclude')).toBeNull();
  });
});

describe('readTextFilter (M3-09 AC-4)', () => {
  it('trims each value and drops empty ones', () => {
    expect(readTextFilter(['  sk ', '', '   ', 'hunza'], 'exclude')).toEqual({
      values: ['sk', 'hunza'],
      exclude: true,
    });
    expect(readTextFilter([' ', ''], 'include')).toBeNull();
    expect(readTextFilter(undefined, 'exclude')).toBeNull();
  });
});

describe('resolveStatusFlags (M3-09 AC-5 to AC-7, Q3 B)', () => {
  it('is no filter when no status is sent', () => {
    expect(resolveStatusFlags(FEATURED_STATUS_FLAGS, undefined, 'exclude')).toEqual({
      flags: {},
      none: false,
    });
  });

  it('values of one kind match any of them', () => {
    expect(resolveStatusFlags(FEATURED_STATUS_FLAGS, ['published'], undefined)).toEqual({
      flags: { isPublished: true },
      none: false,
    });
    expect(resolveStatusFlags(FEATURED_STATUS_FLAGS, ['published', 'draft'], 'include')).toEqual({
      flags: {},
      none: false,
    });
  });

  it('different kinds must all match: draft and featured means featured drafts', () => {
    expect(resolveStatusFlags(FEATURED_STATUS_FLAGS, ['draft', 'featured'], 'include')).toEqual({
      flags: { isPublished: false, isFeatured: true },
      none: false,
    });
    expect(
      resolveStatusFlags(PRICE_STATUS_FLAGS, ['published', 'price_hidden'], 'include'),
    ).toEqual({ flags: { isPublished: true, isPricePublic: false }, none: false });
  });

  it('exclude keeps the rows that have none of the values', () => {
    expect(resolveStatusFlags(FEATURED_STATUS_FLAGS, ['featured'], 'exclude')).toEqual({
      flags: { isFeatured: false },
      none: false,
    });
    expect(resolveStatusFlags(FEATURED_STATUS_FLAGS, ['draft', 'featured'], 'exclude')).toEqual({
      flags: { isPublished: true, isFeatured: false },
      none: false,
    });
    expect(
      resolveStatusFlags(PRICE_STATUS_FLAGS, ['price_shown', 'price_hidden'], 'exclude'),
    ).toEqual({ flags: {}, none: true });
  });
});

describe('database conditions for the list filters', () => {
  it('inOrNotIn keeps or leaves out the chosen values', () => {
    expect(inOrNotIn({ values: ['Hunza'], exclude: false })).toEqual({ in: ['Hunza'] });
    expect(inOrNotIn({ values: ['Hunza'], exclude: true })).toEqual({ notIn: ['Hunza'] });
  });

  it('statusWhere gives the flags, or a condition no row matches', () => {
    expect(statusWhere(FEATURED_STATUS_FLAGS, ['featured'], 'include')).toEqual({
      isFeatured: true,
    });
    expect(statusWhere(PRICE_STATUS_FLAGS, ['price_shown', 'price_hidden'], 'exclude')).toEqual({
      id: { in: [] },
    });
  });
});
