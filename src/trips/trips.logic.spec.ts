import { describe, expect, it } from 'vitest';
import {
  buildCreateTripData,
  buildUpdateTripData,
  CUSTOM_CATEGORY_MESSAGE,
  nextDepartureDate,
  NO_CHANGES_MESSAGE,
  REPEATED_CITY_MESSAGE,
  type TripCreateInput,
} from './trips.logic.js';

describe('M3-10 next departure date (AC-1, AC-2, AC-3)', () => {
  const TODAY = '2027-05-06';
  const departure = (date: string, status = 'scheduled') => ({
    startDate: new Date(`${date}T00:00:00.000Z`),
    status,
    priceOverride: null,
  });

  it('AC-1 picks the earliest upcoming scheduled departure, in any order', () => {
    const departures = [departure('2027-06-03'), departure('2027-05-20')];
    expect(nextDepartureDate(departures, '2027-05-01')).toBe('2027-05-20');
  });

  it('AC-2 skips cancelled, completed and past departures; none gives null', () => {
    const departures = [
      departure('2027-05-10', 'cancelled'),
      departure('2027-05-11', 'completed'),
      departure('2027-05-05'),
    ];
    expect(nextDepartureDate(departures, TODAY)).toBeNull();
    expect(nextDepartureDate([], TODAY)).toBeNull();
  });

  it('AC-3 a departure dated today still counts', () => {
    expect(nextDepartureDate([departure(TODAY), departure('2027-05-07')], TODAY)).toBe(TODAY);
  });
});

const BASE: TripCreateInput = {
  title: '  Skardu & Deosai  ',
  categories: ['friends_and_solo', 'students'],
  type: 'scheduled',
  durationDays: 6,
  departureCities: [' Lahore ', 'Islamabad'],
  description: ' Six days in Baltistan ',
  basePrice: 95_000,
  destinationIds: ['dest-1'],
};

describe('trip create rules', () => {
  it('trims text, makes the slug from the title and applies the documented defaults', () => {
    expect(buildCreateTripData(BASE)).toEqual({
      ok: true,
      slugGenerated: true,
      destinationIds: ['dest-1'],
      data: {
        title: 'Skardu & Deosai',
        slug: 'skardu-deosai',
        categories: ['friends_and_solo', 'students'],
        type: 'scheduled',
        durationDays: 6,
        departureCities: ['Lahore', 'Islamabad'],
        description: 'Six days in Baltistan',
        basePrice: 95_000,
        scheduleLabel: null,
        bestSeason: null,
        cardNote: null,
        highlights: [],
        isPublished: false,
        isFeatured: false,
        isPricePublic: false,
        sortOrder: 0,
      },
    });
  });

  it('keeps an explicit valid slug and refuses a bad one or a title with no letters', () => {
    expect(buildCreateTripData({ ...BASE, slug: 'my-trip' })).toMatchObject({
      ok: true,
      slugGenerated: false,
      data: { slug: 'my-trip' },
    });
    expect(buildCreateTripData({ ...BASE, slug: 'My Trip' })).toEqual({
      ok: false,
      issues: [{ field: 'slug', message: 'Use lowercase letters, numbers and single hyphens' }],
    });
    expect(buildCreateTripData({ ...BASE, title: '!!!' })).toEqual({
      ok: false,
      issues: [{ field: 'title', message: 'Add a slug: this title has no letters or numbers' }],
    });
  });

  it('refuses the custom category and a departure city listed twice in any case', () => {
    expect(buildCreateTripData({ ...BASE, categories: ['families', 'custom'] })).toEqual({
      ok: false,
      issues: [{ field: 'categories', message: CUSTOM_CATEGORY_MESSAGE }],
    });
    expect(
      buildCreateTripData({ ...BASE, departureCities: ['Lahore', ' lahore ', 'Islamabad'] }),
    ).toEqual({
      ok: false,
      issues: [{ field: 'departureCities', message: REPEATED_CITY_MESSAGE }],
    });
    expect(CUSTOM_CATEGORY_MESSAGE).toBe('A listed trip cannot be custom');
    expect(REPEATED_CITY_MESSAGE).toBe('List each departure city once');
  });
});

describe('trip update rules', () => {
  it('keeps only the sent fields, lets null and [] clear, and splits out the destinations', () => {
    expect(
      buildUpdateTripData({
        title: ' New title ',
        scheduleLabel: null,
        highlights: [],
        departureCities: [' Multan '],
        destinationIds: ['dest-2'],
        cardNote: undefined,
      }),
    ).toEqual({
      ok: true,
      data: {
        title: 'New title',
        scheduleLabel: null,
        highlights: [],
        departureCities: ['Multan'],
      },
      destinationIds: ['dest-2'],
      fields: ['title', 'departureCities', 'scheduleLabel', 'highlights', 'destinationIds'],
    });
  });

  it('checks the slug, categories and cities only when they are sent', () => {
    expect(buildUpdateTripData({ isPublished: true })).toMatchObject({ ok: true });
    expect(buildUpdateTripData({ slug: 'bad slug' })).toMatchObject({
      ok: false,
      issues: [{ field: 'slug' }],
    });
    expect(buildUpdateTripData({ categories: ['custom'] })).toMatchObject({
      ok: false,
      issues: [{ field: 'categories' }],
    });
    expect(buildUpdateTripData({ departureCities: ['Gilgit', 'GILGIT'] })).toMatchObject({
      ok: false,
      issues: [{ field: 'departureCities' }],
    });
  });

  it('refuses an update that sends nothing', () => {
    expect(buildUpdateTripData({})).toEqual({ ok: false, message: NO_CHANGES_MESSAGE });
    expect(NO_CHANGES_MESSAGE).toBe('Send at least one field to change');
  });
});
