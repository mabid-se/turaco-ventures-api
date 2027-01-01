# M4-02 Quotation pricing logic

Status: implemented
Repo: api
Related spec: API `M3-03-hotels-room-types-and-rates` and `M3-04-vehicles-and-rates` (rates, cost price, Q4 left for this slice); next `M4-03-quotation-crud-and-preview` (uses these functions)
Drafted: November 30th, 2026
Approved: November 30th, 2026 (owner)
Implemented: November 30th, 2026
Notes: `docs/specs/M4/m4-02-pricing-logic.notes.md` (owner Q&A)
Tests: first (unit only), see Test evidence

## Goal

One pure pricing module that turns quotation lines into line totals, subtotal, discount and total, exactly as section 10 says. It also locks the margin formula (decision 25) so M4-03 can save and preview quotations.

## Non-goals

- No endpoint, no table, no migration: preview and saving are M4-03; numbering is M4-04.
- No database reads: callers pass the rates, trip and departure prices in.
- No change to the public "From" price on cards (Q3 A).
- No percentage rules (service charge, tax) and no per-night season split.

## Acceptance criteria

AC-1 Worked example (section 10)
Given hotel 3 rooms x 4 nights at PKR 8,000, a coaster 1 vehicle x 5 days at PKR 30,000, an extra 1 x PKR 10,000 and a PKR 6,000 discount
When the quotation is priced
Then line totals are 96,000, 150,000 and 10,000; subtotal 256,000; total 250,000.

AC-2 Quantity per line kind
Given a hotel, vehicle, trip and extra line
When each is priced
Then quantity is rooms x nights, vehicles x days, travellers (adults plus children) and the extra's own quantity.

AC-3 Rate on the right day
Given rates with and without dates, and a travel start date (or, without one, the quotation date)
When a hotel or vehicle line is priced
Then it uses a rate valid on that day (both ends included); a dated rate outside the range is never used. When a dated and an always-valid rate both fit, the dated one wins (Q3 A).

AC-4 Trip price
Given a trip line with or without a departure
When it is priced
Then the unit price is the departure's `price_override` when set, else the trip's `base_price`.

AC-5 Staff override a unit price
Given a line with a staff unit price
When it is priced
Then that price replaces the looked-up one for this line only; it also works when no rate is valid that day.

AC-6 Snapshot
Given any priced line
When the result is returned
Then each line carries its own name, quantity, unit price and line total, so a later rate change cannot alter it.

AC-7 Discount rules
Given a discount
When it is 0 or up to the subtotal, the total is subtotal minus discount; above the subtotal it is refused (Error behavior).

AC-8 Edge cases
Given no lines, or a hotel/vehicle line with no valid rate and no override, or a negative, decimal or zero quantity
When priced
Then no lines gives 0, 0, 0; the other two are refused with the line number.

AC-9 Same inputs, same total
Given the same lines, rates and dates
When priced twice in any order of rates
Then the result is identical.

