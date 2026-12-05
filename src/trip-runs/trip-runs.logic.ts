import { itineraryDates } from '../itineraries/itinerary-dates.logic.js';

/**
 * M6-01: the rules of a trip run. Pure: no Nest, no Prisma, no clock.
 * Dates are `YYYY-MM-DD` Pakistan calendar days.
 */

export const TRIP_RUN_STATUSES = ['planned', 'ongoing', 'completed', 'cancelled'] as const;
export type TripRunStatusValue = (typeof TRIP_RUN_STATUSES)[number];

export const TITLE_MIN = 3;
export const TITLE_MAX = 120;
export const CUSTOMER_NAME_MIN = 2;
export const CUSTOMER_NAME_MAX = 120;
export const PEOPLE_MIN = 1;
export const PEOPLE_MAX = 500;
export const NOTES_MAX = 1000;

export const TRIP_RUN_NOT_FOUND_MESSAGE = 'Trip run not found';
export const DEPARTURE_NOT_FOUND_MESSAGE = 'Departure not found';
export const QUOTATION_NOT_ACCEPTED_MESSAGE = 'Only an accepted quotation can start a trip run';
export const QUOTATION_HAS_RUN_MESSAGE = 'This quotation already has a trip run';
export const DEPARTURE_HAS_RUN_MESSAGE = 'This departure already has a trip run';
export const DEPARTURE_CANCELLED_MESSAGE = 'This departure is cancelled';
export const ONE_SOURCE_MESSAGE = 'Send a quotation or a departure, not both';
export const END_BEFORE_START_MESSAGE = 'The end date must be on or after the start date';
export const NOTHING_TO_CHANGE_MESSAGE = 'Send at least one field to change';

export interface FieldIssue {
  field: string;
  message: string;
}

/** The fields every run has, whatever it started from. */
export interface TripRunFields {
  title: string;
  startDate: string;
  endDate: string;
  customerName: string;
  peopleCount: number;
}

/** The trip's length and day numbers (Day 0 when it starts the night before, M3-10). */
export interface TripShape {
  title: string;
  durationDays: number;
  dayNumbers: readonly number[];
}

/** What a quotation or departure fills in; `trip` gives the end date for any start date. */
export interface SourceDefaults {
  fields: Partial<TripRunFields>;
  trip: TripShape | null;
}

export const NO_SOURCE: SourceDefaults = { fields: {}, trip: null };

/** AC-4: the trip's last day when it starts on `startDate` (the M3-10 AC-8 rule). */
export function tripEndDate(startDate: string, trip: TripShape): string {
  return itineraryDates(startDate, trip.durationDays, trip.dayNumbers).endDate ?? startDate;
}

/** AC-2: an accepted quotation, with its first trip line if it has one. */
export function quotationDefaults(input: {
  number: string;
  travelStartDate: string | null;
  leadName: string;
  leadPeople: number;
  tripLine: { trip: TripShape; people: number } | null;
}): SourceDefaults {
  const line = input.tripLine;
  const people = line === null ? input.leadPeople : line.people;
  const fields: Partial<TripRunFields> = {
    title: line === null ? input.number : line.trip.title,
    customerName: input.leadName,
    ...(people >= PEOPLE_MIN ? { peopleCount: people } : {}),
    ...(input.travelStartDate === null ? {} : { startDate: input.travelStartDate }),
  };
  return { fields, trip: line === null ? null : line.trip };
}

/** AC-3: a departure gives the trip, its title and dates; people are the seats taken. */
export function departureDefaults(input: {
  startDate: string;
  seatsTaken: number;
  trip: TripShape;
}): SourceDefaults {
  return {
    fields: {
      title: input.trip.title,
      startDate: input.startDate,
      ...(input.seatsTaken >= PEOPLE_MIN ? { peopleCount: input.seatsTaken } : {}),
    },
    trip: input.trip,
  };
}

/** `null` when the end date is fine, otherwise the field error. */
export function checkDates(startDate: string, endDate: string): FieldIssue | null {
  return endDate < startDate ? { field: 'endDate', message: END_BEFORE_START_MESSAGE } : null;
}

const REQUIRED: ReadonlyArray<keyof TripRunFields> = [
  'title',
  'startDate',
  'endDate',
  'customerName',
  'peopleCount',
];

/**
 * AC-1 to AC-3: what was sent wins over the source; a missing end date follows
 * the trip from the chosen start date. Every field must end up set.
 */
export function resolveTripRunFields(
  sent: Partial<TripRunFields>,
  source: SourceDefaults,
): { ok: true; fields: TripRunFields } | { ok: false; issue: FieldIssue } {
  const merged: Partial<TripRunFields> = { ...source.fields };
  for (const key of REQUIRED) {
    if (sent[key] !== undefined) {
      Object.assign(merged, { [key]: sent[key] });
    }
  }
  if (sent.endDate === undefined && merged.startDate !== undefined && source.trip !== null) {
    merged.endDate = tripEndDate(merged.startDate, source.trip);
  }
  const missing = REQUIRED.find((key) => merged[key] === undefined);
  if (missing !== undefined) {
    return { ok: false, issue: { field: missing, message: `${missing} is required` } };
  }
  const fields = merged as TripRunFields;
  const issue = checkDates(fields.startDate, fields.endDate);
  return issue === null ? { ok: true, fields } : { ok: false, issue };
}

/** AC-7 (Q4 A): forward only; completed and cancelled are final. */
const ALLOWED: Record<TripRunStatusValue, readonly TripRunStatusValue[]> = {
  planned: ['ongoing', 'cancelled'],
  ongoing: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

/** `null` when allowed (keeping the same status is allowed), otherwise the `409` message. */
export function checkStatusChange(
  current: TripRunStatusValue,
  target: TripRunStatusValue,
): string | null {
  if (current === target || ALLOWED[current].includes(target)) {
    return null;
  }
  return `A trip run that is ${current} cannot become ${target}`;
}
