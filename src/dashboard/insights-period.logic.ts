import { isCalendarDay, type FieldIssue } from '../leads/leads.logic.js';

/**
 * The period of the dashboard insights (M4-08): Pakistan calendar days, both
 * ends included, the same rule as the leads list `createdFrom` / `createdTo`.
 */

export const MAX_PERIOD_MONTHS = 24;

const DAY_MESSAGE = 'Must be a date like 2026-11-30';
const BOTH_MESSAGE = 'Send both from and to, or neither';
const ORDER_MESSAGE = 'from must be on or before to';
const LENGTH_MESSAGE = `The period can be at most ${MAX_PERIOD_MONTHS} months`;

/** Pakistan is UTC+5 all year. */
const PAKISTAN_OFFSET_MS = 5 * 60 * 60 * 1000;

export type Period = { from: string; to: string };
export type PeriodInput = { from?: string; to?: string };
export type PeriodResult = { ok: true; period: Period } | { ok: false; issues: FieldIssue[] };

function fail(field: string, message: string): PeriodResult {
  return { ok: false, issues: [{ field, message }] };
}

/** Months since year 0, so two months can be subtracted. */
function monthIndex(day: string): number {
  const [year, month] = day.split('-').map(Number);
  return year * 12 + month - 1;
}

function monthText(index: number): string {
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return `${year}-${String(month).padStart(2, '0')}`;
}

/** The first to the last day of the month that `today` is in (Q3 A). */
function currentMonth(today: string): Period {
  const [year, month] = today.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const prefix = today.slice(0, 7);
  return { from: `${prefix}-01`, to: `${prefix}-${String(lastDay).padStart(2, '0')}` };
}

/** `today` is the Pakistan date, passed in so this stays pure. */
export function resolvePeriod(input: PeriodInput, today: string): PeriodResult {
  const { from, to } = input;
  if (from === undefined && to === undefined) {
    return { ok: true, period: currentMonth(today) };
  }
  if (from === undefined) {
    return fail('from', BOTH_MESSAGE);
  }
  if (to === undefined) {
    return fail('to', BOTH_MESSAGE);
  }
  if (!isCalendarDay(from)) {
    return fail('from', DAY_MESSAGE);
  }
  if (!isCalendarDay(to)) {
    return fail('to', DAY_MESSAGE);
  }
  if (from > to) {
    return fail('from', ORDER_MESSAGE);
  }
  if (monthIndex(to) - monthIndex(from) + 1 > MAX_PERIOD_MONTHS) {
    return fail('to', LENGTH_MESSAGE);
  }
  return { ok: true, period: { from, to } };
}

/** Every month of the period as `YYYY-MM`, oldest first. */
export function periodMonths(period: Period): string[] {
  const months: string[] = [];
  for (let index = monthIndex(period.from); index <= monthIndex(period.to); index += 1) {
    months.push(monthText(index));
  }
  return months;
}

/** The Pakistan month (`YYYY-MM`) of a moment. */
export function pakistanMonth(value: Date): string {
  return new Date(value.getTime() + PAKISTAN_OFFSET_MS).toISOString().slice(0, 7);
}
