# M6-02b Expense day totals: notes

Drafted December 11th, 2026. Spec `docs/specs/M6/M6-02b-expense-day-totals.spec.md`.

## Why this slice

- Web M6-04 Q1 A (owner, December 11th, 2026): the Expenses tab heads each day with "5 expenses · PKR 39,600", and
  AGENTS.md in both repos says totals are never worked out in the browser. With pages of 50, the web cannot add up
  a day that spans two pages anyway.
- The web's Expenses tab is built without these figures and waits for this slice, then `npm run generate:type`.

## Found while drafting

- `ExpensesService.list` already reads the total and the page in one `$transaction`; the days can join it.
- Prisma `groupBy` groups by a column, not by an expression, and the day is the Pakistan date of `spent_at`, so a
  raw grouped query (`spent_at AT TIME ZONE 'Asia/Karachi'`) is the likely way. A Prisma tagged template keeps the
  run id and filters as parameters, not text.
- The `from` and `to` filters already use `pakistanDayStart` and `pakistanDayEnd` from `expenses.logic.ts`.
- Trip run dates are returned as `YYYY-MM-DD` (`toDateOnly`), so `date` uses the same shape.
- Index `@@index([tripRunId, spentAt])` exists; no migration.
- `deletedAt: null` is in the list's filter; the days must use it too (AC-5).

## Owner answers

No open questions: the shape was asked for in web M6-04 (Q1 A). Approved by the owner on December 11th, 2026 ("1 a,2 a, 3 a - approved", given with web M6-04b's answers).

## Built (December 11th, 2026)

- Not raw SQL after all: the list's transaction reads the matching rows' `spentAt` and `amount` and the pure
  `expenseDays` groups them. Simpler to read and test, and a run's expenses are few (hundreds at most).
- Pakistan has no daylight saving, so the day is `spentAt` plus 5 hours, the same rule as `pakistanDayStart`.
