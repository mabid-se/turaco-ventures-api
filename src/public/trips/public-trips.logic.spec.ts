import { describe, expect, it } from 'vitest';
import {
  calculateSavings,
  calculateStartingPrice,
  expandTripTypeFilter,
  pickCoverImageUrl,
  resolveDeparturePrice,
  selectNextDeparture,
  selectPrimaryDestination,
  sortTripsForNextDeparture,
  toDateOnly,
} from './public-trips.logic.js';

describe('pickCoverImageUrl', () => {
  it('returns null when the trip has no images', () => {
    expect(pickCoverImageUrl([])).toBeNull();
  });

  it('returns the url of the image with the lowest sort order', () => {
    const images = [
      { url: 'https://cdn.example.com/b.jpg', sortOrder: 2 },
      { url: 'https://cdn.example.com/a.jpg', sortOrder: 1 },
    ];

    expect(pickCoverImageUrl(images)).toBe('https://cdn.example.com/a.jpg');
  });

  it('keeps the first image when two images share the lowest sort order', () => {
    const images = [
      { url: 'https://cdn.example.com/first.jpg', sortOrder: 0 },
      { url: 'https://cdn.example.com/second.jpg', sortOrder: 0 },
    ];

    expect(pickCoverImageUrl(images)).toBe('https://cdn.example.com/first.jpg');
  });
});

describe('resolveDeparturePrice', () => {
  it('returns null when the trip price is hidden', () => {
    expect(
      resolveDeparturePrice({ isPricePublic: false, defaultPrice: 50_000, priceOverride: 45_000 }),
    ).toBeNull();
  });

  it('uses the departure override when the price is public', () => {
    expect(
      resolveDeparturePrice({ isPricePublic: true, defaultPrice: 50_000, priceOverride: 45_000 }),
    ).toBe(45_000);
  });

  it('falls back to the default price when the departure has no override', () => {
    expect(
      resolveDeparturePrice({ isPricePublic: true, defaultPrice: 50_000, priceOverride: null }),
    ).toBe(50_000);
  });
});

describe('calculateStartingPrice', () => {
  it('returns null when the trip price is hidden', () => {
    expect(
      calculateStartingPrice({
        isPricePublic: false,
        defaultPrice: 50_000,
        departureOverrides: [45_000],
      }),
    ).toBeNull();
  });

  it('returns the default price when there are no departures', () => {
    expect(
      calculateStartingPrice({
        isPricePublic: true,
        defaultPrice: 50_000,
        departureOverrides: [],
      }),
    ).toBe(50_000);
  });

  it('returns the lowest of the default price and the departure overrides', () => {
    expect(
      calculateStartingPrice({
        isPricePublic: true,
        defaultPrice: 50_000,
        departureOverrides: [55_000, 45_000, null],
      }),
    ).toBe(45_000);
  });

  it('keeps the default price when every override is higher', () => {
    expect(
      calculateStartingPrice({
        isPricePublic: true,
        defaultPrice: 50_000,
        departureOverrides: [60_000, 70_000],
      }),
    ).toBe(50_000);
  });
});

describe('toDateOnly', () => {
  it('formats a departure date as a plain calendar date', () => {
    expect(toDateOnly(new Date('2027-03-15T00:00:00.000Z'))).toBe('2027-03-15');
  });
});

function destinationLink(
  overrides: Partial<{
    name: string;
    slug: string;
    region: string;
    sortOrder: number;
    isPublished: boolean;
    deletedAt: Date | null;
  }> = {},
) {
  return {
    destination: {
      name: 'Hunza Valley',
      slug: 'hunza-valley',
      region: 'gilgit_baltistan',
      sortOrder: 0,
      isPublished: true,
      deletedAt: null,
      ...overrides,
    },
  };
}

describe('selectPrimaryDestination', () => {
  it('returns null when the trip has no linked destinations', () => {
    expect(selectPrimaryDestination([])).toBeNull();
  });

  it('picks the first published destination by sort order then name', () => {
    const links = [
      destinationLink({ name: 'Skardu', slug: 'skardu', sortOrder: 2 }),
      destinationLink({ name: 'Zebra', slug: 'zebra', sortOrder: 1 }),
      destinationLink({ name: 'Alpha', slug: 'alpha', sortOrder: 1 }),
      destinationLink({ name: 'First', slug: 'first', sortOrder: 0 }),
    ];

    expect(selectPrimaryDestination(links)).toEqual({
      name: 'First',
      slug: 'first',
      region: 'gilgit_baltistan',
    });
  });

  it('skips unpublished and archived destinations', () => {
    const links = [
      destinationLink({ name: 'Draft', slug: 'draft', sortOrder: 0, isPublished: false }),
      destinationLink({
        name: 'Archived',
        slug: 'archived',
        sortOrder: 0,
        deletedAt: new Date('2026-01-01T00:00:00.000Z'),
      }),
      destinationLink({ name: 'Live', slug: 'live', sortOrder: 5 }),
    ];

    expect(selectPrimaryDestination(links)).toEqual({
      name: 'Live',
      slug: 'live',
      region: 'gilgit_baltistan',
    });
  });

  it('returns null when every linked destination is hidden', () => {
    const links = [
      destinationLink({ name: 'Draft', slug: 'draft', isPublished: false }),
      destinationLink({
        name: 'Archived',
        slug: 'archived',
        deletedAt: new Date('2026-01-01T00:00:00.000Z'),
      }),
    ];

    expect(selectPrimaryDestination(links)).toBeNull();
  });
});

function departure(
  overrides: Partial<{
    startDate: Date;
    status: string;
    priceOverride: number | null;
  }> = {},
) {
  return {
    startDate: new Date('2026-12-03T00:00:00.000Z'),
    status: 'scheduled',
    priceOverride: null,
    ...overrides,
  };
}

