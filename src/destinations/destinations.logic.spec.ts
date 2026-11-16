import { describe, expect, it } from 'vitest';
import { describeDestinationChange } from './destination-audit.logic.js';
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

  it('lists changed field names only, never values', () => {
    expect(
      describeDestinationChange(
        { name: 'Hunza', region: 'punjab', summary: 'old' },
        { name: 'Hunza Valley', region: 'gilgit_baltistan', summary: 'new' },
      ),
    ).toEqual(['name', 'region', 'summary']);
  });
});
