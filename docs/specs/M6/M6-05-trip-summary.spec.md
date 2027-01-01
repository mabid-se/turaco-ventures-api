# M6-05 Trip summary

Status: implemented
Repo: api
Related spec: API `M6-01` (trip runs), `M6-02` (expenses), `M6-03` (payments), `M6-06` (reports, later); web M6 trip run summary card
Drafted: December 6th, 2026
Approved: December 6th, 2026 (owner)
Implemented: December 6th, 2026
Notes: `docs/specs/M6/m6-05-trip-summary.notes.md`

## Goal

Staff open one trip run and see its money in one place: what was spent (by category), what was received, the expected amount, the balance due and the profit or loss.

## Non-goals

- No date-range report and no CSV (M6-06).
- No new data: the summary only adds up existing payments and expenses; no migration.
- No vendor cost prices, no per-person figures, no charts (the web draws those).

## Acceptance criteria

AC-1 Full summary
Given the Hunza run from a 120,000 PKR quotation, payments of 50,000 and 30,000, and expenses of 20,000 (Fuel) and 15,000 (Accommodation)
When accounts open its summary
Then `expected` 120000, `received` 80000, `balanceDue` 40000, `spent` 35000, `profit` 45000 and `expectedProfit` 85000 (Q2).

AC-2 Spent by category
Given the same run, with two Fuel expenses of 12,000 and 8,000
When the summary is read
Then `spentByCategory` has one row per category used (amount and count), highest amount first, then by name; unused categories are left out.

AC-3 Numbers match the rows
Given a run with many payments and expenses, some archived
When the summary is read
Then every total equals the sum of the live rows that the payments and expenses lists return; archived rows never count.

AC-4 Loss
Given a run where expenses are more than payments
When the summary is read
Then `profit` is negative (for example -12000); the web shows it as a loss.

AC-5 Run without a quotation, or empty
Given a run made from scratch with no payments or expenses
When the summary is read
Then `expected`, `balanceDue` and `expectedProfit` are `null` (as M6-03 AC-6); `received`, `spent` and `profit` are `0`; `spentByCategory` is `[]`.

AC-6 Deactivated category
Given an expense under Tips, later deactivated
When the summary is read
Then Tips still has its row, with `isActive: false`.

AC-7 Operations (Q1)
Given Bilal (operations) is assigned to the Hunza run (until M6-01b: he created it) and Omar (operations) is not
When they open its summary
Then Bilal sees `spent`, `expenseCount` and `spentByCategory`; every payment figure and both profits are `null`. Omar gets `403`, as M6-02 AC-6.

AC-8 Which runs
Given an archived run, or a run of any status
When its summary is read
Then an archived run answers `404`; planned, ongoing, completed and cancelled runs all answer.

AC-9 Who may read
Given each role
When it opens a summary
Then `super_admin`, `admin` and `accounts` read every run; `sales` and `customer` get `403`; a guest gets `401`.

## Affected modules

- New `src/reports/` (controller, service, response DTO, `trip-summary.logic.ts` for the totals). M6-06 adds the range report here.
- `src/auth/permissions.ts`: uses the existing `reports:read:trip` key; no new key. Payment figures show only to roles with `payments:read` (Q1).
- No Prisma model change.

## API contract

| Method and path (operation)                                     | Request | Responses                         |
| --------------------------------------------------------------- | ------- | --------------------------------- |
| `GET /api/v1/admin/trip-runs/:id/summary` (`getTripRunSummary`) | none    | `200`, `400`, `401`, `403`, `404` |

Summary: `tripRun` (`id`, `title`, `status`, `startDate`, `endDate`, `customerName`, `peopleCount`), `expected`, `received`, `balanceDue`, `spent`, `profit`, `expectedProfit`, `paymentCount`, `expenseCount`, `spentByCategory` (`category` `{ id, name, isActive }`, `amount`, `count`).

All amounts are whole PKR. `profit` = `received` minus `spent`; `expectedProfit` = `expected` minus `spent` (Q2); `balanceDue` = `expected` minus `received` (negative means overpaid, as M6-03).

## Data and transaction behavior

- Read only. Reads the run, its live payments and its live expenses; nothing is written.
- All totals are read in one database transaction, so a payment saved at the same moment is either fully in the summary or fully out.
- `expected` is the linked quotation's `total`, the same as the payments list `totals`.
- The adding up is one pure function, unit tested with no database.

