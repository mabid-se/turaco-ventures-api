# M9-01 Trip cost calculator

Status: implemented
Repo: api
Related spec: API `M4-03-quotation-crud-and-preview` (same preview idea), `M3-05-trips-crud`; web M9-01 (not written yet)
Drafted: December 30th, 2026
Approved: December 30th, 2026 (owner, in chat: "keep suggestions approved", the recommended answer to every question)
Notes: `docs/specs/M9/m9-01-trip-cost-calculator.notes.md` (the Excel sheet compared, reasons)

## Goal

The owner works out what a trip costs a person in the app instead of in Excel, types the selling price beside it and sees the profit.

## Non-goals

- The app never suggests, rounds up or sets a selling price (owner, December 27th, 2026).
- No link to saved hotel and vehicle rates, and no comparison with the real expenses of a trip run. Prices are typed, as in the sheet.
- No different trip price for each departure city on the website or in quotations (Q1). The web screens are the web slice.

## How a cost is worked out

A trip has any number of cost versions, such as "Summer 2025, coaster". A version has its days, paying guests, staff, vehicles, km a litre and petrol price, and these lines:

| Line type          | Example       | Calculation                               |
| ------------------ | ------------- | ----------------------------------------- |
| `per_day`          | Booking       | price x vehicles x days                   |
| `fuel`             | Fuel          | km / km a litre x petrol price x vehicles |
| `fixed`            | Tax and tolls | the amount                                |
| `per_person_day`   | Food          | price x people x days                     |
| `per_person_night` | Hunza hotel   | price x people x nights                   |
| `per_unit`         | Jeeps         | price x quantity                          |
| `per_person`       | BBQ, others   | price x people                            |

- People means paying guests plus staff, or only the paying guests if the line says so (Q3).
- Cost a person = total / paying guests. Each other city adds its extra km as fuel, plus a fixed amount.

## Acceptance criteria

AC-1 Cost a person
Given the sheet's first Neelum version (3 days, 21 paying, no staff), when it is worked out,
then the total is 243,010 and the cost a person is 11,572 from Islamabad and 13,896 from Lahore (Q2).

AC-2 Staff are counted, but do not pay
Given 21 paying guests and 3 staff for 5 days, when food is 1,850, then food costs 222,000 (24 people) and the total is still divided by 21.

AC-3 Selling price and profit
Given AC-1, when the owner types 13,500 and 15,000, then the profit a person is 1,928 and 1,104.
Below cost, the profit is negative; without a selling price, it is empty.

AC-4 Preview
Given a version being typed, when a preview is asked for, then it returns every line total and result, and saves nothing.

AC-5 Versions
Given a trip, when the owner saves, changes, copies or archives a version, then the other versions stay as they are. A copy is named "Summer 2025 (copy)".

AC-6 Warnings (Q4)
Given 7 days and hotel nights that add up to 9, when it is worked out, then it warns "Hotel nights add up to 9; a 7-day trip has 6".
It also warns when the version's days differ from the trip's. A version with warnings can be saved.

AC-7 Use this price (Q1)
Given a saved selling price, when the owner uses it, then it becomes the trip's price, and the version shows when and which price was used.
Nothing else ever changes the trip's price from here. Saved quotations and departures with their own price keep theirs.

AC-8 Other companies' prices (Q6)
Given a trip, when the owner saves a list of companies (name, price, optional city and note), then it returns them with their average.

AC-9 Only the super admin
Given any other role, when it calls these routes, then it is refused. No other route, PDF or public page returns a cost.

AC-10 Backup
Given the new tables, when the nightly backup check runs, then it knows them and reports no false failure.

## Affected modules

- New `src/trip-costs/`, with the calculation in one pure file.
- `src/auth/permissions.ts`, `prisma/schema.prisma`, `src/tools/backup/` (AC-10), `openapi.json`. No new package.

## API contract

