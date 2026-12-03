import type { BookingStatusValue, FieldIssue } from './booking-requests.logic.js';

/**
 * M5-05: what staff may change on a booking request. Pure: no Nest, no Prisma.
 */

export type StaffStatusTarget = 'confirmed' | 'cancelled';
export const STAFF_STATUS_TARGETS: readonly StaffStatusTarget[] = ['confirmed', 'cancelled'];

export const CANCEL_REASON_MIN = 5;
export const CANCEL_REASON_MAX = 300;
export const QUOTATION_OTHER_CUSTOMER_MESSAGE = 'This quotation belongs to another customer';
export const NOTHING_TO_CHANGE_MESSAGE = 'Send at least one field to change';

/** The allowed moves: pending to confirmed or cancelled, confirmed to cancelled. */
const ALLOWED: Record<BookingStatusValue, readonly StaffStatusTarget[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['cancelled'],
  cancelled: [],
};

/** `null` when the change is allowed, otherwise the `409` message (AC-4). */
export function checkStaffChange(
  current: BookingStatusValue,
  target: StaffStatusTarget,
): string | null {
  return ALLOWED[current].includes(target) ? null : `This request is already ${current}`;
}

/** AC-5: a trimmed reason of 5 to 300 characters, or the field error. */
export function readCancelReason(
  value: string | undefined,
): { ok: true; reason: string } | { ok: false; issue: FieldIssue } {
  const reason = value?.trim() ?? '';
  if (reason.length < CANCEL_REASON_MIN || reason.length > CANCEL_REASON_MAX) {
    return {
      ok: false,
      issue: {
        field: 'cancelReason',
        message: `Give a reason of ${CANCEL_REASON_MIN} to ${CANCEL_REASON_MAX} characters`,
      },
    };
  }
  return { ok: true, reason };
}
