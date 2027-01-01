# M6-06 Trip runs report and CSV

Status: implemented
Repo: api
Related spec: API `M6-05` (trip summary), `M6-03` (payments), `M6-02` (expenses); web M6 `/admin/reports`
Drafted: December 6th, 2026
Approved: December 6th, 2026 (owner)
Implemented: December 6th, 2026
Notes: `docs/specs/M6/m6-06-reports-and-csv.notes.md`

## Goal

Accounts pick a date range and see every trip run in it with its money (expected, received, balance due, spent, profit), plus totals and spending by category for the range. The same report downloads as a CSV file for Excel.

## Non-goals

- No change to the one-run summary (M6-05) and no new data: no migration.
- No charts, no per-person figures, no PDF of the report, no cash or transfer split.
- No report by customer, vendor or staff member.

## Acceptance criteria

AC-1 Range report
Given runs starting January 5th (Hunza), January 20th (Skardu) and February 2nd (Swat), 2027
When accounts ask for `from=2027-01-01&to=2027-01-31`
Then Hunza and Skardu are listed, oldest start first; Swat is not.

AC-2 Row figures (Q1)
Given the Hunza run of M6-05 AC-1, with a payment dated in February
When it appears in the January report
Then its row shows the same `expected`, `received`, `balanceDue`, `spent`, `profit` and `expectedProfit` as its summary, February payment included.

AC-3 Range totals
Given the January runs, one of them made without a quotation
When the report is read
Then `totals` add up the rows; `expected`, `balanceDue` and `expectedProfit` add up only the runs that have a quotation.

AC-4 Spent by category for the range (Q4)
Given Hunza spent 20,000 on Fuel and Skardu 8,000 on Fuel and 15,000 on Accommodation
When the January report is read
Then `spentByCategory` has Fuel 28,000 (count 2) and Accommodation 15,000, highest first, as M6-05 AC-2 and AC-6.

AC-5 What counts
Given archived payments, expenses and runs, and a cancelled run with spending
When the report is read
Then archived rows and runs never count; runs of every status are listed with their `status`.

AC-6 Empty range
Given no run starts in the range
When the report is read
Then `data` and `spentByCategory` are `[]` and every total is `0` (`runCount` 0).

AC-7 CSV download
Given the January report
When accounts download the CSV
Then they get `trip-runs-2027-01-01-to-2027-01-31.csv`: a header line, one line per run and a last `Total` line, with the figures of AC-1 to AC-3.

AC-8 Safe CSV text
Given a customer named `Khan, Ali "Sons"` and a title starting with `=`
When the CSV is opened in Excel
Then the name stays in one cell, and the title shows as text, never runs as a formula.

AC-9 Bad range (Q2)
Given `from` or `to` missing, not a `YYYY-MM-DD` day, `to` before `from`, or more than 366 days apart
When the report or CSV is asked for
Then the answer is `400` with the message in Error behavior.

AC-10 Who may read
Given each role
When it asks for the report or the CSV
Then `super_admin`, `admin` and `accounts` get it; `operations`, `sales` and `customer` get `403`; a guest gets `401`.

## Affected modules

- `src/reports/`: two new routes, a query DTO, response DTOs, `trip-runs-report.logic.ts` (rows and totals) and a small CSV writer.
- Reuses the M6-05 summary and category rules so a row and its summary never disagree.
- `src/auth/permissions.ts`: uses the existing `reports:read` key; no new key. No Prisma change.

## API contract

| Method and path (operation)                                           | Request                      | Responses                             |
| --------------------------------------------------------------------- | ---------------------------- | ------------------------------------- |
| `GET /api/v1/admin/reports/trip-runs` (`getTripRunsReport`)           | `from`, `to` (Pakistan days) | `200`, `400`, `401`, `403`            |
| `GET /api/v1/admin/reports/trip-runs.csv` (`exportTripRunsReportCsv`) | same                         | `200` `text/csv`, `400`, `401`, `403` |

Report: `from`, `to`, `data` (rows), `totals` and `spentByCategory` (same shape as M6-05). Not paginated (Q2).
Row: `id`, `title`, `status`, `startDate`, `endDate`, `customerName`, `expected`, `received`, `balanceDue`, `spent`, `profit`, `expectedProfit`.
Totals: `runCount`, `expected`, `received`, `balanceDue`, `spent`, `profit`, `expectedProfit`.
A run is in the range when its start date is on or after `from` and on or before `to` (as the trip runs list filter).
CSV columns: Start date, End date, Trip run, Customer, Status, Expected, Received, Balance due, Spent, Profit, Expected profit. Dates are `2027-01-05` (Q3). Amounts are plain whole numbers (no commas); an empty cell means "no quotation". The category split is in the JSON only.

