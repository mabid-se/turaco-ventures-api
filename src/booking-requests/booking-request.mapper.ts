import { pickCoverImageUrl } from '../common/listing/public-listing.logic.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { BookingItemKind } from './booking-requests.logic.js';
import type { AdminBookingRequestDto } from './dto/admin-booking-request.dto.js';
import type { BookingItemDto, BookingRequestDto } from './dto/booking-request-response.dto.js';

const IMAGES = {
  where: { deletedAt: null },
  select: { url: true, sortOrder: true },
  orderBy: { sortOrder: 'asc' },
} as const;

export const BOOKING_REQUEST_SELECT = {
  id: true,
  number: true,
  status: true,
  travelStartDate: true,
  travelEndDate: true,
  people: true,
  notes: true,
  cancelReason: true,
  cancelledAt: true,
  createdAt: true,
  updatedAt: true,
  trip: { select: { id: true, slug: true, title: true, images: IMAGES } },
  hotel: { select: { id: true, slug: true, name: true, images: IMAGES } },
  vehicle: { select: { id: true, slug: true, name: true, images: IMAGES } },
  quotation: { select: { id: true, number: true, status: true, deletedAt: true } },
} as const satisfies Prisma.BookingRequestSelect;

export type BookingRequestRow = Prisma.BookingRequestGetPayload<{
  select: typeof BOOKING_REQUEST_SELECT;
}>;

function toDateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function toItem(row: BookingRequestRow): { kind: BookingItemKind; item: BookingItemDto } {
  if (row.trip !== null) {
    const { id, slug, title, images } = row.trip;
    return {
      kind: 'trip',
      item: { id, slug, name: title, coverImageUrl: pickCoverImageUrl(images) },
    };
  }
  if (row.hotel !== null) {
    const { id, slug, name, images } = row.hotel;
    return {
      kind: 'hotel',
      item: { id, slug, name, coverImageUrl: pickCoverImageUrl(images) },
    };
  }
  // The database check makes sure one of the three is set.
  const vehicle = row.vehicle as NonNullable<BookingRequestRow['vehicle']>;
  return {
    kind: 'vehicle',
    item: {
      id: vehicle.id,
      slug: vehicle.slug,
      name: vehicle.name,
      coverImageUrl: pickCoverImageUrl(vehicle.images),
    },
  };
}

/**
 * The response shape. `forCustomer` hides a draft quotation, which the customer
 * cannot open yet (M5-01 shows only sent quotations).
 */
export function toBookingRequest(row: BookingRequestRow, forCustomer: boolean): BookingRequestDto {
  const quotation = row.quotation;
  const showQuotation =
    quotation !== null &&
    quotation.deletedAt === null &&
    !(forCustomer && quotation.status === 'draft');
  return {
    id: row.id,
    number: row.number,
    status: row.status,
    ...toItem(row),
    travelStartDate: toDateOnly(row.travelStartDate),
    travelEndDate: row.travelEndDate === null ? null : toDateOnly(row.travelEndDate),
    people: row.people,
    notes: row.notes,
    cancelReason: row.cancelReason,
    quotation: showQuotation ? { id: quotation.id, number: quotation.number } : null,
    createdAt: row.createdAt.toISOString(),
    cancelledAt: row.cancelledAt === null ? null : row.cancelledAt.toISOString(),
  };
}

export const ADMIN_BOOKING_REQUEST_SELECT = {
  ...BOOKING_REQUEST_SELECT,
  user: { select: { id: true, name: true, email: true, phone: true, image: true } },
  updatedBy: { select: { id: true, name: true, image: true } },
} as const satisfies Prisma.BookingRequestSelect;

export type AdminBookingRequestRow = Prisma.BookingRequestGetPayload<{
  select: typeof ADMIN_BOOKING_REQUEST_SELECT;
}>;

/** M5-05: the customer's shape plus the customer, the last staff editor and the change time. */
export function toAdminBookingRequest(row: AdminBookingRequestRow): AdminBookingRequestDto {
  return {
    ...toBookingRequest(row, false),
    customer: row.user,
    updatedBy: row.updatedBy,
    updatedAt: row.updatedAt.toISOString(),
  };
}
