/**
 * Pure rules for a trip's itinerary, inclusions and departures (M3-06). No
 * Nest, no Prisma and no I/O. The DTOs already checked types and lengths; this
 * file adds the rules that need the whole list, the trip or today's date.
 */

import { isCalendarDate, RATE_DATE_FORMAT_MESSAGE } from '../common/rates/rate-periods.logic.js';
import { NO_CHANGES_MESSAGE, type FieldIssue, type TripTypeValue } from './trips.logic.js';

export const DEPARTURE_NOT_FOUND_MESSAGE = 'Departure not found';
export const STOP_TIME_MESSAGE = 'Use a time like 09:30';
export const REPEATED_INCLUSION_MESSAGE = 'List each line once';
export const PAST_DATE_MESSAGE = 'Choose today or a later date';
export const FLEXIBLE_DEPARTURE_MESSAGE = 'A flexible trip has no fixed departures';
export const SEATS_MESSAGE = 'Seats taken cannot be more than seats total';
export const SAME_DATE_MESSAGE = 'This trip already has a departure on this date';

/** Same values as the Prisma enums, kept here so this file stays Prisma-free. */
export const TRIP_MEALS = ['breakfast', 'lunch', 'dinner'] as const;
export const INCLUSION_KINDS = ['included', 'excluded'] as const;
export const DEPARTURE_STATUSES = ['scheduled', 'cancelled', 'completed'] as const;
export type TripMealValue = (typeof TRIP_MEALS)[number];
export type InclusionKindValue = (typeof INCLUSION_KINDS)[number];
export type DepartureStatusValue = (typeof DEPARTURE_STATUSES)[number];

/** `HH:mm` from 00:00 to 23:59, Pakistan local time. */
export const STOP_TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isStopTime(value: string): boolean {
  return STOP_TIME_PATTERN.test(value);
}

export type DayInput = {
  title: string;
  details: string;
  meals?: TripMealValue[];
  overnightPlace?: string | null;
  travelTime?: string | null;
  stops?: Array<{ time: string; label: string }>;
};

export type ItineraryDay = {
  dayNumber: number;
  title: string;
  details: string;
  meals: TripMealValue[];
  overnightPlace: string | null;
  travelTime: string | null;
  stops: Array<{ sortOrder: number; time: string; label: string }>;
};

type Refused = { ok: false; issues: FieldIssue[] };

export function dayCountMessage(durationDays: number, startsNightBefore = false): string {
  const start = startsNightBefore ? 'Add Day 0 and one day' : 'Add one day';
  return durationDays === 1
    ? `${start} for the trip's 1 day`
    : `${start} for each of the trip's ${String(durationDays)} days`;
}

/** M3-10: a trip starts the night before when its first saved day is Day 0. */
export function startsAtDayZero(dayNumbers: readonly number[]): boolean {
  return dayNumbers[0] === 0;
}

/**
 * Days are numbered in the order sent; a non-empty list matches the trip length (M3-06 Q1 A).
 * M3-10: Day 0 (the night before) is not counted in `durationDays`, so it adds one day.
 */
export function buildItinerary(
  days: readonly DayInput[],
  durationDays: number,
  startsNightBefore = false,
): { ok: true; days: ItineraryDay[]; stopCount: number } | Refused {
  const firstDay = startsNightBefore ? 0 : 1;
  if (days.length > 0 && days.length !== durationDays + 1 - firstDay) {
    const message = dayCountMessage(durationDays, startsNightBefore);
    return { ok: false, issues: [{ field: 'days', message }] };
  }
  const built = days.map((input, index) => ({
    dayNumber: index + firstDay,
    title: input.title.trim(),
    details: input.details.trim(),
    meals: [...(input.meals ?? [])],
    overnightPlace: input.overnightPlace ?? null,
    travelTime: input.travelTime ?? null,
    stops: (input.stops ?? []).map((stop, sortOrder) => ({
      sortOrder,
      time: stop.time,
      label: stop.label.trim(),
    })),
  }));
  const stopCount = built.reduce((sum, row) => sum + row.stops.length, 0);
  return { ok: true, days: built, stopCount };
}

