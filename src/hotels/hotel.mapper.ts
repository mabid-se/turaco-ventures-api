/**
 * Prisma selects and row-to-response mapping for the admin hotel routes.
 * `cost_price` is always read from the database and dropped here unless the
 * caller may see it, so no response builder can forget the rule.
 */

import { pickCoverImageUrl } from '../common/listing/public-listing.logic.js';
import { CREATOR_SELECT } from '../common/listing/content-creator.select.js';
import type { Prisma } from '../generated/prisma/client.js';
import { formatVendorCode } from '../vendors/vendors.logic.js';
import type {
  AdminHotelDetailDto,
  AdminHotelImageDto,
  AdminHotelListItemDto,
  AdminHotelRoomTypeDto,
  HotelVendorRefDto,
} from './dto/hotel-response.dto.js';
import { presentRate } from './hotels.logic.js';

const ACTIVE = { deletedAt: null } as const;
const IMAGE_ORDER = [{ sortOrder: 'asc' }, { id: 'asc' }] as const;

export const RATE_SELECT = {
  id: true,
  pricePerNight: true,
  costPrice: true,
  validFrom: true,
  validTo: true,
  seasonLabel: true,
  deletedAt: true,
  updatedAt: true,
} satisfies Prisma.HotelRateSelect;

export const ROOM_TYPE_SELECT = {
  id: true,
  name: true,
  capacity: true,
  deletedAt: true,
  updatedAt: true,
  rates: {
    where: ACTIVE,
    select: RATE_SELECT,
    orderBy: [{ validFrom: { sort: 'asc', nulls: 'first' } }, { id: 'asc' }],
  },
} satisfies Prisma.HotelRoomTypeSelect;

export const HOTEL_LIST_SELECT = {
  id: true,
  slug: true,
  name: true,
  address: true,
  starRating: true,
  isPublished: true,
  isPricePublic: true,
  deletedAt: true,
  updatedAt: true,
  createdBy: CREATOR_SELECT,
  destination: { select: { id: true, name: true, slug: true } },
  vendor: { select: { id: true, name: true, codeNumber: true } },
  images: { where: ACTIVE, select: { url: true, sortOrder: true }, orderBy: [...IMAGE_ORDER] },
  _count: { select: { roomTypes: { where: ACTIVE } } },
} satisfies Prisma.HotelSelect;

export const HOTEL_DETAIL_SELECT = {
  id: true,
  slug: true,
  name: true,
  address: true,
  starRating: true,
  amenities: true,
  isPublished: true,
  isPricePublic: true,
  createdAt: true,
  deletedAt: true,
  updatedAt: true,
  createdBy: CREATOR_SELECT,
  destination: { select: { id: true, name: true, slug: true } },
  vendor: { select: { id: true, name: true, codeNumber: true } },
  images: {
    where: ACTIVE,
    select: { id: true, url: true, caption: true, sortOrder: true },
    orderBy: [...IMAGE_ORDER],
  },
  roomTypes: { where: ACTIVE, select: ROOM_TYPE_SELECT, orderBy: [{ name: 'asc' }, { id: 'asc' }] },
} satisfies Prisma.HotelSelect;

export type RoomTypeRow = Prisma.HotelRoomTypeGetPayload<{ select: typeof ROOM_TYPE_SELECT }>;
type HotelListRow = Prisma.HotelGetPayload<{ select: typeof HOTEL_LIST_SELECT }>;
type HotelDetailRow = Prisma.HotelGetPayload<{ select: typeof HOTEL_DETAIL_SELECT }>;

function toVendorRef(
  vendor: { id: string; name: string; codeNumber: number } | null,
): HotelVendorRefDto | null {
  if (vendor === null) return null;
  return { id: vendor.id, name: vendor.name, code: formatVendorCode(vendor.codeNumber) };
}

function iso(value: Date | null): string | null {
  return value === null ? null : value.toISOString();
}

export function toRoomType(row: RoomTypeRow, showCostPrice: boolean): AdminHotelRoomTypeDto {
  return {
    id: row.id,
    name: row.name,
    capacity: row.capacity,
    rates: row.rates.map((rate) => presentRate(rate, showCostPrice)),
    archivedAt: iso(row.deletedAt),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toHotelImage(row: AdminHotelImageDto): AdminHotelImageDto {
  return { id: row.id, url: row.url, caption: row.caption, sortOrder: row.sortOrder };
}

export function toHotelListItem(row: HotelListRow): AdminHotelListItemDto {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    address: row.address,
    starRating: row.starRating,
    destination: row.destination,
    vendor: toVendorRef(row.vendor),
    isPublished: row.isPublished,
    isPricePublic: row.isPricePublic,
    coverImageUrl: pickCoverImageUrl(row.images),
    roomTypeCount: row._count.roomTypes,
    createdBy: row.createdBy,
    archivedAt: iso(row.deletedAt),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toHotelDetail(row: HotelDetailRow, showCostPrice: boolean): AdminHotelDetailDto {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    address: row.address,
    starRating: row.starRating,
    amenities: row.amenities,
    destination: row.destination,
    vendor: toVendorRef(row.vendor),
    isPublished: row.isPublished,
    isPricePublic: row.isPricePublic,
    images: row.images.map(toHotelImage),
    roomTypes: row.roomTypes.map((room) => toRoomType(room, showCostPrice)),
    createdBy: row.createdBy,
    archivedAt: iso(row.deletedAt),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
