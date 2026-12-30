import {
  diffInDays,
  normalizeDestinationText,
  trimOrNull,
} from '../public/leads/public-leads.logic.js';

/**
 * A lead's details as one plain object (M4-01). Create starts from
 * `emptyLeadDetails`, an edit starts from the saved lead; both apply the sent
 * fields with `mergeLeadDetails`, then the rules check the result. Pure: no
 * Nest, no Prisma.
 */

export type LeadSourceValue =
  'website' | 'whatsapp' | 'call' | 'walk_in' | 'facebook' | 'instagram';
export type LeadRequestTypeValue = 'trip' | 'hotel' | 'transport' | 'general';
export type PreferredContactValue = 'whatsapp' | 'call';
export type TripCategoryValue =
  | 'students'
  | 'families'
  | 'honeymoon'
  | 'friends_and_solo'
  | 'corporate'
  | 'visitors_from_abroad'
  | 'custom';

export type HotelChoice = { hotelId: string; roomTypeId: string | null; rooms: number | null };
export type VehicleChoice = { vehicleId: string; vehicles: number | null };

export type LeadDetails = {
  name: string;
  phone: string;
  preferredContact: PreferredContactValue;
  email: string | null;
  city: string | null;
  profession: string | null;
  requestType: LeadRequestTypeValue;
  source: LeadSourceValue;
  tripId: string | null;
  departureId: string | null;
  destinationId: string | null;
  destinationText: string | null;
  startCity: string | null;
  /** `YYYY-MM-DD` Pakistan calendar days. */
  travelStartDate: string | null;
  travelEndDate: string | null;
  days: number | null;
  adults: number;
  children: number;
  category: TripCategoryValue | null;
  /** The customer's own message (`message` in responses). */
  notes: string | null;
  /** Rooms for a hotel request that names no hotel ("Let us choose a hotel"). */
  rooms: number | null;
  hotels: HotelChoice[];
  vehicles: VehicleChoice[];
};

export type LeadDetailsPatch = Partial<LeadDetails>;

/** The detail fields of a request body; `undefined` means "not sent", `null` means "clear". */
export type LeadDetailsBody = {
  name?: string | null;
  preferredContact?: PreferredContactValue | null;
  email?: string | null;
  city?: string | null;
  profession?: string | null;
  requestType?: LeadRequestTypeValue | null;
  source?: LeadSourceValue | null;
  tripId?: string | null;
  departureId?: string | null;
  destinationId?: string | null;
  destinationText?: string | null;
  startCity?: string | null;
  travelStartDate?: string | null;
  travelEndDate?: string | null;
  days?: number | null;
  adults?: number | null;
  children?: number | null;
  category?: TripCategoryValue | null;
  notes?: string | null;
  rooms?: number | null;
  hotels?: Array<{ hotelId: string; roomTypeId?: string | null; rooms?: number | null }> | null;
  vehicles?: Array<{ vehicleId: string; vehicles?: number | null }> | null;
};

const TEXT_FIELDS = ['email', 'city', 'profession', 'startCity', 'notes'] as const;
const AS_IS_FIELDS = [
  'preferredContact',
  'requestType',
  'source',
  'tripId',
  'departureId',
  'destinationId',
  'travelStartDate',
  'travelEndDate',
  'days',
  'adults',
  'children',
  'category',
  'rooms',
] as const;

/** The website defaults (AC-4): one adult, no children, contact on WhatsApp. */
export function emptyLeadDetails(name: string, phone: string): LeadDetails {
  return {
    name,
    phone,
    preferredContact: 'whatsapp',
    email: null,
    city: null,
    profession: null,
    requestType: 'trip',
    source: 'call',
    tripId: null,
    departureId: null,
    destinationId: null,
    destinationText: null,
    startCity: null,
    travelStartDate: null,
    travelEndDate: null,
    days: null,
    adults: 1,
    children: 0,
    category: null,
    notes: null,
    rooms: null,
    hotels: [],
    vehicles: [],
  };
}

/** The chosen hotels and vehicles, when sent (an empty list removes them). */
function toItemsPatch(body: LeadDetailsBody): Pick<LeadDetailsPatch, 'hotels' | 'vehicles'> {
  const patch: Pick<LeadDetailsPatch, 'hotels' | 'vehicles'> = {};
  if (body.hotels !== undefined && body.hotels !== null) {
    patch.hotels = body.hotels.map((item) => ({
      hotelId: item.hotelId,
      roomTypeId: item.roomTypeId ?? null,
      rooms: item.rooms ?? null,
    }));
  }
  if (body.vehicles !== undefined && body.vehicles !== null) {
    patch.vehicles = body.vehicles.map((item) => ({
      vehicleId: item.vehicleId,
      vehicles: item.vehicles ?? null,
    }));
  }
  return patch;
}

/** Tidies the sent fields; fields that were not sent stay out of the patch. */
export function toDetailsPatch(body: LeadDetailsBody): LeadDetailsPatch {
  const patch: Record<string, unknown> = {};
  if (typeof body.name === 'string') {
    patch.name = body.name.trim();
  }
  for (const field of TEXT_FIELDS) {
    if (body[field] !== undefined) {
      patch[field] = trimOrNull(body[field]);
    }
  }
  if (body.destinationText !== undefined) {
    patch.destinationText = normalizeDestinationText(body.destinationText);
  }
  for (const field of AS_IS_FIELDS) {
    if (body[field] !== undefined) {
      patch[field] = body[field];
    }
  }
  Object.assign(patch, toItemsPatch(body));
  return patch as LeadDetailsPatch;
}

/** Applies the patch; with both dates, `days` comes from them (as on the website). */
export function mergeLeadDetails(current: LeadDetails, patch: LeadDetailsPatch): LeadDetails {
  const merged: LeadDetails = { ...current, ...stripUndefined(patch) };
  if (merged.travelStartDate !== null && merged.travelEndDate !== null) {
    merged.days = diffInDays(merged.travelStartDate, merged.travelEndDate);
  }
  return merged;
}

function stripUndefined(patch: LeadDetailsPatch): LeadDetailsPatch {
  return Object.fromEntries(
    Object.entries(patch).filter(([, value]) => value !== undefined),
  ) as LeadDetailsPatch;
}

/** Field labels for the "Details changed" note, in the order the detail page shows them. */
const LABELS: Array<[string, Array<keyof LeadDetails>]> = [
  ['name', ['name']],
  ['phone', ['phone']],
  ['preferred contact', ['preferredContact']],
  ['email', ['email']],
  ['city', ['city']],
  ['profession', ['profession']],
  ['request type', ['requestType']],
  ['source', ['source']],
  ['trip', ['tripId']],
  ['departure', ['departureId']],
  ['destination', ['destinationId', 'destinationText']],
  ['start city', ['startCity']],
  ['travel dates', ['travelStartDate', 'travelEndDate']],
  ['days', ['days']],
  ['adults', ['adults']],
  ['children', ['children']],
  ['category', ['category']],
  ['hotels', ['hotels', 'rooms']],
  ['vehicles', ['vehicles']],
  ['message', ['notes']],
];

/** The labels of every field whose value really changed (AC-11). */
export function changedDetailLabels(before: LeadDetails, after: LeadDetails): string[] {
  return LABELS.filter(([, fields]) =>
    fields.some((field) => JSON.stringify(before[field]) !== JSON.stringify(after[field])),
  ).map(([label]) => label);
}
