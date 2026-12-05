/**
 * Rules for customer payments on trip runs (spec M6-03). Pure: no Nest, no
 * Prisma, no clock; the caller passes the time in.
 */

/** Database reference 6.5. */
export const PAYMENT_METHODS = [
  'cash',
  'bank_transfer',
  'mobile_wallet',
  'cheque',
  'other',
] as const;
export type PaymentMethodValue = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_AMOUNT_MIN = 1;
export const PAYMENT_AMOUNT_MAX = 10_000_000;
export const REFERENCE_MAX = 100;
export const PAYMENT_NOTE_MAX = 500;

export const TRIP_RUN_NOT_FOUND_MESSAGE = 'Trip run not found';
export const PAYMENT_NOT_FOUND_MESSAGE = 'Payment not found';
export const FUTURE_PAID_AT_MESSAGE = 'paidAt cannot be in the future';
export const NOTHING_TO_CHANGE_MESSAGE = 'Send at least one field to change';

/** Pakistan is UTC+5 all year (no daylight saving). */
const PAKISTAN_OFFSET_MS = 5 * 60 * 60 * 1000;
/** A phone clock a little ahead of the server is not "the future" (as M6-02). */
const PAID_AT_DRIFT_MS = 5 * 60 * 1000;

/** The Pakistan year on the day a payment is recorded: the `YYYY` in its number. */
export function receiptNumberYear(at: Date): string {
  return String(new Date(at.getTime() + PAKISTAN_OFFSET_MS).getUTCFullYear());
}

/** `RC-2026-0001`: four digits at least; the serial restarts each year. */
export function formatReceiptNumber(year: string, serial: number): string {
  return `RC-${year}-${String(serial).padStart(4, '0')}`;
}

export function isPaidAtInFuture(paidAt: Date, now: Date): boolean {
  return paidAt.getTime() > now.getTime() + PAID_AT_DRIFT_MS;
}

export type PaymentTotals = {
  expected: number | null;
  received: number;
  balanceDue: number | null;
};

/**
 * Q3 A: what the run should bring in (the quotation total, if it has one),
 * what was received and what is left. A negative balance means overpaid.
 */
export function paymentTotals(expected: number | null, amounts: number[]): PaymentTotals {
  const received = amounts.reduce((sum, amount) => sum + amount, 0);
  return { expected, received, balanceDue: expected === null ? null : expected - received };
}