/** One ordered list for both kinds; the same text twice in one kind (any case) is refused. */
export function buildInclusions(
  items: ReadonlyArray<{ kind: InclusionKindValue; text: string }>,
):
  | { ok: true; rows: Array<{ kind: InclusionKindValue; text: string; sortOrder: number }> }
  | Refused {
  const rows = items.map((item, sortOrder) => ({
    kind: item.kind,
    text: item.text.trim(),
    sortOrder,
  }));
  const keys = rows.map((row) => `${row.kind}:${row.text.toLowerCase()}`);
  if (new Set(keys).size !== keys.length)
    return { ok: false, issues: [{ field: 'inclusions', message: REPEATED_INCLUSION_MESSAGE }] };
  return { ok: true, rows };
}

/** A real day, today or later on the Pakistan calendar (Q3 A). Dates compare as text. */
export function checkDepartureDate(startDate: string, today: string): FieldIssue | null {
  if (!isCalendarDate(startDate)) return { field: 'startDate', message: RATE_DATE_FORMAT_MESSAGE };
  return startDate < today ? { field: 'startDate', message: PAST_DATE_MESSAGE } : null;
}

export function checkSeats(seatsTotal: number, seatsTaken: number): FieldIssue | null {
  return seatsTaken > seatsTotal ? { field: 'seatsTaken', message: SEATS_MESSAGE } : null;
}

function collect(...found: Array<FieldIssue | null>): FieldIssue[] {
  return found.filter((issue): issue is FieldIssue => issue !== null);
}

export type DepartureCreateInput = {
  startDate: string;
  seatsTotal: number;
  seatsTaken?: number;
  priceOverride?: number | null;
};

/** A new departure starts `scheduled`, with 0 seats taken and no price override unless sent. */
export function planDepartureCreate(
  input: DepartureCreateInput,
  context: { today: string; tripType: TripTypeValue },
):
  | {
      ok: true;
      data: {
        startDate: string;
        seatsTotal: number;
        seatsTaken: number;
        priceOverride: number | null;
      };
    }
  | Refused
  | { ok: false; message: string } {
  if (context.tripType === 'flexible') return { ok: false, message: FLEXIBLE_DEPARTURE_MESSAGE };
  const seatsTaken = input.seatsTaken ?? 0;
  const issues = collect(
    checkDepartureDate(input.startDate, context.today),
    checkSeats(input.seatsTotal, seatsTaken),
  );
  if (issues.length > 0) return { ok: false, issues };
  return {
    ok: true,
    data: {
      startDate: input.startDate,
      seatsTotal: input.seatsTotal,
      seatsTaken,
      priceOverride: input.priceOverride ?? null,
    },
  };
}

export type DepartureState = {
  startDate: string;
  seatsTotal: number;
  seatsTaken: number;
  status: DepartureStatusValue;
};

export type DepartureChange = {
  startDate?: string;
  seatsTotal?: number;
  seatsTaken?: number;
  priceOverride?: number | null;
  status?: DepartureStatusValue;
};

/** The PATCH fields in a fixed order, so log lines list them the same way every time. */
const DEPARTURE_FIELDS = [
  'startDate',
  'seatsTotal',
  'seatsTaken',
  'priceOverride',
  'status',
] as const;

export type DepartureUpdatePlan = {
  ok: true;
  data: DepartureChange;
  fields: string[];
  /** True when the result could clash with another departure on the same date. */
  checkSameDate: boolean;
  startDate: string;
};

/**
 * Merges a PATCH into the saved departure. A date that is sent but unchanged
 * is not checked again, so a past departure can still be marked completed.
 */
export function planDepartureUpdate(
  current: DepartureState,
  change: DepartureChange,
  today: string,
): DepartureUpdatePlan | Refused | { ok: false; message: string } {
  const data = pickSent(change);
  const fields = Object.keys(data);
  if (fields.length === 0) return { ok: false, message: NO_CHANGES_MESSAGE };
  const merged: DepartureState = { ...current, ...data };
  const dateChanged = merged.startDate !== current.startDate;
  const issues = collect(
    dateChanged ? checkDepartureDate(merged.startDate, today) : null,
    checkSeats(merged.seatsTotal, merged.seatsTaken),
  );
  if (issues.length > 0) return { ok: false, issues };
  const revived = current.status === 'cancelled' && merged.status !== 'cancelled';
  const checkSameDate = merged.status !== 'cancelled' && (dateChanged || revived);
  return { ok: true, data, fields, checkSameDate, startDate: merged.startDate };
}

/** Only the fields really sent (`undefined` means "not sent"; `null` clears the price). */
function pickSent(change: DepartureChange): DepartureChange {
  const data: DepartureChange = {};
  for (const key of DEPARTURE_FIELDS) {
    if (change[key] !== undefined) Object.assign(data, { [key]: change[key] });
  }
  return data;
}
