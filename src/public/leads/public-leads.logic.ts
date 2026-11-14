import { formatDate } from '../../common/format/format-date.logic.js';

/**
 * Pure rules for the public quote and contact forms. No Nest and no database:
 * the service passes the already-read inputs in, so every rule here is fast to
 * test and the same answer is used by the HTTP tests.
 */

export type LeadRequestTypeValue = 'trip' | 'hotel' | 'transport' | 'general';

export type LeadDateField = 'travelStartDate' | 'travelEndDate';

export type LeadDateInput = {
  requestType: LeadRequestTypeValue;
  travelStartDate: string | null;
  travelEndDate: string | null;
  /** Today on the Pakistan calendar, as `YYYY-MM-DD`. */
  today: string;
};

export type LeadDateResult =
  { ok: true; days: number | null } | { ok: false; field: LeadDateField; message: string };

export type LeadHotelItemInput = {
  roomTypeId?: string | null;
  rooms?: number | null;
};

export type LeadVehicleItemInput = {
  vehicles?: number | null;
};

export type LeadRulesInput = {
  requestType: LeadRequestTypeValue;
  tripId: string | null;
  departureId: string | null;
  destinationId: string | null;
  destinationText: string | null;
  travelStartDate: string | null;
  travelEndDate: string | null;
  days: number | null;
  /** Top-level rooms, used only by a hotel request that names no hotel. */
  rooms: number | null;
  hotels: readonly LeadHotelItemInput[];
  vehicles: readonly LeadVehicleItemInput[];
};

