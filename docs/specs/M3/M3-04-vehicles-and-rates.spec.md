# M3-04 Vehicles and rates

Status: implemented
Repo: api
Related spec: API `M1-03` and `M1-08` (public vehicle cards read what this slice writes), `M3-02` (image list rule), `M3-03` (rate date and cost-price rules reused); web M3 vehicles admin page (not written yet)
Drafted: November 25th, 2026
Approved: November 25th, 2026 (owner, in chat: "keep suggestions and specs approved if no more questions.")
Implemented: November 25th, 2026
Notes: `docs/specs/M3/m3-04-vehicles-and-rates.notes.md`

## Goal

Operations and the super admin manage vehicles, their images and day rates through `/admin/vehicles`, without a developer. Rates follow the M3-03 date rule, and only the super admin sees or sets the vendor's cost price.

## Non-goals

- No image upload: plain `https://` URLs until `M3-07-uploads-presign`.
- No vehicle slug and no public vehicle page (same as hotels, M3-03 Q1).
- No change to the public endpoints or the public "From" price rule (M3-03 Q4; decided in M4-02).
- No restoring archived vehicles or rates. No rate picking for quotations (M4).
- No audit log table (M7); one log line per write instead.

## Acceptance criteria

- AC-1 List. Given vehicles (some unpublished, some archived), when staff call `GET /admin/vehicles`, then `200` in the pagination shape, sorted by name, archived hidden (`archived=true` lists only archived). Filters `type`, `vendorId`, `published` and `q` (any part of the name, any case) combine with AND.
- AC-2 Create. Given operations or the super admin, when they `POST /admin/vehicles` with a name, type, capacity and description, then `201` with the detail. Defaults: not published, price hidden, no features, no vendor. Text is trimmed.
- AC-3 Vendor link. Given a `vendorId` that is unknown, archived or not a `transport` vendor (Q1), when a vehicle is created or changed, then `400` on that field and nothing is saved.
- AC-4 Detail. Given a vehicle, when staff call `GET /admin/vehicles/:id`, then `200` with every field, the vendor with its `VN-` code, active images in order, and active rates (always-valid first, then by start date).
- AC-5 Update and archive. `PATCH` changes any subset; `vendorId` clears with `null`. `isPublished` and `isPricePublic` show or hide the vehicle and its "From" price on `GET /public/vehicles` at once. `DELETE` archives the vehicle (row kept); then every route on it answers `404`.
- AC-6 Images. `PUT /admin/vehicles/:id/images` replaces the ordered list with the M3-02 rule (ids kept, missing rows archived, 0 to 20 rows, `https://` only, no duplicate URL, nothing changes on a bad row). The public card follows at once.
- AC-7 Rate dates. The M3-03 AC-8 rule, per vehicle: both dates or neither, start on or before end, one always-valid rate, no two active ranges share a day (`409`).
- AC-8 Rates. `POST /admin/vehicles/:id/rates` adds a rate, `PATCH /admin/vehicle-rates/:id` changes any subset (the date check skips the rate itself), `DELETE /admin/vehicle-rates/:id` archives it.
- AC-9 Cost price. The M3-03 AC-10 rule: only the super admin sets, clears and sees `costPrice`; for other roles the key is missing (not `null`) and a body with it is `403`. Public responses never contain it.
- AC-10 Roles. Both `GET` routes allow `super_admin`, `admin`, `sales`, `operations` and `accounts`. Every write allows only `super_admin` and `operations`. Every other pair is `403`; signed out is `401`.
- AC-11 Logs. Every write logs one line with ids, enum values, field names and counts, never prices or text.

## Affected modules