| Method and path                        | Request                          | Responses                                          |
| -------------------------------------- | -------------------------------- | -------------------------------------------------- |
| `GET /admin/trips/:id/costs`           | none                             | `200` trip price, versions with results, companies |
| `POST /admin/trips/:id/costs`          | version, lines, cities           | `201` version with results; `400` `404`            |
| `PUT /admin/trips/:id/company-prices`  | the whole list, up to 30         | `200` list and average; `400` `404`                |
| `POST /admin/trip-costs/preview`       | as create, plus `tripId`         | `200` results and warnings; `400` `404`            |
| `GET /admin/trip-costs/:id`            | none                             | `200` version with results; `404`                  |
| `PATCH /admin/trip-costs/:id`          | changed fields; lists sent whole | `200` version with results; `400` `404`            |
| `POST /admin/trip-costs/:id/duplicate` | none                             | `201` the copy; `404`                              |
| `POST /admin/trip-costs/:id/use-price` | `cityId`                         | `200` version and new trip price; `400` `404`      |
| `DELETE /admin/trip-costs/:id`         | none                             | `200` archived version; `404`                      |

## Data and transaction behavior

- Migration `m9_01_trip_costs`: four new tables, for versions, lines, cities and other companies' prices. It only adds; no saved data changes.
- Results are worked out on each read, never stored or accepted from the browser. Only the price used and its date are kept.
- A version saves with its lines and cities, or not at all. "Use this price" changes the trip and the version together.
- Archived versions stay in the database. Saving a list replaces the old one, as with quotation lines.

## Authorization behavior

New keys `trip-costs:read`, `:create`, `:update` and `:delete`, for `super_admin` only. Other roles get `403`, a guest `401`.

## Error behavior

- `400` with the field: no paying guests, km a litre of 0, a negative or part-rupee price, over 40 lines or 10 cities, or a repeated city.
- Using a price on a city without one: `400` "Type a selling price first". Archived trip or version: `404`.

## Observability behavior

Saves, archives and used prices log the version id, trip id and actor id, never an amount. No audit log entry: admins can read that log, and costs are not for them.

## Assumptions

- A new version starts with the sheet's lines, empty; the owner can add, rename, reorder or remove lines.
- Km a litre is a whole number, as in the sheet. "Hotel nights" are the nights of all `per_person_night` lines added up.
- The main city is one of the cities, with 0 extra km. Saving the cities again gives them new ids.
- Vehicles in one version are all alike. Vehicle and food days are always the version's days, so Sharan's 3 vehicle days on a 2-day trip cannot happen.

## Open questions

None. The answers are below.

## Decisions (owner, December 30th, 2026)

- Q1 A: the owner picks which city's price becomes the trip's price. A price for each city is a later slice of its own.
- Q2 A: the cost a person is shown to the nearest rupee.
- Q3 A: a line counts guests and staff, and can be switched to paying guests only.
- Q4 A: hotel nights that do not add up give a warning; the version still saves.
- Q5 A: only for trips in the app. Quotations without a trip can be a later slice.
- Q6 A: one list of other companies' prices for each trip.
- Q7 A: the owner types in the versions still in use; nothing is imported.
- Q8 A: one petrol price for each version, also for the extra km.

## Test evidence

Built December 31st, 2026 on branch `M9-01-TripCostCalculator`, tests first. Red: 28 unit and 25 HTTP tests failed because the calculation,
permissions and routes did not exist yet. Green: see the summary in `docs/PROGRESS.md`.

| AC           | Level       | File                                                          | Test                                               |
| ------------ | ----------- | ------------------------------------------------------------- | -------------------------------------------------- |
| AC-1 to AC-3 | unit        | `src/trip-costs/trip-costs.logic.spec.ts`                     | each line type, Neelum, staff, profit, loss        |
| AC-4, AC-5   | HTTP        | `test/trip-costs.e2e-spec.ts`                                 | preview saves nothing; save, change, copy, archive |
| AC-6         | unit + HTTP | both files above                                              | nights, days, still saved                          |
| AC-7         | HTTP        | `test/trip-costs-use-price.e2e-spec.ts`                       | trip price, date, no price, quotation unchanged    |
| AC-8         | unit + HTTP | both files of AC-1 and AC-4                                   | list replaced, average, empty list                 |
| AC-9         | HTTP        | `test/role-matrix.e2e-spec.ts`, `test/trip-costs.e2e-spec.ts` | every role and guest; trip responses hold no cost  |
| AC-10        | unit        | `src/tools/backup/backup.logic.spec.ts`                       | new list tables may shrink                         |
