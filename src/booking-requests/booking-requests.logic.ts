/**
 * M5-04 and M5-05: booking request rules. Pure: no Nest, no Prisma.
 */

export type BookingItemKind = 'trip' | 'hotel' | 'vehicle';
export type BookingStatusValue = 'pending' | 'confirmed' | 'cancelled';
export type FieldIssue = { field: string; message: string };

export const ONE_ITEM_MESSAGE = 'Choose one trip, hotel or vehicle';
export const BOOKING_REQUEST_NOT_FOUND_MESSAGE = 'Booking request not found';
export const DUPLICATE_REQUEST_MESSAGE = 'You already have a pending request for this';
export const ONLY_PENDING_CANCEL_MESSAGE = 'Only pending requests can be cancelled';
export const ITEM_NOT_FOUND_MESSAGES: Record<BookingItemKind, string> = {
  trip: 'Trip not found',
  hotel: 'Hotel not found',
  vehicle: 'Vehicle not found',
};

export const MIN_PEOPLE = 1;
export const MAX_PEOPLE = 50;
export const NOTES_MAX_LENGTH = 1000;
/** AC-8: requests one customer may send in 24 hours. */
export const DAILY_REQUEST_LIMIT = 10;

/** AC-2: the one item named in the body, or `null` when none or several are sent. */
export function pickBookingItem(body: {
  tripId?: string;
  hotelId?: string;
  vehicleId?: string;
}): { kind: BookingItemKind; id: string } | null {
  const sent = (
    [
      ['trip', body.tripId],
      ['hotel', body.hotelId],
      ['vehicle', body.vehicleId],
    ] as const
  ).filter((entry): entry is readonly [BookingItemKind, string] => entry[1] !== undefined);
  if (sent.length !== 1) {
    return null;
  }
  const [kind, id] = sent[0];
  return { kind, id };
}

function isRealDate(value: string): boolean {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** AC-4: dates are `YYYY-MM-DD`; `today` is the Pakistan date. */
export function checkBookingDates(input: {
  travelStartDate: string;
  travelEndDate: string | null;
  today: string;
}): FieldIssue[] {
  const { travelStartDate, travelEndDate, today } = input;
  if (!isRealDate(travelStartDate)) {
    return [{ field: 'travelStartDate', message: 'must be a real date' }];
  }
  if (travelEndDate !== null && !isRealDate(travelEndDate)) {
    return [{ field: 'travelEndDate', message: 'must be a real date' }];
  }
  if (travelStartDate < today) {
    return [{ field: 'travelStartDate', message: 'Travel start date cannot be in the past' }];
  }
  if (travelEndDate !== null && travelEndDate < travelStartDate) {
    return [{ field: 'travelEndDate', message: 'Travel end date cannot be before the start date' }];
  }
  return [];
}

/** AC-7: a customer may cancel only while the request is pending. */
export function canCustomerCancel(status: BookingStatusValue): boolean {
  return status === 'pending';
}

/** Trimmed notes, or `null` when only spaces were sent. */
export function cleanNotes(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed.length === 0 ? null : trimmed;
}
