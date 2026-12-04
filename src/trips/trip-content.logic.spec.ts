import { describe, expect, it } from 'vitest';
import {
  buildInclusions,
  buildItinerary,
  dayCountMessage,
  FLEXIBLE_DEPARTURE_MESSAGE,
  isStopTime,
  PAST_DATE_MESSAGE,
  planDepartureCreate,
  planDepartureUpdate,
  REPEATED_INCLUSION_MESSAGE,
  SEATS_MESSAGE,
  startsAtDayZero,
  type DepartureState,
} from './trip-content.logic.js';

const TODAY = '2026-11-26';

function day(title: string, stops: Array<{ time: string; label: string }> = []) {
  return { title, details: `${title} details`, stops };
}

describe('itinerary rules (AC-2, AC-3)', () => {
  it('numbers days in the order sent and keeps each stop order', () => {
    const result = buildItinerary(
      [
        day('Arrive', [
          { time: '18:00', label: 'Hotel check-in' },
          { time: '07:30', label: 'Pickup in Islamabad' },
        ]),
        { ...day('Lake day'), meals: ['breakfast', 'dinner'], overnightPlace: 'Naran' },
      ],
      2,
    );
    expect(result).toEqual({
      ok: true,
      stopCount: 2,
      days: [
        {
          dayNumber: 1,
          title: 'Arrive',
          details: 'Arrive details',
          meals: [],
          overnightPlace: null,
          travelTime: null,
          stops: [
            { sortOrder: 0, time: '18:00', label: 'Hotel check-in' },
            { sortOrder: 1, time: '07:30', label: 'Pickup in Islamabad' },
          ],
        },
        {
          dayNumber: 2,
          title: 'Lake day',
          details: 'Lake day details',
          meals: ['breakfast', 'dinner'],
          overnightPlace: 'Naran',
          travelTime: null,
          stops: [],
        },
      ],
    });
  });

  it('accepts an empty list, which clears the itinerary', () => {
    expect(buildItinerary([], 4)).toEqual({ ok: true, days: [], stopCount: 0 });
  });

  it('refuses a list that is not exactly the trip length (Q1 A)', () => {
    for (const count of [3, 5]) {
      const days = Array.from({ length: count }, (_, index) => day(`Day ${String(index)}`));
      expect(buildItinerary(days, 4)).toEqual({
        ok: false,
        issues: [{ field: 'days', message: dayCountMessage(4) }],
      });
    }
    expect(dayCountMessage(5)).toBe("Add one day for each of the trip's 5 days");
    expect(dayCountMessage(1)).toBe("Add one day for the trip's 1 day");
  });
});

describe('M3-10 Day 0 (AC-4, AC-5, AC-6, AC-9)', () => {
  const days = (count: number) =>
    Array.from({ length: count }, (_, index) => day(`Day ${String(index)}`));

  it('AC-4 numbers from Day 0 and expects one more day than the trip length', () => {
    const result = buildItinerary(days(4), 3, true);
    expect(result.ok && result.days.map((row) => row.dayNumber)).toEqual([0, 1, 2, 3]);
  });

  it('AC-5 refuses the trip length alone when Day 0 is on', () => {
    expect(buildItinerary(days(3), 3, true)).toEqual({
      ok: false,
      issues: [{ field: 'days', message: "Add Day 0 and one day for each of the trip's 3 days" }],
    });
    expect(dayCountMessage(1, true)).toBe("Add Day 0 and one day for the trip's 1 day");
  });

  it('AC-6 Day 0 off keeps numbering from Day 1', () => {
    const result = buildItinerary(days(3), 3, false);
    expect(result.ok && result.days.map((row) => row.dayNumber)).toEqual([1, 2, 3]);
  });

  it('AC-9 a 30-day trip takes 31 days with Day 0', () => {
    expect(buildItinerary(days(31), 30, true).ok).toBe(true);
  });

  it('AC-7 a trip starts the night before when its first day is Day 0', () => {
    expect(startsAtDayZero([0, 1, 2])).toBe(true);
    expect(startsAtDayZero([1, 2])).toBe(false);
    expect(startsAtDayZero([])).toBe(false);
  });
});

describe('stop time (AC-4)', () => {
  it('accepts 00:00 to 23:59 and refuses anything else', () => {
    for (const good of ['00:00', '09:30', '23:59']) expect(isStopTime(good)).toBe(true);
    for (const bad of ['24:00', '9:30', '09:60', '09:30:00', 'noon', ''])
      expect(isStopTime(bad)).toBe(false);
  });
});

