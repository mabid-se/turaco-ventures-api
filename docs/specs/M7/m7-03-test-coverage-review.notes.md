# M7-03 notes: test coverage review

## Baseline (December 6th, 2026, before the build)

Unit tests only (`npx vitest run --coverage`, 77 files, 1037 tests). The report covers only the 96 files the unit tests load, out of about 390 source files; the combined unit + HTTP number is measured in the build (AC-1).

- Statements 96.38%, branches 92.14%, functions 95.78%, lines 96.38% (loaded files only).

`*.logic.ts` files under 90% (lines / branches):

| File                                               | Lines | Branches |
| -------------------------------------------------- | ----- | -------- |
| `src/booking-requests/booking-requests.logic.ts`   | 90    | 75       |
| `src/booking-requests/booking-status.logic.ts`     | 63.63 | 25       |
| `src/common/format/format-date.logic.ts`           | 92.3  | 78.26    |
| `src/common/listing/list-filter.logic.ts`          | 90    | 81.81    |
| `src/common/listing/public-listing.logic.ts`       | 100   | 87.5     |
| `src/dashboard/insights-groups.logic.ts`           | 92.85 | 88.88    |
| `src/destinations/attractions.logic.ts`            | 88.23 | 90.47    |
| `src/destinations/destination-validation.logic.ts` | 80.3  | 72.5     |
| `src/destinations/destinations.logic.ts`           | 86.79 | 76.19    |
| `src/hotels/hotels.logic.ts`                       | 100   | 86.36    |
| `src/leads/lead-details.logic.ts`                  | 93.75 | 80.76    |
| `src/public/hotels/public-hotels.logic.ts`         | 100   | 50       |
| `src/quotations/public-quote.logic.ts`             | 100   | 83.33    |
| `src/reviews/reviews.logic.ts`                     | 96    | 80       |

Logic files with no co-located `*.logic.spec.ts`:

- `src/dashboard/insights-groups.logic.ts`
- `src/destinations/destination-audit.logic.ts`
- `src/destinations/destination-validation.logic.ts`
- `src/profile/profile-fields.logic.ts`

## Existing checks found

- `test/route-permissions.e2e-spec.ts` already proves every `/admin` and `/me` route declares a permission. It does not call the routes as each role; AC-5 adds that.
- `src/auth/permissions.spec.ts` unit tests the role map itself.
- Sequence concurrency already tested: receipt numbers (`admin-payments-concurrency`), quotation numbers (`quotations-create` AC-1), destination slugs, lead capture duplicates.
- CI runs `test:unit` and `test:e2e` without coverage today.

## Critical flows map (AC-7)

Every flow already had an HTTP test; none was added.

| Flow               | Test file                              | Test name                                                       |
| ------------------ | -------------------------------------- | --------------------------------------------------------------- |
| Quote request      | `test/public-lead-capture.e2e-spec.ts` | AC-1 creates exactly one website lead from a trip quote request |
| Login              | `test/auth.e2e-spec.ts`                | AC-7 verifies the email and then allows email/password sign-in  |
| Quotation creation | `test/quotations-create.e2e-spec.ts`   | AC-1 creates a priced draft with its number                     |
| Expense add        | `test/admin-expenses.e2e-spec.ts`      | AC-3 adds an expense; spentAt defaults to now                   |
| Payment record     | `test/admin-payments.e2e-spec.ts`      | AC-1 records a payment; paidAt defaults to now                  |

## Gap checklist (AC-8)

Every item already had a test; none was added.

| Item                                                   | Test file                                                              | Test name                                               |
| ------------------------------------------------------ | ---------------------------------------------------------------------- | ------------------------------------------------------- |
| Quotation totals ignore a client total                 | `test/quotations-create.e2e-spec.ts`                                   | AC-1 creates a priced draft (sends `total: 1`)          |
| Quotation items keep the name and price snapshot       | `test/quotations-create.e2e-spec.ts`                                   | AC-3 later rate change keeps the snapshot               |
| Payments and expenses are archived, never deleted      | `admin-payments`, `admin-expenses`                                     | AC-8 archive (row kept with `deletedAt`)                |
| Quotations cannot be deleted                           | `test/route-permissions.e2e-spec.ts`                                   | the route list has no `DELETE` quotation route          |
| `/me` routes: customer A cannot read customer B's data | `me-quotes`, `me-booking-requests`, `me-reviews`, `me-itineraries`     | two customers never see each other's                    |
| Public routes never return unpublished data            | `public-destinations`, `public-hotels-vehicles`, `public-lead-capture` | excludes unpublished and archived                       |
| Two payments at once get different receipt numbers     | `test/admin-payments-concurrency.e2e-spec.ts`                          | AC-3 two at once get two numbers                        |
| Two quotations at once get different numbers           | `test/quotations-create.e2e-spec.ts`                                   | AC-1 two quotations saved at once get different numbers |
| Trip summary totals match the recorded money           | `test/admin-trip-run-summary.e2e-spec.ts`                              | AC-3 totals equal the list rows; archived out           |

## Owner decisions (December 6th, 2026)

The owner answered "a all", taking every recommendation:

- Q1 A: CI fails below the floors, so they stay real after launch (options were B: CI prints only, C: local only).
- Q2 A: one table test reads the routes and `permissions.ts` and checks every role, so a new route cannot be forgotten (B was adding role cases by hand per feature file).
- Q3 A: "let through" means not `401`/`403`; building valid data per route (B) would double the work for little gain.
- Q4 A: a bug found by a new test is fixed in this slice when small, otherwise logged as a new slice (B was always a new slice).
