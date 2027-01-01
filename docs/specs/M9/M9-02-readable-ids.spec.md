# M9-02 Readable ids in addresses

Status: implemented
Repo: api
Related spec: API `M2-13` (lead numbers), `M3-09` (vendor codes), `M4-03` (quotation numbers); web M9-02 (not written yet)
Drafted: December 31st, 2026
Approved: December 31st, 2026 (owner, in chat)
Notes: `docs/specs/M9/m9-02-readable-ids.notes.md` (reasons, the web address rule, full list of routes)

## Goal

Staff and customers see `/admin/hotels/pine-park-shogran` instead of `/admin/hotels/6124bc8a-...`. The API finds each item by its readable id as well as by its long id.

## Non-goals

- The long id stays inside the database and in responses. Nothing is renumbered.
- Ids in request bodies and list filters stay long ids; they are not page addresses.
- Items with no page of their own (rates, room types, departures, payments, reviews, staff) keep the long id.
- The web addresses change in the web slice.

## Readable ids

| Item              | In an address       | Response field |
| ----------------- | ------------------- | -------------- |
| Destination, trip | `hunza` (today's)   | `slug`         |
| Hotel, vehicle    | `pine-park-shogran` | `slug` (new)   |
| Lead              | `TV-2611-58`        | `leadNumber`   |
| Quotation         | `QT-2026-0001`      | `number`       |
| Vendor            | `TVN-001`           | `code`         |
| Trip run          | `TR-2026-0001`      | `number` (new) |
| Booking request   | `BR-2026-0001`      | `number` (new) |
| Expense (Q3)      | `EX-2026-0001`      | `number` (new) |

A lead is still shown as `TV 2611.58`. Only its address uses dashes, because the web app's sign-in check skips addresses with a dot.

## Acceptance criteria

AC-1 Open by readable id
Given any item in the table, when it is asked for by its readable id, then the answer is the same as for its long id. Capital and small letters both work.

AC-2 Every action too
Given a readable id, when any route with that item in its address is called (change, archive, PDF, notes, expenses), then it works as with the long id.

AC-3 Old addresses
Given a saved address with a long id, when it is opened, then it still works.

AC-4 New hotels and vehicles (Q1)
Given a hotel "Pine Park Shogran", when it is saved, then its slug is `pine-park-shogran`; a second one gets `pine-park-shogran-2`.
Renaming it keeps the slug. An archived item keeps its slug too, so no one else gets it.

AC-5 New numbers (Q2)
Given a new trip run, booking request or expense, when it is saved, then it gets the next number of its year.
Two saved at the same moment get different numbers. A number is never reused.

AC-6 Items saved before
Given the items already in the database, archived ones too, when the migration runs, then each has a slug or number, oldest first. Nothing else changes.

AC-7 Links between items
Given a response that names another item from the table (such as a quotation naming its lead), then it also gives that item's readable id, so the web can link to it.

AC-8 Guessing gives nothing
Given a customer, when they open another customer's `BR-2026-0002` or `QT-2026-0002`, then the answer is the same `404` as for one that does not exist.
A sales user gets the same for a lead or quotation that is not theirs.

AC-9 Reserved words
Given a hotel, vehicle, trip or destination named "New" or "Creators", when it is saved, then it gets `new-2` or `creators-2`, because those addresses are already pages or routes.
A typed slug with one of these words is refused.

AC-10 Search by number (Q4)
Given `TR-2026-0004` or `BR-2026-0007`, when staff type it in that list's search, then the item is found.

## Affected modules

- One shared address reader in `src/common/`, used by the routes of all items in the table.
- `src/hotels/`, `src/vehicles/`, `src/trip-runs/`, `src/booking-requests/`, `src/expenses/`: new slug or number.
- `src/trips/`, `src/destinations/` (AC-9), response shapes that name another item (AC-7), `prisma/schema.prisma`, `openapi.json`. No new package.

## API contract

No new route. What changes:

| Where                                                        | Change                                  |
| ------------------------------------------------------------ | --------------------------------------- |
| `/admin/{item}/:id` and every route below it                 | `:id` is the long id or the readable id |
| `/me/quotes/:id`, `/me/booking-requests/:id`, below          | same                                    |
| Hotel, vehicle, trip run, booking request, expense responses | new `slug` or `number`                  |
| Responses that name another item                             | that item's `slug`, `number` or `code`  |

## Data and transaction behavior

- Migration `m9_02_readable_ids`: a unique slug on hotels and vehicles; a unique number on trip runs, booking requests and expenses; one new counter table for each kind of number.
- It fills in the existing rows, then requires the column. It only adds.
- The number is given out in the same transaction that saves the item, as for quotations. The year is the Pakistan year.

## Authorization behavior

No permission changes. The readable id is only turned into the long id after the role check. Every ownership check then runs as today (AC-8).

## Error behavior

- Unknown or wrongly typed id: `404` with the item's usual message. Today a wrongly typed id gives `400`; an unknown slug cannot be told apart from it.
- Reserved typed slug: `400` on `slug`, "This word is reserved. Choose another slug".

## Observability behavior

Logs keep the long id, so old and new log lines match. No audit entry changes.

## Assumptions

- Staff can still edit the slug of a trip or destination. The old slug then stops working, as on the website today; the long id keeps working.
- A name without letters or numbers in English gives `hotel` or `vehicle`, then `hotel-2`.
- For a few minutes during the release, the old version cannot save new hotels, vehicles, trip runs, booking requests or expenses. Release at a quiet hour.

## Open questions

None. The answers are below.

## Decisions (owner, December 31st, 2026)

- Q1 A: a renamed hotel or vehicle keeps its slug, and nobody types slugs for them.
- Q2 A: `TR-2026-0001` and `BR-2026-0001`, starting again each year.
- Q3 A: expenses get a number too, `EX-2026-0001`.
- Q4 A: the trip run and booking request searches find an item by its number.

## Test evidence

Built December 31st, 2026 on branch `M9-02-ReadableIds`, tests first. Red: a readable id was answered `400` "uuid is expected", and the new fields, numbers and migration did not exist. Green: see the summary in `docs/PROGRESS.md`.

| AC         | Level       | File                                                                              | Test                                                 |
| ---------- | ----------- | --------------------------------------------------------------------------------- | ---------------------------------------------------- |
| AC-1, AC-3 | unit + HTTP | `src/common/readable-id/readable-id.logic.spec.ts`, `test/readable-ids`           | all ten items by both ids, any letter case           |
| AC-2       | HTTP        | `test/readable-ids.e2e-spec.ts`                                                   | change, routes below and archive for each item       |
| AC-4, AC-9 | unit + HTTP | `src/common/slug/slug.logic.spec.ts`, `test/readable-ids-new-items`               | second name, rename, archived, reserved              |
| AC-5       | unit + HTTP | `src/common/numbering/yearly-number.logic.spec.ts`, `test/readable-ids-new-items` | next number, two at once, new year                   |
| AC-6       | HTTP        | `test/readable-ids-migration.e2e-spec.ts`                                         | old rows filled in, counters carry on                |
| AC-7       | unit + HTTP | `src/dashboard/insights.logic.spec.ts`, `test/readable-ids-new-items`             | linked items carry their readable id                 |
| AC-8       | HTTP        | `test/readable-ids.e2e-spec.ts`                                                   | other customer, other sales user, guest, wrong roles |
| AC-10      | HTTP        | `test/readable-ids-new-items.e2e-spec.ts`                                         | found by number                                      |

## Build notes

- The existing tests that expected `400` for a wrongly typed id of these items now expect `404` (see Error behavior).
- Unchanged: ids inside a quotation item's saved choices, the public hotel and vehicle answers, and the CSV report.