- `src/vehicles/` (new module): admin controllers, services, mapper, `vehicles.logic.ts`, DTOs. `src/app.module.ts` imports it.
- `src/common/rates/`: the date rule is reused as is; the cost-price rule moves here from `src/hotels/hotels.logic.ts` so both modules share it (hotels only change an import).
- Reused unchanged: `src/common/images/`, `src/public/vehicles/`, `src/auth/permissions.ts`.
- `prisma/schema.prisma` and one migration (see Data).
- Tests: `test/vehicles-admin.e2e-spec.ts`, `test/vehicle-rates.e2e-spec.ts`, the route audit list. `openapi.json` regenerated.

## API contract

Paths under `/api/v1`, tag `Admin Vehicles`, standard error shape. Every route also answers `401`, `403`, and `400` for a bad body, query or non-UUID id.

| Route                             | Body or query                                                                     | Answers                           |
| --------------------------------- | --------------------------------------------------------------------------------- | --------------------------------- |
| `GET /admin/vehicles`             | `page`, `pageSize` (20, max 50), `q`, `type`, `vendorId`, `published`, `archived` | 200 list                          |
| `GET /admin/vehicles/:id`         | none                                                                              | 200 detail, 404                   |
| `POST /admin/vehicles`            | vehicle fields                                                                    | 201 detail                        |
| `PATCH /admin/vehicles/:id`       | any vehicle fields, at least one                                                  | 200 detail, 404                   |
| `DELETE /admin/vehicles/:id`      | none                                                                              | 200 detail with `archivedAt`, 404 |
| `PUT /admin/vehicles/:id/images`  | `{ images: [{ id?, url, caption? }] }`                                            | 200 `{ data }`, 404               |
| `POST /admin/vehicles/:id/rates`  | rate fields                                                                       | 201 rate, 404, 409                |
| `PATCH /admin/vehicle-rates/:id`  | any rate fields, at least one                                                     | 200, 404, 409                     |
| `DELETE /admin/vehicle-rates/:id` | none                                                                              | 200 with `archivedAt`, 404        |

| Field                             | Rules                                                                |
| --------------------------------- | -------------------------------------------------------------------- |
| `name`                            | required, 1 to 120 characters ("Toyota Prado"); repeats allowed (Q2) |
| `type`                            | required: `car`, `van`, `jeep`, `coaster`, `bus`                     |
| `capacity`                        | required, passenger seats, whole number 1 to 60                      |
| `description`                     | required, 1 to 1,000 characters (the public card text)               |
| `features`                        | optional, 0 to 20 lines of 1 to 60 characters, order kept            |
| `vendorId`                        | as AC-3; optional or `null`                                          |
| `isPublished`, `isPricePublic`    | optional booleans, default `false`                                   |
| `pricePerDay`                     | required, whole PKR 1 to 10,000,000 (the sell price)                 |
| `costPrice`, dates, `seasonLabel` | as M3-03 (`YYYY-MM-DD` Pakistan days; label 1 to 60 or `null`)       |

A rate answers `{ id, pricePerDay, costPrice?, validFrom, validTo, seasonLabel, archivedAt, updatedAt }`.

## Data and transaction behavior

- Migration `m3_04_vehicle_rate_cost_price`: adds nullable `vehicle_rate.cost_price` (integer). Additive; existing rates get `null`; public endpoints are not affected.
- Tables touched: `vehicle`, `vehicle_image`, `vehicle_rate`. Archiving sets `deleted_at`; nothing is hard deleted.
- Adding or changing a rate runs in one transaction that first locks the vehicle row, so two saves at the same moment cannot both pass the date check.
- Archiving a vehicle leaves its images and rates as they are (hidden with it). Old leads keep their link to it.
- The list count and rows are read in one transaction, as in hotels.

## Authorization behavior

| Routes                                 | Permission                             | Allowed                                                   | 403                                      |
| -------------------------------------- | -------------------------------------- | --------------------------------------------------------- | ---------------------------------------- |
| both `GET` routes                      | `content:read`                         | `super_admin`, `admin`, `sales`, `operations`, `accounts` | `customer`                               |
| every `POST`, `PATCH`, `PUT`, `DELETE` | `content:create`, `:update`, `:delete` | `super_admin`, `operations`                               | `admin`, `sales`, `accounts`, `customer` |
| `costPrice`, read or write             | `rates:cost-price`                     | `super_admin`                                             | everyone else (AC-9)                     |

