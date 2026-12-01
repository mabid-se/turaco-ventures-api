/**
 * Pure rules for quotations (M4-03, M4-04): numbers, the lead status move, validity,
 * totals for saved lines, and status changes. No Nest, no Prisma, no clock: callers pass the
 * time or the Pakistan day in.
 */

import { DISCOUNT_TOO_LARGE_MESSAGE } from './pricing.js';

export const QUOTATION_NOT_FOUND_MESSAGE = 'Quotation not found';
export const NOT_DRAFT_MESSAGE = 'Only a draft quotation can be changed';
export const VALID_UNTIL_PAST_MESSAGE = 'Choose today or a later date';

/** Q3 A: an empty `validUntil` is the creation day plus this many days. */
export const DEFAULT_VALID_DAYS = 7;

export type QuotationIssue = { field: string; message: string };

/** Pakistan is UTC+5 all year (no daylight saving). */
const PAKISTAN_OFFSET_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The Pakistan calendar year that contains this instant, as `YYYY` (Q1 A). */
export function quotationNumberYear(at: Date): string {
  return String(new Date(at.getTime() + PAKISTAN_OFFSET_MS).getUTCFullYear());
}

/** `QT-2026-0001`: four digits at least; the serial restarts each year. */
export function formatQuotationNumber(year: string, serial: number): string {
  return `QT-${year}-${String(serial).padStart(4, '0')}`;
}

export function quotationCreatedNote(number: string): string {
  return `Quotation ${number} created`;
}

/** AC-4: `new` and `in_discussion` become `quoted`; every other status stays. */
export function leadStatusAfterQuotation<S extends string>(status: S): S | 'quoted' {
  return status === 'new' || status === 'in_discussion' ? 'quoted' : status;
}

/** `YYYY-MM-DD` plus the default validity days, across month and year ends. */
export function defaultValidUntil(today: string): string {
  const start = Date.parse(`${today}T00:00:00.000Z`);
  return new Date(start + DEFAULT_VALID_DAYS * DAY_MS).toISOString().slice(0, 10);
}

/** `YYYY-MM-DD` strings compare in calendar order. */
export function checkValidUntil(value: string, today: string): QuotationIssue | null {
  return value < today ? { field: 'validUntil', message: VALID_UNTIL_PAST_MESSAGE } : null;
}

/**
 * How many saved lines one sent line becomes: a trip with a child price and
 * children is two (M4-02 AC-12), everything else one.
 */
export function pricedLineCount(line: {
  kind: string;
  children?: number;
  childUnitPrice?: number;
}): number {
  const split =
    line.kind === 'trip' && line.childUnitPrice !== undefined && (line.children ?? 0) > 0;
  return split ? 2 : 1;
}

export type SavedLine = { quantity: number; lineTotal: number; unitCost: number | null };

export type QuotationTotals = {
  subtotal: number;
  discount: number;
  total: number;
  costTotal: number | null;
  margin: number | null;
};

export type TotalsResult =
  { ok: true; totals: QuotationTotals } | { ok: false; issue: QuotationIssue };

/**
 * Totals for lines that keep their saved prices (a change without new lines or
 * a new travel date). Same rules as `priceQuotation`: the discount cannot pass
 * the subtotal, and one line without a cost leaves cost and margin unknown.
 */
export function totalsForLines(lines: readonly SavedLine[], discount: number): TotalsResult {
  const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
  if (discount > subtotal) {
    return { ok: false, issue: { field: 'discount', message: DISCOUNT_TOO_LARGE_MESSAGE } };
  }
  const total = subtotal - discount;
  let costTotal: number | null = 0;
  for (const line of lines) {
    if (line.unitCost === null) {
      costTotal = null;
      break;
    }
    costTotal += line.unitCost * line.quantity;
  }
  const margin = costTotal === null ? null : total - costTotal;
  return { ok: true, totals: { subtotal, discount, total, costTotal, margin } };
}

// ---- Status and expiry (M4-04) ----

export type QuotationStatusValue = 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired';
/** The statuses staff may choose; `expired` only ever comes from the date (Q3 A). */
export const STATUS_TARGETS = ['sent', 'accepted', 'rejected'] as const;
export type StatusTarget = (typeof STATUS_TARGETS)[number];

export const STATUS_CHOICE_MESSAGE = 'Choose sent, accepted or rejected';
export const DRAFT_PAST_VALIDITY_MESSAGE = 'Change the validity date before sending';
export const STATUS_RACE_MESSAGE = 'This quotation was just changed; reload it';

/** AC-5: a `sent` quotation is valid through its last day, `expired` from the next. */
export function shownStatus(
  status: QuotationStatusValue,
  validUntil: string,
  today: string,
): QuotationStatusValue {
  return status === 'sent' && validUntil < today ? 'expired' : status;
}

/** The one change allowed from each shown status (AC-3, AC-7; Q2 A: none from expired). */
const ALLOWED_CHANGES: Record<QuotationStatusValue, readonly StatusTarget[]> = {
  draft: ['sent'],
  sent: ['accepted', 'rejected'],
  accepted: [],
  rejected: [],
  expired: [],
};

function withArticle(status: string): string {
  return /^[aeiou]/.test(status) ? `An ${status}` : `A ${status}`;
}

/**
 * The refusal message for a status change, or `null` when it is allowed.
 * `from` is the shown status, so an expired quotation is refused as expired.
 */
export function checkStatusChange(input: {
  from: QuotationStatusValue;
  to: StatusTarget;
  validUntil: string;
  today: string;
}): string | null {
  const { from, to, validUntil, today } = input;
  if (!ALLOWED_CHANGES[from].includes(to)) {
    return `${withArticle(from)} quotation cannot be marked ${to}`;
  }
  // AC-4: a draft past its date is sent only after staff change the date.
  return to === 'sent' && validUntil < today ? DRAFT_PAST_VALIDITY_MESSAGE : null;
}

export function statusChangedNote(number: string, status: StatusTarget): string {
  return `Quotation ${number} marked as ${status}`;
}
