/** Prisma selects and row-to-response mapping for the admin trip routes (M3-05, M3-06). */

import { pickCoverImageUrl } from '../common/listing/public-listing.logic.js';
import { CREATOR_SELECT } from '../common/listing/content-creator.select.js';
import type { Prisma } from '../generated/prisma/client.js';
import type {
  AdminTripDetailDto,
  AdminTripImageDto,
  AdminTripListItemDto,
} from './dto/trip-response.dto.js';
import {
  DAY_ORDER,
  DAY_SELECT,
  DEPARTURE_ORDER,
  DEPARTURE_SELECT,
  DEPARTURE_WHERE,
  INCLUSION_ORDER,
  INCLUSION_SELECT,
  toDeparture,
  toTripDay,
  toTripInclusion,
} from './trip-content.mapper.js';
import { startsAtDayZero } from './trip-content.logic.js';
import { nextDepartureDate } from './trips.logic.js';

const ACTIVE = { deletedAt: null } as const;
const IMAGE_ORDER = [{ sortOrder: 'asc' }, { id: 'asc' }] as const;
/** Links to archived destinations stay in the table but are not shown. */
const LINK_WHERE = { destination: ACTIVE } as const;
const LINK_ORDER = [{ destination: { name: 'asc' } }, { destinationId: 'asc' }] as const;

const BASE_SELECT = {
  id: true,
  title: true,
  slug: true,
  categories: true,
  type: true,
  durationDays: true,
  basePrice: true,
  isPricePublic: true,
  isPublished: true,
  isFeatured: true,
  sortOrder: true,
  deletedAt: true,
  updatedAt: true,
  createdBy: CREATOR_SELECT,
} satisfies Prisma.TripSelect;

export const TRIP_LIST_SELECT = {
  ...BASE_SELECT,
  images: { where: ACTIVE, select: { url: true, sortOrder: true }, orderBy: [...IMAGE_ORDER] },
  destinations: {
    where: LINK_WHERE,
    orderBy: [...LINK_ORDER],
    select: { destination: { select: { id: true, name: true, slug: true } } },
  },
  /** M3-10: the next departure is picked from these in `nextDepartureDate`. */
  departures: {
    where: { ...DEPARTURE_WHERE, status: 'scheduled' },
    select: { startDate: true, status: true, priceOverride: true },
  },
} satisfies Prisma.TripSelect;

export const TRIP_DETAIL_SELECT = {
  ...BASE_SELECT,
  departureCities: true,
  description: true,
  scheduleLabel: true,
  bestSeason: true,
  cardNote: true,
  highlights: true,
  createdAt: true,
  images: {
    where: ACTIVE,
    select: { id: true, url: true, caption: true, sortOrder: true },
    orderBy: [...IMAGE_ORDER],
  },
  destinations: {
    where: LINK_WHERE,
    orderBy: [...LINK_ORDER],
    select: {
      destination: { select: { id: true, name: true, slug: true, isPublished: true } },
    },
  },
  days: { select: DAY_SELECT, orderBy: [...DAY_ORDER] },
  inclusions: { select: INCLUSION_SELECT, orderBy: [...INCLUSION_ORDER] },
  departures: { where: DEPARTURE_WHERE, select: DEPARTURE_SELECT, orderBy: [...DEPARTURE_ORDER] },
} satisfies Prisma.TripSelect;

type TripBaseRow = Prisma.TripGetPayload<{ select: typeof BASE_SELECT }>;
type TripListRow = Prisma.TripGetPayload<{ select: typeof TRIP_LIST_SELECT }>;
export type TripDetailRow = Prisma.TripGetPayload<{ select: typeof TRIP_DETAIL_SELECT }>;

function iso(value: Date | null): string | null {
  return value === null ? null : value.toISOString();
}

function toBase(row: TripBaseRow) {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    categories: row.categories,
    type: row.type,
    durationDays: row.durationDays,
    basePrice: row.basePrice,
    isPricePublic: row.isPricePublic,
    isPublished: row.isPublished,
    isFeatured: row.isFeatured,
    sortOrder: row.sortOrder,
    createdBy: row.createdBy,
    archivedAt: iso(row.deletedAt),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toTripImage(row: AdminTripImageDto): AdminTripImageDto {
  return { id: row.id, url: row.url, caption: row.caption, sortOrder: row.sortOrder };
}

/** `today` is the Pakistan calendar day (`YYYY-MM-DD`). */
export function toTripListItem(row: TripListRow, today: string): AdminTripListItemDto {
  return {
    ...toBase(row),
    coverImageUrl: pickCoverImageUrl(row.images),
    destinations: row.destinations.map(({ destination }) => destination),
    nextDepartureDate: nextDepartureDate(row.departures, today),
  };
}

export function toTripDetail(row: TripDetailRow): AdminTripDetailDto {
  return {
    ...toBase(row),
    departureCities: row.departureCities,
    description: row.description,
    scheduleLabel: row.scheduleLabel,
    bestSeason: row.bestSeason,
    cardNote: row.cardNote,
    highlights: row.highlights,
    destinations: row.destinations.map(({ destination }) => destination),
    images: row.images.map(toTripImage),
    days: row.days.map(toTripDay),
    startsNightBefore: startsAtDayZero(row.days.map((day) => day.dayNumber)),
    inclusions: row.inclusions.map(toTripInclusion),
    departures: row.departures.map(toDeparture),
    createdAt: row.createdAt.toISOString(),
  };
}
