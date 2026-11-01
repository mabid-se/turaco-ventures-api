import { describe, expect, it } from 'vitest';
import {
  calculateStartingPrice,
  pickCoverImageUrl,
  resolveDeparturePrice,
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
