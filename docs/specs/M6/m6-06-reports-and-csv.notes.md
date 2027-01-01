# M6-06 Trip runs report and CSV: notes

Drafted December 6th, 2026. Spec `docs/specs/M6/M6-06-reports-and-csv.spec.md`.

## Found while drafting

- The milestone lists `GET /admin/reports/trip-runs?from=&to=` and `GET /admin/reports/trip-runs.csv?from=&to=` for `accounts`, `super_admin` and `admin`. `permissions.ts` already has `reports:read` = `FINANCE_READ` (those three roles), so no new key.
- Operations has `reports:read:trip` (the M6-05 summary) but not `reports:read`, so it gets `403` here. That matches section 7 ("Reports: operations R, trip level") and decision 29 (no payment figures for operations).
- The M6-05 summary rule (`tripSummary`, built on the M6-03 `paymentTotals`) gives each row's figures, so a row and the run's summary page always agree (AC-2).
- The trip runs list already filters `from` and `to` on the start date as Pakistan days; the report uses the same meaning.
- No CSV library is installed. A CSV writer is a few lines (quote cells with commas, quotes or line breaks; double inner quotes), so no new dependency is needed.
- CSV injection: a cell starting with `=`, `+`, `-` or `@` can run as a formula in Excel. Such text cells get a leading `'` (AC-8). Numbers are written by us, so negative profits stay numbers.
- Downloads follow the receipt PDF pattern (`StreamableFile` with a `Content-Disposition` file name).
- For speed, the plan is per-run sums from the database (`groupBy` on payments and expenses by `tripRunId`) in one `$transaction`, then the pure logic builds rows and totals.

## Owner answers (December 6th, 2026)

Owner: "1 a, 2 a, 3 a, 4 b".

- Q1 A: a run's whole money counts in the range where the run starts, so a row always equals the run's summary. Rejected: B (only payments and expenses dated inside the range, a cash-flow view).
- Q2 A: `from` and `to` required, at most 366 days apart, no pages. Rejected: B (pages with totals over all pages) and C (no limit).
- Q3 A: CSV dates are `YYYY-MM-DD` so Excel sorts and filters them as dates. Rejected: B (`January 5th, 2027`, which Excel reads as text).
- Q4 B: the report also returns `spentByCategory` for the whole range, same shape and order as M6-05. Rejected for now: A (none) and C (also a cash or transfer split). Agent choice: the split stays in the JSON only; the CSV keeps one line per run so it opens as one clean table.
