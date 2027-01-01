# M6-02b Expense day totals

Status: implemented
Repo: api
Related spec: API `M6-02` (expenses, implemented), `M6-05` (trip summary); web `M6-04-expense-list-and-receipt-viewer` (Q1 A)
Drafted: December 11th, 2026
Approved: December 11th, 2026 (owner)
Implemented: December 11th, 2026
Notes: `docs/specs/M6/m6-02b-expense-day-totals.notes.md`

## Goal

The expenses list also says, for each Pakistan day, how many expenses there were and what they cost, so the web's
day headings ("5 expenses · PKR 39,600") come from the API and the browser adds nothing up.

## Non-goals

- No change to the rows, the filters, the order, the paging or who may read the list (API M6-02).
- No days on any other list (payments, reports). No paging of `days`.
- No migration; no new endpoint.

## Acceptance criteria

AC-1 Days on the list
Given the Hunza run has 3 expenses on December 10th, 2026 (PKR 39,600) and 2 on December 9th (PKR 15,000)
When staff list its expenses
Then the answer has `days`: `{ date: "2026-12-10", count: 3, amount: 39600 }`, then the 9th; newest day first.

AC-2 Every matching row, not only the page
Given 64 expenses over 6 days
When page 2 of 50 is asked
Then `days` is the same as on page 1 and covers all 64 expenses.

AC-3 Filters apply
Given `categoryId`, `paymentMethod`, `from` or `to` is sent
When the list answers
Then `days` counts only the expenses the filters match; a day with no match is left out.

AC-4 Pakistan days
Given one expense at 11:30 PM on December 9th and one at 12:10 AM on December 10th (Pakistan time)
When the list answers
Then the first counts on `2026-12-09` and the second on `2026-12-10`, though both are December 9th in UTC.

AC-5 Archived rows left out
Given an archived expense on December 10th
When the list answers
Then it is in neither the day's count nor its amount.

AC-6 Matches the summary
Given no filters
When the list and the trip summary (M6-05) are read
Then the counts add up to `expenseCount` and the amounts to `spent`.

AC-7 Nothing yet
Given a run with no expenses, or filters that match none
When the list answers
Then `days` is an empty list.

## Affected modules

- `src/expenses/`: the list in the service, a new `ExpenseDayTotalDto` in `dto/expense-response.dto.ts`, the day
  rule in `expenses.logic.ts` if one is needed.
- `openapi.json` re-exported.

## API contract

| Method and path (operation)                                        | Request           | Responses                                                         |
| ------------------------------------------------------------------ | ----------------- | ----------------------------------------------------------------- |
| `GET /api/v1/admin/trip-runs/:id/expenses` (`listTripRunExpenses`) | unchanged (M6-02) | `200` `{ data, meta, days }`; `400`, `401`, `403`, `404` as M6-02 |

`days`: a list of `{ date, count, amount }`. `date` is the Pakistan day as `YYYY-MM-DD` (as a trip run's dates);
`count` and `amount` are whole numbers; `amount` is whole PKR. Required on every answer; `[]` when empty.

## Data and transaction behavior

- The days use the same filters as the rows (run, not archived, category, method, `from` and `to` as M6-02).
- The rows, the total and the days are read together in one transaction, so they always agree.
- Read only; nothing is written. The existing index on run and `spentAt` serves the grouping.

## Authorization behavior

Unchanged from API M6-02: whoever may list a run's expenses gets its days; operations only on its assigned runs
(`403`), sales and customers `403`, guests `401`.

## Error behavior

Unchanged from API M6-02. A bad filter still answers `400` before anything is read.

## Observability behavior

No new logging. Reads are not logged.

## Assumptions

- A day's date is the Pakistan calendar day of `spentAt`, the same rule as the `from` and `to` filters.
- Adding a required field to the answer is safe: the only reader is the web, which regenerates its client.

## Implementation notes

- `expenseDays` in `expenses.logic.ts` groups the matching rows' `spentAt` and `amount` by Pakistan day (UTC+5, as
  the `from` and `to` filters); a run has at most a few hundred expenses, so no raw SQL is needed.
- The third read in the list's transaction selects only `spentAt` and `amount`. No migration.

## Test evidence

Red (tests before the code): e2e 6 tests failed, `days` was `undefined` (AC-1 to AC-7); unit 3 tests failed,
`expenseDays` missing.

Green (after the code): `npm run ci:local` lint, format check and typecheck clean; unit 83 files, 1102 tests; HTTP
68 files, 681 of 681. `openapi:export` adds `ExpenseDayTotalDto` and `days` on `ExpenseListDto`, nothing else
changed; the drift check passes once `openapi.json` is committed.

| AC               | Level | File                                      | Test name                                                |
| ---------------- | ----- | ----------------------------------------- | -------------------------------------------------------- |
| AC-1, AC-7       | e2e   | `test/admin-expenses.e2e-spec.ts`         | `days: count and amount per day, newest first; empty`    |
| AC-2             | e2e   | `test/admin-expenses.e2e-spec.ts`         | `days cover every page`                                  |
| AC-3             | e2e   | `test/admin-expenses.e2e-spec.ts`         | `days follow the filters`                                |
| AC-4             | e2e   | `test/admin-expenses.e2e-spec.ts`         | `days split at Pakistan midnight`                        |
| AC-5             | e2e   | `test/admin-expenses.e2e-spec.ts`         | `archived expense not in the days`                       |
| AC-6             | e2e   | `test/admin-trip-run-summary.e2e-spec.ts` | `days add up to expenseCount and spent`                  |
| AC-1, AC-4, AC-7 | unit  | `src/expenses/expenses.logic.spec.ts`     | `Pakistan day of a spentAt`; per day, newest first; none |