describe('selectNextDeparture', () => {
  const input = {
    isPricePublic: true,
    defaultPrice: 50_000,
    today: '2026-11-08',
    departures: [] as ReturnType<typeof departure>[],
  };

  it('returns null when the trip has no departures', () => {
    expect(selectNextDeparture(input)).toBeNull();
  });

  it('picks the earliest future scheduled departure', () => {
    const result = selectNextDeparture({
      ...input,
      departures: [
        departure({ startDate: new Date('2026-12-05T00:00:00.000Z') }),
        departure({ startDate: new Date('2026-12-03T00:00:00.000Z') }),
        departure({ startDate: new Date('2026-12-04T00:00:00.000Z') }),
      ],
    });

    expect(result).toEqual({ startDate: '2026-12-03', price: 50_000 });
  });

  it('ignores cancelled, completed and past departures', () => {
    const result = selectNextDeparture({
      ...input,
      departures: [
        departure({ startDate: new Date('2026-11-01T00:00:00.000Z') }),
        departure({ startDate: new Date('2026-12-01T00:00:00.000Z'), status: 'cancelled' }),
        departure({ startDate: new Date('2026-12-02T00:00:00.000Z'), status: 'completed' }),
        departure({ startDate: new Date('2026-12-09T00:00:00.000Z') }),
      ],
    });

    expect(result).toEqual({ startDate: '2026-12-09', price: 50_000 });
  });

  it('uses the departure override and falls back to the default price', () => {
    const override = selectNextDeparture({
      ...input,
      departures: [departure({ priceOverride: 45_000 })],
    });
    const fallback = selectNextDeparture({
      ...input,
      departures: [departure({ priceOverride: null })],
    });

    expect(override?.price).toBe(45_000);
    expect(fallback?.price).toBe(50_000);
  });

  it('hides the next departure price when the trip price is not public', () => {
    const result = selectNextDeparture({
      ...input,
      isPricePublic: false,
      departures: [departure({ priceOverride: 45_000 })],
    });

    expect(result).toEqual({ startDate: '2026-12-03', price: null });
  });
});

describe('calculateSavings', () => {
  it('returns null when the trip price is hidden', () => {
    expect(
      calculateSavings({ isPricePublic: false, defaultPrice: 50_000, startingPrice: 45_000 }),
    ).toBeNull();
  });

  it('returns null when the starting price is not lower than the default price', () => {
    expect(
      calculateSavings({ isPricePublic: true, defaultPrice: 50_000, startingPrice: 50_000 }),
    ).toBeNull();
    expect(
      calculateSavings({ isPricePublic: true, defaultPrice: 50_000, startingPrice: 60_000 }),
    ).toBeNull();
    expect(
      calculateSavings({ isPricePublic: true, defaultPrice: 50_000, startingPrice: null }),
    ).toBeNull();
  });

  it('returns the difference when the starting price is lower', () => {
    expect(
      calculateSavings({ isPricePublic: true, defaultPrice: 50_000, startingPrice: 45_000 }),
    ).toBe(5_000);
  });
});

describe('expandTripTypeFilter', () => {
  it('keeps both trips in a scheduled filter', () => {
    expect(expandTripTypeFilter('scheduled')).toEqual(['scheduled', 'both']);
  });

  it('keeps both trips in a flexible filter', () => {
    expect(expandTripTypeFilter('flexible')).toEqual(['flexible', 'both']);
  });

  it('returns only both trips for both', () => {
    expect(expandTripTypeFilter('both')).toEqual(['both']);
  });

  it('adds no filter when the query has no type', () => {
    expect(expandTripTypeFilter(undefined)).toBeUndefined();
  });
});

describe('sortTripsForNextDeparture', () => {
  function trip(title: string, sortOrder: number, departures: Array<ReturnType<typeof departure>>) {
    return { title, sortOrder, departures };
  }

  it('puts trips with a future departure first, earliest departure first', () => {
    const rows = [
      trip('No departure', 0, []),
      trip('Later', 2, [departure({ startDate: new Date('2027-01-10T00:00:00.000Z') })]),
      trip('Sooner', 3, [departure({ startDate: new Date('2026-12-01T00:00:00.000Z') })]),
    ];

    expect(sortTripsForNextDeparture(rows, '2026-11-08').map((row) => row.title)).toEqual([
      'Sooner',
      'Later',
      'No departure',
    ]);
  });

  it('falls back to sort order and title when two trips leave on the same day', () => {
    const rows = [
      trip('Zebra', 1, [departure({ startDate: new Date('2026-12-01T00:00:00.000Z') })]),
      trip('Alpha', 1, [departure({ startDate: new Date('2026-12-01T00:00:00.000Z') })]),
      trip('First', 0, [departure({ startDate: new Date('2026-12-01T00:00:00.000Z') })]),
    ];

    expect(sortTripsForNextDeparture(rows, '2026-11-08').map((row) => row.title)).toEqual([
      'First',
      'Alpha',
      'Zebra',
    ]);
  });

  it('ignores past, cancelled and completed departures and does not mutate the input', () => {
    const rows = [
      trip('Past', 0, [departure({ startDate: new Date('2026-01-01T00:00:00.000Z') })]),
      trip('Cancelled', 1, [
        departure({ startDate: new Date('2026-12-01T00:00:00.000Z'), status: 'cancelled' }),
      ]),
      trip('Hidden departure', 2, []),
    ];

    expect(sortTripsForNextDeparture(rows, '2026-11-08').map((row) => row.title)).toEqual([
      'Past',
      'Cancelled',
      'Hidden departure',
    ]);
    expect(rows.map((row) => row.title)).toEqual(['Past', 'Cancelled', 'Hidden departure']);
  });
});
