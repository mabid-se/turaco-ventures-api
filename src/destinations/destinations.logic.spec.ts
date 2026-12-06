import { describe, expect, it } from 'vitest';
import type { DestinationWriteResult } from './destination.types.js';
import { buildCreateDestinationData, buildUpdateDestinationData } from './destinations.logic.js';

const GOOD = {
  name: 'Hunza Valley',
  region: 'gilgit_baltistan',
  summary: 'Mountain views',
  description: 'A longer description',
};

function issueFields(result: DestinationWriteResult<unknown>): string[] {
  return result.ok ? [] : result.issues.map((issue) => issue.field);
}

describe('destination write rules', () => {
  it('refuses a create without the required fields', () => {
    const result = buildCreateDestinationData({ name: 'Hunza' });
    expect(result.ok).toBe(false);
    expect(issueFields(result)).toEqual(['region', 'summary', 'description']);
  });

  it('trims required text and applies the documented defaults', () => {
    const result = buildCreateDestinationData({
      ...GOOD,
      name: '  Hunza Valley ',
      summary: ' Views ',
    });
    expect(result).toMatchObject({
      ok: true,
      data: {
        name: 'Hunza Valley',
        summary: 'Views',
        seasonMonths: Array.from({ length: 12 }, () => 'possible'),
        travelTips: [],
        isFeatured: false,
        isPublished: false,
        sortOrder: 0,
        latitude: null,
        longitude: null,
      },
    });
  });

  it('refuses season months that are not twelve known values', () => {
    for (const seasonMonths of [
      Array(11).fill('possible'),
      [...Array(11).fill('possible'), 'summer'],
    ]) {
      const result = buildCreateDestinationData({ ...GOOD, seasonMonths });
      expect(result.ok).toBe(false);
      expect(issueFields(result)[0]).toBe('seasonMonths');
    }
  });

  it('refuses too many, empty or overlong travel tips', () => {
    for (const travelTips of [Array(21).fill('tip'), ['  '], ['x'.repeat(201)]]) {
      const result = buildCreateDestinationData({ ...GOOD, travelTips });
      expect(result.ok).toBe(false);
      expect(issueFields(result).some((field) => field.startsWith('travelTips'))).toBe(true);
    }
  });

  it('refuses one coordinate without the other or an out-of-range value', () => {
    for (const [coordinates, field] of [
      [{ latitude: 30 }, 'coordinates'],
      [{ latitude: 91, longitude: 70 }, 'latitude'],
      [{ latitude: 30, longitude: -181 }, 'longitude'],
    ] as const) {
      const result = buildCreateDestinationData({ ...GOOD, ...coordinates });
      expect(result.ok).toBe(false);
      expect(issueFields(result)[0]).toBe(field);
    }
  });

  it('builds update data from sent fields and clears coordinates and tips', () => {
    expect(buildUpdateDestinationData({ latitude: null, longitude: null, travelTips: [] })).toEqual(
      {
        ok: true,
        data: { latitude: null, longitude: null, travelTips: [] },
      },
    );
  });

  it('refuses clearing required fields and an empty update body', () => {
    expect(buildUpdateDestinationData({ summary: '  ' })).toMatchObject({ ok: false });
    expect(buildUpdateDestinationData({})).toMatchObject({
      ok: false,
      issues: [{ field: 'body', message: 'Send at least one field to change' }],
    });
  });

  it('adds best_season whenever season months change', () => {
    const seasonMonths = [
      'closed',
      'closed',
      'possible',
      'best',
      'best',
      'best',
      'best',
      'best',
      'best',
      'possible',
      'possible',
      'closed',
    ];
    expect(buildUpdateDestinationData({ seasonMonths })).toMatchObject({
      ok: true,
      data: { bestSeason: 'Apr–Sep' },
    });
  });

  it('uses a sent slug, or makes one from the name', () => {
    expect(buildCreateDestinationData({ ...GOOD, slug: 'hunza' })).toMatchObject({
      ok: true,
      data: { slug: 'hunza' },
    });
    expect(buildCreateDestinationData({ ...GOOD })).toMatchObject({
      ok: true,
      data: { slug: 'hunza-valley' },
    });
    expect(issueFields(buildCreateDestinationData({ ...GOOD, slug: 'Hunza Valley' }))).toEqual([
      'slug',
    ]);
    expect(buildCreateDestinationData({ ...GOOD, name: '!!!' })).toEqual({
      ok: false,
      issues: [{ field: 'name', message: 'Add a slug: this name has no letters or numbers' }],
    });
  });

  it('updates every optional field that is sent', () => {
    expect(
      buildUpdateDestinationData({
        region: 'punjab',
        slug: 'lahore-fort',
        latitude: 31.58,
        longitude: 74.31,
        isFeatured: true,
        isPublished: false,
        sortOrder: 3,
      }),
    ).toEqual({
      ok: true,
      data: {
        region: 'punjab',
        slug: 'lahore-fort',
        latitude: 31.58,
        longitude: 74.31,
        isFeatured: true,
        isPublished: false,
        sortOrder: 3,
      },
    });
  });

  it('refuses each invalid optional field on update', () => {
    expect(
      issueFields(
        buildUpdateDestinationData({
          region: 'sindh',
          slug: 'Bad Slug',
          seasonMonths: ['best'],
          latitude: 91,
          longitude: 74,
          isFeatured: null,
          sortOrder: -1,
        }),
      ),
    ).toEqual(['region', 'slug', 'seasonMonths', 'latitude', 'isFeatured', 'sortOrder']);
  });
});