## Data and transaction behavior

- Read only; nothing is written.
- The runs and their payment and expense sums are read in one database transaction, so a payment saved at that moment is fully in or fully out.
- Sums are made by the database (per run, and per category), not by loading every row, so a year of runs stays quick.
- The CSV starts with a byte order mark (a hidden marker) so Excel shows Urdu and other non-English names correctly.

## Authorization behavior

| Role                               | Report and CSV                               |
| ---------------------------------- | -------------------------------------------- |
| `super_admin`, `admin`, `accounts` | allowed, every run                           |
| `operations`                       | `403` (trip-level summary only; decision 29) |
| `sales`, `customer`                | `403` (section 7: no reports)                |
| guest                              | `401`                                        |

## Error behavior

| Case                         | Status | Message                                   |
| ---------------------------- | ------ | ----------------------------------------- |
| `from` or `to` missing / bad | `400`  | the standard validation message per field |
| `to` before `from`           | `400`  | `to must be on or after from`             |
| More than 366 days (Q2)      | `400`  | `The range can be at most 366 days`       |
| Role without the permission  | `403`  | the standard forbidden message            |

## Observability behavior

One info log line per CSV download: actor id, `from`, `to` and the row count. Never names or amounts.

## Assumptions

- Runs of every status are listed, cancelled included, because a cancelled run can still have spending or a refund to show.
- Rows are ordered by start date, then title. The JSON keeps dates as `YYYY-MM-DD` (section 8).

## Decisions (owner, December 6th, 2026)

- Q1 A: a run's whole money counts in the range where the run starts, like its summary (AC-2).
- Q2 A: `from` and `to` required, at most 366 days apart, no pages (AC-9).
- Q3 A: CSV dates are `YYYY-MM-DD`, so Excel sorts them as dates.
- Q4 B: the report also returns `spentByCategory` for the whole range (AC-4).

## Implementation notes

- The money formulas (balance due, profit, expected profit) are one shared `runMoney` rule in `trip-summary.logic.ts`, used by the summary and every report row.
- The service reads the runs and the database's sums per run and per category in one `$transaction`; the pure logic builds rows and totals. No migration, no new dependency (the CSV writer is `csv.logic.ts`).

## Test evidence

Red (tests before the code): unit 3 files failed (`trip-runs-report.logic.js`, `trip-runs-report-csv.logic.js`, `csv.logic.js` missing); HTTP 10 tests failed (both routes answered `404`; the route audit was missing the two new paths).

Green (after the code): unit 14 new tests in 3 files; HTTP 9 of 9 in `admin-trip-runs-report.e2e-spec.ts`, plus the route audit. Full local run: unit 74 files, 1007 tests; HTTP 62 files, 602 of 602. Lint, format check and typecheck clean.

| AC    | Level | File                                             | Test name                                       |
| ----- | ----- | ------------------------------------------------ | ----------------------------------------------- |
| AC-1  | e2e   | `test/admin-trip-runs-report.e2e-spec.ts`        | `runs starting in range, oldest first`          |
| AC-2  | e2e   | `test/admin-trip-runs-report.e2e-spec.ts`        | `row equals the run summary`                    |
| AC-3  | unit  | `src/reports/trip-runs-report.logic.spec.ts`     | `totals; quotation-only sums`                   |
| AC-3  | e2e   | `test/admin-trip-runs-report.e2e-spec.ts`        | `range totals`                                  |
| AC-4  | unit  | `src/reports/trip-runs-report.logic.spec.ts`     | `range spend by category`                       |
| AC-4  | e2e   | `test/admin-trip-runs-report.e2e-spec.ts`        | `spent by category across runs`                 |
| AC-5  | e2e   | `test/admin-trip-runs-report.e2e-spec.ts`        | `archived out, every status in`                 |
| AC-6  | both  | both files                                       | `empty range: no rows, zero totals`             |
| AC-7  | unit  | `src/reports/trip-runs-report-csv.logic.spec.ts` | `CSV header, one line per run and a total line` |
| AC-7  | e2e   | `test/admin-trip-runs-report.e2e-spec.ts`        | `CSV file name, lines and total`                |
| AC-8  | unit  | `src/reports/csv.logic.spec.ts`                  | `quotes commas and quotes; blocks formulas`     |
| AC-9  | e2e   | `test/admin-trip-runs-report.e2e-spec.ts`        | `bad ranges answer 400`                         |
| AC-10 | e2e   | `test/admin-trip-runs-report.e2e-spec.ts`        | `each role allowed or forbidden`                |
| AC-10 | e2e   | `test/route-permissions.e2e-spec.ts`             | `every admin and me route has a permission`     |
