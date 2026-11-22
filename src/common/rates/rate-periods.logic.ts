/**
 * Pure date rule for hotel and vehicle rates (M3-03, reused by M3-04).
 *
 * A rate is either "always valid" (no dates) or runs from `validFrom` to
 * `validTo`, both days included. Dates are `YYYY-MM-DD` Pakistan calendar days,
 * so plain string comparison orders them correctly.
 */

export type RatePeriod = { validFrom: string | null; validTo: string | null };
export type SavedRatePeriod = RatePeriod & { id: string };
export type RatePeriodIssue = { field: 'validFrom' | 'validTo'; message: string };
export type RateClash =
  { kind: 'always-valid' } | { kind: 'overlap'; validFrom: string; validTo: string };

export const RATE_BOTH_DATES_MESSAGE = 'Send both dates, or neither for an always-valid rate';
export const RATE_DATE_ORDER_MESSAGE = 'The end date must be on or after the start date';
export const RATE_DATE_FORMAT_MESSAGE = 'Use a real date as YYYY-MM-DD';

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a real calendar day such as `2026-02-28`; false for `2026-02-30`. */
export function isCalendarDate(value: string): boolean {
  const match = DATE_ONLY.exec(value);
  if (match === null) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/** Both dates or neither, real days, and the start on or before the end. */
export function checkRatePeriod(period: RatePeriod): RatePeriodIssue | null {
  const { validFrom, validTo } = period;
  if (validFrom === null && validTo === null) return null;
  if (validFrom === null) return { field: 'validFrom', message: RATE_BOTH_DATES_MESSAGE };
  if (validTo === null) return { field: 'validTo', message: RATE_BOTH_DATES_MESSAGE };
  if (!isCalendarDate(validFrom)) return { field: 'validFrom', message: RATE_DATE_FORMAT_MESSAGE };
  if (!isCalendarDate(validTo)) return { field: 'validTo', message: RATE_DATE_FORMAT_MESSAGE };
  if (validFrom > validTo) return { field: 'validTo', message: RATE_DATE_ORDER_MESSAGE };
  return null;
}

function isAlwaysValid(period: RatePeriod): boolean {
  return period.validFrom === null && period.validTo === null;
}

/**
 * The first saved rate this period clashes with: a second always-valid rate,
 * or a range that shares at least one day. An always-valid rate never clashes
 * with a dated one. `selfId` is skipped, so a rate can be changed in place.
 * Expects a period that already passed `checkRatePeriod`.
 */
export function findRateClash(
  period: RatePeriod,
  saved: readonly SavedRatePeriod[],
  selfId?: string,
): RateClash | null {
  const alwaysValid = isAlwaysValid(period);
  for (const other of saved) {
    if (other.id === selfId) continue;
    if (alwaysValid && isAlwaysValid(other)) return { kind: 'always-valid' };
    if (alwaysValid || other.validFrom === null || other.validTo === null) continue;
    const sharesDay = period.validFrom! <= other.validTo && other.validFrom <= period.validTo!;
    if (sharesDay) return { kind: 'overlap', validFrom: other.validFrom, validTo: other.validTo };
  }
  return null;
}

/** The dates a rate will have after a partial change: sent values win. */
export function mergeRatePeriod(saved: RatePeriod, change: Partial<RatePeriod>): RatePeriod {
  return {
    validFrom: change.validFrom === undefined ? saved.validFrom : change.validFrom,
    validTo: change.validTo === undefined ? saved.validTo : change.validTo,
  };
}
