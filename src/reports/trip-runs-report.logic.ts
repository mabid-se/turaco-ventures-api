/**
 * The trip runs report for a date range (spec M6-06). Pure: no Nest, no
 * Prisma, no I/O. All amounts are whole PKR.
 */
import { isCalendarDay, type FieldIssue } from '../leads/leads.logic.js';
import type { TripRunStatusValue } from '../trip-runs/trip-runs.logic.js';
import {
  byAmountThenName,
  runMoney,
  type CategorySpend,
  type RunMoney,
} from './trip-summary.logic.js';

/** Q2 A: a leap year is the longest range. */
export const MAX_RANGE_DAYS = 366;

export const RANGE_DAY_MESSAGE = 'must be a date like 2026-05-12';
const ORDER_MESSAGE = 'to must be on or after from';
const LENGTH_MESSAGE = `The range can be at most ${MAX_RANGE_DAYS} days`;

const DAY_MS = 24 * 60 * 60 * 1000;

export type ReportRange = { from: string; to: string };
export type RangeResult = { ok: true; range: ReportRange } | { ok: false; issues: FieldIssue[] };

/** One run with its live sums, as the database gives them. */
export type ReportRunInput = {
  id: string;
  number: string;
  title: string;
  status: TripRunStatusValue;
  startDate: string;
  endDate: string;
  customerName: string;
  /** The quotation total; null without a quotation. */
  expected: number | null;
  received: number;
  spent: number;
};

export type ReportRow = Omit<ReportRunInput, keyof RunMoney> & RunMoney;

export type ReportTotals = {
  runCount: number;
  expected: number;
  received: number;
  balanceDue: number;
  spent: number;
  profit: number;
  expectedProfit: number;
};

export type TripRunsReport = ReportRange & {
  data: ReportRow[];
  totals: ReportTotals;
  spentByCategory: CategorySpend[];
};

function fail(field: string, message: string): RangeResult {
  return { ok: false, issues: [{ field, message }] };
}

/** AC-9: real Pakistan days, `to` not before `from`, at most 366 days with both ends. */
export function resolveReportRange(input: ReportRange): RangeResult {
  const { from, to } = input;
  if (!isCalendarDay(from)) {
    return fail('from', RANGE_DAY_MESSAGE);
  }
  if (!isCalendarDay(to)) {
    return fail('to', RANGE_DAY_MESSAGE);
  }
  if (to < from) {
    return fail('to', ORDER_MESSAGE);
  }
  const days = (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;
  if (days > MAX_RANGE_DAYS) {
    return fail('to', LENGTH_MESSAGE);
  }
  return { ok: true, range: { from, to } };
}

/** AC-2: the same rule as the one-run summary (M6-05), so a row equals its summary page. */
function toRow(run: ReportRunInput): ReportRow {
  return { ...run, ...runMoney(run) };
}

/** AC-3: `expected`, `balanceDue` and `expectedProfit` add up only runs with a quotation. */
function addUp(rows: ReportRow[]): ReportTotals {
  const totals: ReportTotals = {
    runCount: rows.length,
    expected: 0,
    received: 0,
    balanceDue: 0,
    spent: 0,
    profit: 0,
    expectedProfit: 0,
  };
  for (const row of rows) {
    totals.expected += row.expected ?? 0;
    totals.received += row.received;
    totals.balanceDue += row.balanceDue ?? 0;
    totals.spent += row.spent;
    totals.profit += row.profit;
    totals.expectedProfit += row.expectedProfit ?? 0;
  }
  return totals;
}

/** AC-1 to AC-6. Runs come in the order they are listed (start date, then title). */
export function buildTripRunsReport(input: {
  range: ReportRange;
  runs: ReportRunInput[];
  categorySpend: CategorySpend[];
}): TripRunsReport {
  const data = input.runs.map(toRow);
  return {
    ...input.range,
    data,
    totals: addUp(data),
    spentByCategory: [...input.categorySpend].sort(byAmountThenName),
  };
}