## Error behavior

| Status | Message                                                                 | When                   |
| ------ | ----------------------------------------------------------------------- | ---------------------- |
| 400    | field `vendorId`: `Choose an active transport vendor`                   | AC-3                   |
| 400    | date messages as M3-03 (both dates or neither; end on or after start)   | AC-7                   |
| 400    | `Send at least one field to change`                                     | empty `PATCH`          |
| 403    | `Only the super admin can set the cost price`                           | AC-9                   |
| 404    | `Vehicle not found`, `Rate not found`                                   | unknown or archived id |
| 409    | `This vehicle already has an always-valid rate`                         | AC-7                   |
| 409    | `These dates overlap the rate from June 1st, 2026 to August 31st, 2026` | AC-7 (`formatDate`)    |

## Observability behavior

- One `log` line per write, for example `Vehicle rate created rateId=<uuid> vehicleId=<uuid> dated=true costPrice=set by=<uuid>`.
- Never logged: prices, cost prices, names, descriptions or features.

## Assumptions

- `capacity` counts passengers, not the driver. 60 covers the largest bus.
- Archiving is `DELETE`, as in M3-03.

## Decisions

- Q1 A: only a vendor with the `transport` type can be linked; the check runs when the link is saved.
- Q2 A: the same vehicle name may be used twice; staff tell them apart by vendor.

## Test evidence

Plan:

| AC         | Level | File                                  | Test                                                              |
| ---------- | ----- | ------------------------------------- | ----------------------------------------------------------------- |
| AC-2, AC-5 | unit  | `src/vehicles/vehicles.logic.spec.ts` | trims text, applies defaults; keeps only sent fields, null clears |
| AC-9       | unit  | `src/common/rates/` cost-price spec   | cost price shown to, and accepted from, the super admin only      |
| AC-1       | e2e   | `test/vehicles-admin.e2e-spec.ts`     | lists, hides archived, filters with AND                           |
| AC-2, AC-3 | e2e   | `test/vehicles-admin.e2e-spec.ts`     | creates; refuses a bad vendor link                                |
| AC-4, AC-5 | e2e   | `test/vehicles-admin.e2e-spec.ts`     | detail; updates, publishes on the public list, archives to 404    |
| AC-6       | e2e   | `test/vehicles-admin.e2e-spec.ts`     | replaces images; public card follows                              |
| AC-7, AC-8 | e2e   | `test/vehicle-rates.e2e-spec.ts`      | adds, changes, archives rates; overlaps and parallel saves 409    |
| AC-9       | e2e   | `test/vehicle-rates.e2e-spec.ts`      | cost price for super admin only, never public                     |
| AC-10      | e2e   | both files above, route audit         | each of six roles allowed or refused on all nine routes; 401      |
| AC-11      | e2e   | `test/vehicle-rates.e2e-spec.ts`      | log lines carry no prices or text                                 |

Results (November 25th, 2026):

- Red: the 2 unit files failed on the missing modules; HTTP 13 of 13 failed (`404`, routes missing, and the route audit missed the 9 routes).
- Green: the same tests pass. Full run: unit 727 of 727, HTTP 331 of 331. Lint, format check and typecheck clean. `openapi.json` adds 9 operations and 14 schemas and changes nothing else.
- Migration `20261124223057_m3_04_vehicle_rate_cost_price` applied to the development and test databases.

## Implementation notes

- Two thin controllers (vehicles with images, rates) and three services (vehicles, images, rates), the same split as hotels.
- A rate save locks the vehicle row (`FOR UPDATE`), so of two parallel saves for the same days one gets `409` (tested).
- The list row also carries `rateCount` (active rates), like `roomTypeCount` on hotels, so staff see a vehicle with no price.
