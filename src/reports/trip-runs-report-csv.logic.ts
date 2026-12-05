/**
 * The trip runs report as a CSV file (spec M6-06 AC-7). Pure: no Nest, no I/O.
 * Dates stay `YYYY-MM-DD` so Excel sorts them (Q3 A); the category split is
 * in the JSON only, so the file is one clean table.
 */
import type { TripRunStatusValue } from '../trip-runs/trip-runs.logic.js';
import { CSV_BOM, toCsv, type CsvCell } from './csv.logic.js';
import type { ReportRange, TripRunsReport } from './trip-runs-report.logic.js';

const HEADER: CsvCell[] = [
  'Start date',
  'End date',
  'Trip run',
  'Customer',
  'Status',
  'Expected',
  'Received',
  'Balance due',
  'Spent',
  'Profit',
  'Expected profit',
];

const STATUS_LABELS: Record<TripRunStatusValue, string> = {
  planned: 'Planned',
  ongoing: 'Ongoing',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

/** A header line, one line per run and a last `Total` line. */
export function tripRunsReportCsv(report: TripRunsReport): string {
  const runLines = report.data.map((row): CsvCell[] => [
    row.startDate,
    row.endDate,
    row.title,
    row.customerName,
    STATUS_LABELS[row.status],
    row.expected,
    row.received,
    row.balanceDue,
    row.spent,
    row.profit,
    row.expectedProfit,
  ]);
  const { totals } = report;
  const totalLine: CsvCell[] = [
    'Total',
    null,
    null,
    null,
    null,
    totals.expected,
    totals.received,
    totals.balanceDue,
    totals.spent,
    totals.profit,
    totals.expectedProfit,
  ];
  return CSV_BOM + toCsv([HEADER, ...runLines, totalLine]);
}

/** For example `trip-runs-2027-01-01-to-2027-01-31.csv`. */
export function tripRunsCsvFileName(range: ReportRange): string {
  return `trip-runs-${range.from}-to-${range.to}.csv`;
}
