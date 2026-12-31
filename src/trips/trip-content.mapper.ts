/** Prisma selects and row-to-response mapping for days, inclusions and departures (M3-06). */

import { toDateOnly } from '../common/listing/public-listing.logic.js';
import type { Prisma } from '../generated/prisma/client.js';
import type {
  AdminDepartureDto,
  AdminTripDayDto,
  AdminTripInclusionDto,
} from './dto/trip-content-response.dto.js';

export const DAY_SELECT = {
  id: true,
  dayNumber: true,
  title: true,
  details: true,
  meals: true,
  overnightPlace: true,
  travelTime: true,
  stops: {
    select: { id: true, sortOrder: true, time: true, label: true },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
  },
} satisfies Prisma.TripDaySelect;
export const DAY_ORDER = [{ dayNumber: 'asc' }] as const;

export const INCLUSION_SELECT = {
  id: true,
  kind: true,
  text: true,
  sortOrder: true,
} satisfies Prisma.TripInclusionSelect;
export const INCLUSION_ORDER = [{ sortOrder: 'asc' }, { id: 'asc' }] as const;

export const DEPARTURE_SELECT = {
  id: true,
  tripId: true,
  trip: { select: { slug: true } },
  startDate: true,
  seatsTotal: true,
  seatsTaken: true,
  priceOverride: true,
  status: true,
  updatedAt: true,
} satisfies Prisma.DepartureSelect;
/** Archived departures are hidden; past, cancelled and completed ones are shown. */
export const DEPARTURE_WHERE = { deletedAt: null } as const;
export const DEPARTURE_ORDER = [{ startDate: 'asc' }, { id: 'asc' }] as const;

type DayRow = Prisma.TripDayGetPayload<{ select: typeof DAY_SELECT }>;
type DepartureRow = Prisma.DepartureGetPayload<{ select: typeof DEPARTURE_SELECT }>;

export function toTripDay(row: DayRow): AdminTripDayDto {
  return {
    id: row.id,
    dayNumber: row.dayNumber,
    title: row.title,
    details: row.details,
    meals: row.meals,
    overnightPlace: row.overnightPlace,
    travelTime: row.travelTime,
    stops: row.stops.map((stop) => ({
      id: stop.id,
      sortOrder: stop.sortOrder,
      time: stop.time,
      label: stop.label,
    })),
  };
}

export function toTripInclusion(row: AdminTripInclusionDto): AdminTripInclusionDto {
  return { id: row.id, kind: row.kind, text: row.text, sortOrder: row.sortOrder };
}

export function toDeparture(row: DepartureRow): AdminDepartureDto {
  return {
    id: row.id,
    tripId: row.tripId,
    tripSlug: row.trip.slug,
    startDate: toDateOnly(row.startDate),
    seatsTotal: row.seatsTotal,
    seatsTaken: row.seatsTaken,
    priceOverride: row.priceOverride,
    status: row.status,
    updatedAt: row.updatedAt.toISOString(),
  };
}
