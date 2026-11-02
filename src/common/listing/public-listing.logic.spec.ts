import {
  pickCoverImageUrl,
  pickStartingPrice,
  toDateOnly,
  toPakistanDateOnly,
} from './public-listing.logic.js';

/**
 * Shared rules used by every public list page (hotels and vehicles today).
 * They are pure so the price rule is tested once, without a database.
 */

describe('toPakistanDateOnly', () => {
  it('keeps the same calendar day before Pakistan midnight', () => {
    expect(toPakistanDateOnly(new Date('2026-11-03T10:00:00.000Z'))).toBe('2026-11-03');
    expect(toPakistanDateOnly(new Date('2026-11-03T18:59:59.000Z'))).toBe('2026-11-03');
  });

  it('rolls to the next day once it is midnight in Pakistan', () => {
    expect(toPakistanDateOnly(new Date('2026-11-03T19:00:00.000Z'))).toBe('2026-11-04');
    expect(toPakistanDateOnly(new Date('2026-11-03T20:30:00.000Z'))).toBe('2026-11-04');
  });
});

describe('toDateOnly', () => {
  it('formats a database date as YYYY-MM-DD', () => {
    expect(toDateOnly(new Date('2026-05-12T00:00:00.000Z'))).toBe('2026-05-12');
  });
});

describe('pickCoverImageUrl', () => {
  it('returns null when there are no images', () => {
    expect(pickCoverImageUrl([])).toBeNull();
  });

  it('returns the image with the lowest sort order', () => {
    expect(
      pickCoverImageUrl([
        { url: 'https://cdn.example.com/second.jpg', sortOrder: 2 },
        { url: 'https://cdn.example.com/first.jpg', sortOrder: 1 },
      ]),
    ).toBe('https://cdn.example.com/first.jpg');
  });

  it('keeps the first image when sort orders are equal', () => {
    expect(
      pickCoverImageUrl([
        { url: 'https://cdn.example.com/a.jpg', sortOrder: 0 },
        { url: 'https://cdn.example.com/b.jpg', sortOrder: 0 },
      ]),
    ).toBe('https://cdn.example.com/a.jpg');
  });
});

describe('pickStartingPrice', () => {
  const today = '2026-11-03';

  it('returns null when the price is hidden on the website', () => {
    expect(
      pickStartingPrice({
        isPricePublic: false,
        today,
        rates: [{ price: 12_000, validFrom: null, validTo: null }],
      }),
    ).toBeNull();
  });

  it('returns null when there are no rates at all', () => {
    expect(pickStartingPrice({ isPricePublic: true, today, rates: [] })).toBeNull();
  });

  it('returns the lowest rate that is valid today', () => {
    expect(
      pickStartingPrice({
        isPricePublic: true,
        today,
        rates: [
          { price: 18_000, validFrom: null, validTo: null },
          { price: 12_000, validFrom: null, validTo: null },
          { price: 15_000, validFrom: '2026-11-01', validTo: '2026-11-30' },
        ],
      }),
    ).toBe(12_000);
  });

  it('ignores rates that have not started yet', () => {
    expect(
      pickStartingPrice({
        isPricePublic: true,
        today,
        rates: [
          { price: 9_000, validFrom: '2026-12-01', validTo: null },
          { price: 14_000, validFrom: null, validTo: null },
        ],
      }),
    ).toBe(14_000);
  });

  it('ignores rates that already ended', () => {
    expect(
      pickStartingPrice({
        isPricePublic: true,
        today,
        rates: [
          { price: 9_000, validFrom: null, validTo: '2026-11-02' },
          { price: 14_000, validFrom: null, validTo: null },
        ],
      }),
    ).toBe(14_000);
  });

  it('treats a rate that starts today as valid', () => {
    expect(
      pickStartingPrice({
        isPricePublic: true,
        today,
        rates: [{ price: 11_000, validFrom: '2026-11-03', validTo: '2026-11-03' }],
      }),
    ).toBe(11_000);
  });

  it('returns null when every rate is outside today', () => {
    expect(
      pickStartingPrice({
        isPricePublic: true,
        today,
        rates: [
          { price: 9_000, validFrom: '2026-12-01', validTo: null },
          { price: 8_000, validFrom: null, validTo: '2026-10-01' },
        ],
      }),
    ).toBeNull();
  });
});