describe('inclusion rules (AC-5)', () => {
  it('keeps the order sent across both kinds', () => {
    expect(
      buildInclusions([
        { kind: 'included', text: 'Transport' },
        { kind: 'excluded', text: 'Lunch' },
        { kind: 'included', text: 'Lunch' },
      ]),
    ).toEqual({
      ok: true,
      rows: [
        { kind: 'included', text: 'Transport', sortOrder: 0 },
        { kind: 'excluded', text: 'Lunch', sortOrder: 1 },
        { kind: 'included', text: 'Lunch', sortOrder: 2 },
      ],
    });
  });

  it('refuses the same line twice in one kind, in any case', () => {
    expect(
      buildInclusions([
        { kind: 'included', text: 'Hotel stay' },
        { kind: 'included', text: 'HOTEL STAY' },
      ]),
    ).toEqual({
      ok: false,
      issues: [{ field: 'inclusions', message: REPEATED_INCLUSION_MESSAGE }],
    });
  });
});

describe('new departure (AC-6, AC-7, AC-9)', () => {
  const context = { today: TODAY, tripType: 'scheduled' as const };

  it('starts scheduled with no seats taken and no price override', () => {
    expect(planDepartureCreate({ startDate: TODAY, seatsTotal: 20 }, context)).toEqual({
      ok: true,
      data: { startDate: TODAY, seatsTotal: 20, seatsTaken: 0, priceOverride: null },
    });
  });

  it('refuses a past date, a flexible trip and more seats taken than total', () => {
    expect(planDepartureCreate({ startDate: '2026-11-25', seatsTotal: 20 }, context)).toEqual({
      ok: false,
      issues: [{ field: 'startDate', message: PAST_DATE_MESSAGE }],
    });
    expect(
      planDepartureCreate(
        { startDate: TODAY, seatsTotal: 20 },
        { ...context, tripType: 'flexible' },
      ),
    ).toEqual({ ok: false, message: FLEXIBLE_DEPARTURE_MESSAGE });
    expect(
      planDepartureCreate({ startDate: TODAY, seatsTotal: 10, seatsTaken: 11 }, context),
    ).toEqual({ ok: false, issues: [{ field: 'seatsTaken', message: SEATS_MESSAGE }] });
  });

  it('refuses a day that does not exist', () => {
    const result = planDepartureCreate({ startDate: '2027-02-30', seatsTotal: 20 }, context);
    expect(result).toEqual({
      ok: false,
      issues: [{ field: 'startDate', message: 'Use a real date as YYYY-MM-DD' }],
    });
  });

  it('allows a "both" trip', () => {
    const result = planDepartureCreate(
      { startDate: TODAY, seatsTotal: 20 },
      { ...context, tripType: 'both' },
    );
    expect(result.ok).toBe(true);
  });
});

describe('departure update (AC-8, AC-9)', () => {
  const current: DepartureState = {
    startDate: '2026-11-20',
    seatsTotal: 20,
    seatsTaken: 15,
    status: 'scheduled',
  };

  it('needs at least one field', () => {
    expect(planDepartureUpdate(current, {}, TODAY)).toEqual({
      ok: false,
      message: 'Send at least one field to change',
    });
  });

  it('refuses seats above total whichever field changes', () => {
    const issue = { ok: false, issues: [{ field: 'seatsTaken', message: SEATS_MESSAGE }] };
    expect(planDepartureUpdate(current, { seatsTotal: 14 }, TODAY)).toEqual(issue);
    expect(planDepartureUpdate(current, { seatsTaken: 21 }, TODAY)).toEqual(issue);
  });

  it('keeps a past date that is sent unchanged, but refuses moving to a past date', () => {
    expect(
      planDepartureUpdate(current, { startDate: '2026-11-20', status: 'completed' }, TODAY),
    ).toEqual({
      ok: true,
      data: { startDate: '2026-11-20', status: 'completed' },
      fields: ['startDate', 'status'],
      checkSameDate: false,
      startDate: '2026-11-20',
    });
    expect(planDepartureUpdate(current, { startDate: '2026-11-21' }, TODAY)).toEqual({
      ok: false,
      issues: [{ field: 'startDate', message: PAST_DATE_MESSAGE }],
    });
  });

  it('checks the same-date rule on a new date or when a cancelled departure comes back', () => {
    const moved = planDepartureUpdate(current, { startDate: '2026-12-05' }, TODAY);
    expect(moved).toMatchObject({ ok: true, checkSameDate: true, startDate: '2026-12-05' });
    const revived = planDepartureUpdate(
      { ...current, status: 'cancelled' },
      { status: 'scheduled' },
      TODAY,
    );
    expect(revived).toMatchObject({ ok: true, checkSameDate: true, startDate: '2026-11-20' });
    const cancelledMove = planDepartureUpdate(
      current,
      { startDate: '2026-12-05', status: 'cancelled' },
      TODAY,
    );
    expect(cancelledMove).toMatchObject({ ok: true, checkSameDate: false });
  });

  it('clears the price override with null and lists fields in a fixed order', () => {
    expect(
      planDepartureUpdate(current, { status: 'cancelled', priceOverride: null }, TODAY),
    ).toEqual({
      ok: true,
      data: { priceOverride: null, status: 'cancelled' },
      fields: ['priceOverride', 'status'],
      checkSameDate: false,
      startDate: '2026-11-20',
    });
  });
});