AC-10 Margin (decision 25, Q1 A, Q2 A)
Given every line has a cost (a rate's `cost_price`)
When priced
Then the result also gives `costTotal` and `margin = total - costTotal`; the discount lowers the margin.

AC-11 Cost unknown (Q2 A)
Given at least one line without a cost (an extra, a trip, or a rate without `cost_price`)
When priced
Then `costTotal` and `margin` are both `null` for the whole quotation.

AC-12 Child price on a trip (Q4 A)
Given 2 adults at PKR 45,000 and 2 children with a staff child price of PKR 30,000
When priced
Then two lines: `<trip> (adults)` 2 x 45,000 and `<trip> (children)` 2 x 30,000. Without a child price: one line of 4.

## Affected modules

- New `src/quotations/pricing.ts` (pure) and `pricing.spec.ts`, as AGENTS.md names them.
- Reads the shape of `hotel_rate`, `vehicle_rate`, `trip.base_price`, `departure.price_override`; changes none.

## API contract

Not applicable: no route. M4-03 exposes the result through `POST /admin/quotations/preview` and hides cost fields from everyone but `super_admin`.

## Data and transaction behavior

Not applicable: pure functions, no database. Money is whole PKR integers in and out. M4-03 saves the snapshot, including each line's cost, in one transaction.

## Authorization behavior

Not applicable: no route. Rule for M4-03: `costTotal` and `margin` go only to `super_admin` (decision 30); `admin`, `sales`, `operations`, `accounts`, customers and the public never get them.

## Error behavior

The functions return a refusal with the field; M4-03 turns it into `400` `Validation failed`.

| Case                           | Field               | Message                                              |
| ------------------------------ | ------------------- | ---------------------------------------------------- |
| Discount above subtotal (AC-7) | `discount`          | `The discount cannot be more than the subtotal`      |
| No rate on the day (AC-8)      | `items.<n>`         | `No rate for Deluxe Room on May 12th, 2026`          |
| Bad quantity or price (AC-8)   | `items.<n>.<field>` | `Use a whole number of 1 or more` (price: 0 or more) |

The date in a message uses the one `formatDate` helper.

## Observability behavior

Not applicable: pure functions log nothing; M4-03 logs quotation ids only.

## Assumptions

- A hotel or vehicle stay uses the one rate valid on the travel start date for every night or day (section 10).
- Extra lines and trip lines have no cost price in this slice.
- Results stay well inside safe integers; M4-03's DTO caps quantities and prices.

## Decisions (owner, November 30th, 2026)

- Q1 A: sell prices stay as staff set them; margin = total - cost total, owner-only, for reporting (AC-10).
- Q2 A: one line without a cost makes the whole margin unknown (AC-11).
- Q3 A: the dated rate wins in quotations; public cards keep "lowest valid today" (AC-3).
- Q4 A: a child price splits a trip into an adults line and a children line (AC-12).

## Implementation notes

- `priceQuotation` returns `{ ok: true, price }` or `{ ok: false, issue: { field, message } }` (the first problem found), so M4-03 can answer `400` with that field.
- Each priced line carries `unitCost` (`null` when unknown); M4-03 saves it with the snapshot and shows it only to `super_admin`.
- `pickRate` is exported for M4-03 and keeps the result the same whatever order rates arrive in (dated first, then the lower price).
- A negative or decimal discount is refused on `discount` with `Use a whole number of 0 or more`.

## Test evidence

Red (before the code): `npx vitest run src/quotations` against a stub: `Tests 16 failed | 1 passed (17)`, failures such as `expected a price, got {"field":"stub"}` and `expected undefined to be 18000`. AC-9 passed by accident (two stub results are equal); it is meaningful after green.

Green (after the code):

- `src/quotations/pricing.spec.ts`: `Tests 17 passed (17)`. Unit suite: 51 files, 814 tests passing.
- e2e full run (111 minutes): 183 passed, 79 failed, 134 skipped, all failures database errors or timeouts (`Invalid prisma.user.findFirst()` with no message, `Test timed out`); no app file imports the new code. Rerun once the database answered: `health`, `vendors-admin`, `vehicle-rates` 28 of 28.
- `npm run lint`, `format:check`, `typecheck` clean; `openapi:export` leaves `openapi.json` unchanged (no route).

Plan:

| AC    | Level | File                             | Test name                                          |
| ----- | ----- | -------------------------------- | -------------------------------------------------- |
| AC-1  | unit  | `src/quotations/pricing.spec.ts` | `worked example totals 250,000`                    |
| AC-2  | unit  | `src/quotations/pricing.spec.ts` | `quantity per line kind`                           |
| AC-3  | unit  | `src/quotations/pricing.spec.ts` | `picks the rate valid on the travel or quote date` |
| AC-4  | unit  | `src/quotations/pricing.spec.ts` | `trip uses departure override, else base price`    |
| AC-5  | unit  | `src/quotations/pricing.spec.ts` | `staff unit price replaces the looked-up price`    |
| AC-6  | unit  | `src/quotations/pricing.spec.ts` | `each line carries its snapshot`                   |
| AC-7  | unit  | `src/quotations/pricing.spec.ts` | `discount up to subtotal; above is refused`        |
| AC-8  | unit  | `src/quotations/pricing.spec.ts` | `no lines, missing rate and bad numbers`           |
| AC-9  | unit  | `src/quotations/pricing.spec.ts` | `same inputs give the same result`                 |
| AC-10 | unit  | `src/quotations/pricing.spec.ts` | `cost total and margin after discount`             |
| AC-11 | unit  | `src/quotations/pricing.spec.ts` | `one uncosted line makes the margin unknown`       |
| AC-12 | unit  | `src/quotations/pricing.spec.ts` | `child price splits the trip into two lines`       |