## Authorization behavior

| Role                               | Summary                                       |
| ---------------------------------- | --------------------------------------------- |
| `super_admin`, `admin`, `accounts` | every run, all figures                        |
| `operations`                       | assigned runs only; no payment figures (AC-7) |
| `sales`, `customer`                | `403` (section 7: no reports)                 |
| guest                              | `401`                                         |

Follows section 7 ("Reports: operations R, trip level") and decision 29 (operations has no access to payments).

## Error behavior

| Case                               | Status | Message                                 |
| ---------------------------------- | ------ | --------------------------------------- |
| `id` not a UUID                    | `400`  | the standard validation message         |
| Run missing or archived            | `404`  | `Trip run not found`                    |
| Operations not assigned to the run | `403`  | `You are not assigned to this trip run` |
| Role without the permission        | `403`  | the standard forbidden message          |

## Observability behavior

Not applicable: read-only route; the standard request log line is enough. No amounts or names are logged.

## Decisions (owner, December 6th, 2026)

- Q1 A: operations sees spending only; `expected`, `received`, `balanceDue`, `paymentCount`, `profit` and `expectedProfit` are `null` for them (decision 29; AC-7).
- Q2 B: the summary also carries `expectedProfit` (AC-1).
- Q3 A: spending is split by category only; a cash or transfer split can come in M6-06.

## Implementation notes

- New module `src/reports/`; the adding up is `tripSummary` in `trip-summary.logic.ts`, reusing the M6-03 `paymentTotals` rule so the summary and the payments list agree.
- The run, its payments and its expenses are read in one `$transaction`; the run check comes first (`404`), then the operations assignment check (`403`), as M6-02.
- Payment figures show only to roles with `payments:read`, so no new permission key; sales never gets this far (no `reports:read:trip`).
- No migration, no new dependency. `openapi.json` adds 1 path and 3 schemas, nothing existing changed.

## Test evidence

Red (tests before the code): unit 1 file failed (`trip-summary.logic.js` missing); HTTP 10 tests failed (route answered `404 Cannot GET`; the route audit was missing the new path).

Green (after the code): unit 5 of 5 in `trip-summary.logic.spec.ts`; HTTP 10 of 10 in the slice's two files. Full local run: unit 71 files, 993 tests; HTTP 61 files, 593 of 593. Lint, format check and typecheck clean.

| AC   | Level | File                                      | Test name                                   |
| ---- | ----- | ----------------------------------------- | ------------------------------------------- |
| AC-1 | unit  | `src/reports/trip-summary.logic.spec.ts`  | `received, spent, balance and both profits` |
| AC-1 | e2e   | `test/admin-trip-run-summary.e2e-spec.ts` | `full summary for accounts`                 |
| AC-2 | unit  | `src/reports/trip-summary.logic.spec.ts`  | `groups by category, sorted by amount...`   |
| AC-2 | e2e   | `test/admin-trip-run-summary.e2e-spec.ts` | `spent by category, highest first`          |
| AC-3 | e2e   | `test/admin-trip-run-summary.e2e-spec.ts` | `totals equal the list rows; archived out`  |
| AC-4 | unit  | `src/reports/trip-summary.logic.spec.ts`  | `negative profit is a loss`                 |
| AC-4 | e2e   | `test/admin-trip-run-summary.e2e-spec.ts` | `a loss is a negative profit`               |
| AC-5 | both  | both files                                | `no quotation, no rows: nulls and zeros`    |
| AC-6 | e2e   | `test/admin-trip-run-summary.e2e-spec.ts` | `deactivated category still listed`         |
| AC-7 | unit  | `src/reports/trip-summary.logic.spec.ts`  | `without payment access ... null`           |
| AC-7 | e2e   | `test/admin-trip-run-summary.e2e-spec.ts` | `operations assigned only, no payment data` |
| AC-8 | e2e   | `test/admin-trip-run-summary.e2e-spec.ts` | `archived run 404, any status allowed`      |
| AC-9 | e2e   | `test/admin-trip-run-summary.e2e-spec.ts` | `each role allowed or forbidden`            |
| AC-9 | e2e   | `test/route-permissions.e2e-spec.ts`      | `every admin and me route has a permission` |
