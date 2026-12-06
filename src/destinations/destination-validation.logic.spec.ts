import type { DestinationFieldIssue } from './destination.types.js';
import {
  collectRequired,
  collectValue,
  DESTINATION_SLUG_MESSAGE,
  readBoolean,
  readCoordinates,
  readRegion,
  readRequiredText,
  readSeasonMonths,
  readSlug,
  readSortOrder,
  readTravelTips,
  SEASON_MONTHS_MESSAGE,
} from './destination-validation.logic.js';

/** Field rules of the destination forms (M3), tested on their own (M7-03 AC-4). */

function fails(field: string, message: string) {
  return { ok: false, issue: { field, message } };
}

describe('readRequiredText', () => {
  it('trims, requires a value and keeps the length limit', () => {
    expect(readRequiredText('name', '  Hunza  ')).toEqual({ ok: true, value: 'Hunza' });
    expect(readRequiredText('name', '   ')).toEqual(fails('name', 'name is required'));
    expect(readRequiredText('name', null)).toEqual(fails('name', 'name is required'));
    expect(readRequiredText('name', 'a'.repeat(101))).toEqual(
      fails('name', 'name must be at most 100 characters'),
    );
  });
});

describe('readRegion', () => {
  it('accepts the four regions only', () => {
    expect(readRegion('gilgit_baltistan')).toEqual({ ok: true, value: 'gilgit_baltistan' });
    expect(readRegion('sindh')).toEqual(fails('region', 'Choose a valid region'));
    expect(readRegion(undefined)).toEqual(fails('region', 'Choose a valid region'));
  });
});

describe('readSlug', () => {
  const valid = (slug: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug);

  it('keeps a valid slug and refuses a missing or invalid one', () => {
    expect(readSlug('fairy-meadows', valid)).toEqual({ ok: true, value: 'fairy-meadows' });
    expect(readSlug('Fairy Meadows', valid)).toEqual(fails('slug', DESTINATION_SLUG_MESSAGE));
    expect(readSlug(null, valid)).toEqual(fails('slug', DESTINATION_SLUG_MESSAGE));
    expect(readSlug(undefined, valid)).toEqual(fails('slug', DESTINATION_SLUG_MESSAGE));
  });
});

describe('readSeasonMonths', () => {
  const year = Array.from({ length: 12 }, () => 'best');

  it('needs exactly twelve known states', () => {
    expect(readSeasonMonths(year)).toEqual({ ok: true, value: year });
    expect(readSeasonMonths(year.slice(1))).toEqual(fails('seasonMonths', SEASON_MONTHS_MESSAGE));
    expect(readSeasonMonths([...year.slice(1), 'rainy'])).toEqual(
      fails('seasonMonths', SEASON_MONTHS_MESSAGE),
    );
    expect(readSeasonMonths(null)).toEqual(fails('seasonMonths', SEASON_MONTHS_MESSAGE));
  });
});

describe('readTravelTips', () => {
  it('trims up to 20 tips of 1 to 200 characters', () => {
    expect(readTravelTips([' Carry cash '])).toEqual({ ok: true, value: ['Carry cash'] });
    expect(readTravelTips(undefined)).toEqual(fails('travelTips', 'Send a list of travel tips'));
    expect(readTravelTips(Array.from({ length: 21 }, () => 'tip'))).toEqual(
      fails('travelTips', 'Send no more than 20 travel tips'),
    );
    expect(readTravelTips(['ok', '  '])).toEqual(
      fails('travelTips.1', 'A travel tip cannot be empty'),
    );
    expect(readTravelTips(['t'.repeat(201)])).toEqual(
      fails('travelTips.0', 'A travel tip must be at most 200 characters'),
    );
  });
});

describe('readCoordinates', () => {
  it('accepts both, neither, or refuses one alone', () => {
    expect(readCoordinates({ latitude: 36.3, longitude: 74.6 })).toEqual({
      ok: true,
      value: { latitude: 36.3, longitude: 74.6 },
    });
    expect(readCoordinates({})).toEqual({ ok: true, value: { latitude: null, longitude: null } });
    expect(readCoordinates({ latitude: null, longitude: null })).toEqual({
      ok: true,
      value: { latitude: null, longitude: null },
    });
    expect(readCoordinates({ latitude: 36.3 })).toEqual(
      fails('coordinates', 'Send both latitude and longitude'),
    );
    expect(readCoordinates({ latitude: 36.3, longitude: null })).toEqual(
      fails('coordinates', 'Send both latitude and longitude'),
    );
  });

  it('refuses numbers that are not real or out of range', () => {
    expect(readCoordinates({ latitude: Number.NaN, longitude: 74.6 })).toEqual(
      fails('coordinates', 'Coordinates must be numbers'),
    );
    expect(readCoordinates({ latitude: 91, longitude: 74.6 })).toEqual(
      fails('latitude', 'latitude must be between -90 and 90'),
    );
    expect(readCoordinates({ latitude: 36.3, longitude: -181 })).toEqual(
      fails('longitude', 'longitude must be between -180 and 180'),
    );
  });
});

describe('readSortOrder', () => {
  it('accepts whole numbers from 0 to 9999', () => {
    const message = 'sortOrder must be a whole number from 0 to 9999';
    expect(readSortOrder(0)).toEqual({ ok: true, value: 0 });
    expect(readSortOrder(9999)).toEqual({ ok: true, value: 9999 });
    expect(readSortOrder(null)).toEqual(fails('sortOrder', message));
    expect(readSortOrder(1.5)).toEqual(fails('sortOrder', message));
    expect(readSortOrder(-1)).toEqual(fails('sortOrder', message));
    expect(readSortOrder(10_000)).toEqual(fails('sortOrder', message));
  });
});

describe('readBoolean', () => {
  it('uses the fallback when absent and refuses null', () => {
    expect(readBoolean(undefined, 'isFeatured', false)).toEqual({ ok: true, value: false });
    expect(readBoolean(true, 'isFeatured', false)).toEqual({ ok: true, value: true });
    expect(readBoolean(null, 'isFeatured', false)).toEqual(
      fails('isFeatured', 'isFeatured must be a boolean'),
    );
  });
});

describe('collectValue and collectRequired', () => {
  it('collectValue returns the value, or the fallback and records the issue', () => {
    const issues: DestinationFieldIssue[] = [];

    expect(collectValue({ ok: true, value: 3 }, 0, issues)).toBe(3);
    expect(collectValue(readSortOrder(-1), 0, issues)).toBe(0);
    expect(issues.map((issue) => issue.field)).toEqual(['sortOrder']);
  });

  it('collectRequired reads the four required fields and records every missing one', () => {
    const issues: DestinationFieldIssue[] = [];

    const data = collectRequired({ name: ' Hunza ', region: 'punjab', summary: '' }, issues);

    expect(data).toEqual({ name: 'Hunza', region: 'punjab' });
    expect(issues).toEqual([
      { field: 'summary', message: 'summary is required' },
      { field: 'description', message: 'description is required' },
    ]);
  });
});