export type LeadRuleIssue = {
  field: string;
  message: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function toUtcDay(value: string): number {
  const [year, month, day] = value.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

export function diffInDays(start: string, end: string): number {
  return Math.round((toUtcDay(end) - toUtcDay(start)) / DAY_MS);
}

/** Travel dates: not in the past, end not before start, days derived from them. */
export function validateLeadDates(input: LeadDateInput): LeadDateResult {
  const { requestType, travelStartDate, travelEndDate, today } = input;

  if (travelEndDate !== null && travelStartDate === null) {
    return { ok: false, field: 'travelStartDate', message: 'Add a start date' };
  }

  if (travelStartDate !== null && travelStartDate < today) {
    return {
      ok: false,
      field: 'travelStartDate',
      message: 'Travel start date cannot be in the past',
    };
  }

  if (travelStartDate === null || travelEndDate === null) {
    return { ok: true, days: null };
  }

  if (travelEndDate < travelStartDate) {
    return {
      ok: false,
      field: 'travelEndDate',
      message: 'Travel end date cannot be before the start date',
    };
  }

  const days = diffInDays(travelStartDate, travelEndDate);
  if (requestType === 'hotel' && days < 1) {
    return {
      ok: false,
      field: 'travelEndDate',
      message: 'Check-out date must be after check-in date',
    };
  }

  return { ok: true, days };
}

function validateTripRules(input: LeadRulesInput): LeadRuleIssue[] {
  const issues: LeadRuleIssue[] = [];
  const hasDestination =
    input.tripId !== null || input.destinationId !== null || input.destinationText !== null;

  if (!hasDestination) {
    issues.push({ field: 'tripId', message: 'Choose a trip or destination' });
  }
  if (input.departureId !== null && input.tripId === null) {
    issues.push({ field: 'departureId', message: 'A departure needs a trip' });
  }
  if (input.days === null && (input.travelStartDate === null || input.travelEndDate === null)) {
    issues.push({ field: 'days', message: 'Add the number of days or both travel dates' });
  }
  if (input.rooms !== null) {
    issues.push({ field: 'rooms', message: 'Rooms are only for a hotel request' });
  }

  return issues;
}

function validateHotelItem(item: LeadHotelItemInput, index: number): LeadRuleIssue[] {
  const issues: LeadRuleIssue[] = [];

  // The room type is optional: visitors who do not know it can still ask for a
  // quote. "How many rooms" stays required.
  if (item.rooms === undefined || item.rooms === null || item.rooms < 1) {
    issues.push({ field: `hotels.${index}.rooms`, message: 'At least one room is required' });
  }

  return issues;
}

function validateHotelChoice(input: LeadRulesInput): LeadRuleIssue[] {
  const namesHotel = input.hotels.length > 0;
  const namesDestination = input.destinationId !== null || input.destinationText !== null;

  // "Let us choose a hotel": a destination and a room count replace the chosen
  // hotel. A request that names a hotel keeps its per-hotel room count.
  if (!namesHotel && !namesDestination) {
    return [{ field: 'destinationId', message: 'Choose a destination or a hotel' }];
  }
  if (!namesHotel) {
    return validateRoomsOnlyHotel(input.rooms);
  }
  if (input.rooms !== null) {
    return [{ field: 'rooms', message: 'Send the rooms with each chosen hotel' }];
  }

  return [];
}

function validateRoomsOnlyHotel(rooms: number | null): LeadRuleIssue[] {
  if (rooms === null || rooms < 1) {
    return [{ field: 'rooms', message: 'At least one room is required' }];
  }
  return [];
}

function validateHotelRules(input: LeadRulesInput): LeadRuleIssue[] {
  const issues: LeadRuleIssue[] = [];

  if (input.travelStartDate === null) {
    issues.push({ field: 'travelStartDate', message: 'Check-in date is required' });
  }
  if (input.travelEndDate === null) {
    issues.push({ field: 'travelEndDate', message: 'Check-out date is required' });
  }
  issues.push(...validateHotelChoice(input));
  input.hotels.forEach((item, index) => {
    issues.push(...validateHotelItem(item, index));
  });
  if (input.vehicles.length > 0) {
    issues.push({ field: 'vehicles', message: 'Vehicles are not part of a hotel request' });
  }

  return issues;
}

function validateVehicleItem(item: LeadVehicleItemInput, index: number): LeadRuleIssue[] {
  if (item.vehicles === undefined || item.vehicles === null || item.vehicles < 1) {
    return [{ field: `vehicles.${index}.vehicles`, message: 'At least one vehicle is required' }];
  }
  return [];
}

function validateTransportRules(input: LeadRulesInput): LeadRuleIssue[] {
  const issues: LeadRuleIssue[] = [];

  if (input.travelStartDate === null) {
    issues.push({ field: 'travelStartDate', message: 'Pick-up date is required' });
  }
  if (input.days === null && input.travelEndDate === null) {
    issues.push({ field: 'days', message: 'Add the number of days or an end date' });
  }
  if (input.vehicles.length === 0) {
    issues.push({ field: 'vehicles', message: 'Choose at least one vehicle' });
  }
  if (input.rooms !== null) {
    issues.push({ field: 'rooms', message: 'Rooms are only for a hotel request' });
  }
  input.vehicles.forEach((item, index) => {
    issues.push(...validateVehicleItem(item, index));
  });
  if (input.hotels.length > 0) {
    issues.push({ field: 'hotels', message: 'Hotels are not part of a transport request' });
  }

  return issues;
}

/** The rules that differ per request type; the service turns issues into a 400. */
export function validateLeadRequestRules(input: LeadRulesInput): LeadRuleIssue[] {
  switch (input.requestType) {
    case 'trip':
      return validateTripRules(input);
    case 'hotel':
      return validateHotelRules(input);
    case 'transport':
      return validateTransportRules(input);
    default:
      return [];
  }
}

/** Trim and collapse spaces so `  Hunza   Valley ` matches `Hunza Valley`. */
export function normalizeDestinationText(value: string | null | undefined): string | null {
  if (value === undefined || value === null) {
    return null;
  }

  const normalized = value.trim().replace(/\s+/g, ' ');
  return normalized.length === 0 ? null : normalized;
}

/** Trim a free-text value; a blank value becomes `null`. */
export function trimOrNull(value: string | null | undefined): string | null {
  if (value === undefined || value === null) {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

/** The system note added to the open lead when a duplicate request arrives. */
export function buildDuplicateNoteText(date: Date): string {
  return `The customer sent the same request again on ${formatDate(date)}`;
}

export type AddOnCounts = {
  hotelCount: number;
  vehicleCount: number;
};

const ADD_ON_NOTE = 'This request does not include hotels or vehicles; they are optional add-ons.';

/**
 * A quote request only names hotels or vehicles when the visitor chose them.
 * When neither is chosen, the thank-you response says so instead of leaving the
 * visitor to guess; the note carries no price and is not stored.
 */
export function buildAddOnNote(input: AddOnCounts): string | null {
  return input.hotelCount === 0 && input.vehicleCount === 0 ? ADD_ON_NOTE : null;
}
