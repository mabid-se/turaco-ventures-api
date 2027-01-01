# M3-03 Hotels, room types and rates

Status: implemented
Repo: api
Related spec: API `M1-03` and `M1-08` (public hotel cards read what this slice writes), `M3-02` (image list rule reused), `M3-04-vehicles-and-rates` (reuses the rate date rule); web M3 hotels admin page (not written yet)
Drafted: November 22nd, 2026
Approved: November 23rd, 2026 (owner, in chat: "spec approved. run prompt b.")
Implemented: November 23rd, 2026
Tests: first (unit + HTTP e2e), see Test evidence
Notes: `docs/specs/M3/m3-03-hotels-room-types-and-rates.notes.md`

## Goal

Operations and the super admin manage hotels, their room types and nightly rates through `/admin/hotels`, without a developer. Rates follow one clear date rule, and only the super admin ever sees or sets the vendor's cost price.

## Non-goals

- No image upload: staff send plain `https://` URLs until `M3-07-uploads-presign`.
- No hotel slug and no public hotel page (Q1).
- No change to the public endpoints or to the public "From" price rule (Q4).
- No restoring archived hotels, room types or rates.
- No rate picking for quotations (M4).
- No audit log table (M7); one log line per write instead.

## Acceptance criteria

- AC-1 List. Given hotels (some unpublished, some archived), when staff call `GET /admin/hotels`, then `200` in the pagination shape, sorted by name, archived hidden (`archived=true` lists only archived). Filters `destinationId`, `vendorId`, `published` and `q` (any part of the name, any case) combine with AND.
- AC-2 Create. Given operations or the super admin, when they `POST /admin/hotels` with a name, an address and a destination, then `201` with the detail. Defaults: not published, price hidden, no stars, no amenities, no vendor. Text is trimmed.
- AC-3 Links. Given a `destinationId` that is unknown or archived, or a `vendorId` that is unknown, archived or not a `hotel` vendor (Q2), when a hotel is created or changed, then `400` on that field and nothing is saved. An unpublished destination is allowed.
- AC-4 Detail. Given a hotel, when staff call `GET /admin/hotels/:id`, then `200` with every field, the destination and vendor names, active images in order, and active room types (by name), each with its active rates (always-valid first, then by start date).
- AC-5 Update and archive. `PATCH` changes any subset; `starRating` and `vendorId` clear with `null`. `isPublished` and `isPricePublic` show or hide the hotel and its "From" price on the public list at once. `DELETE` archives the hotel (row kept); then every route on it answers `404`.
- AC-6 Images. `PUT /admin/hotels/:id/images` replaces the ordered list with the M3-02 rule: ids kept, missing rows archived, 0 to 20 rows, `https://` only, no duplicate URL, nothing changes on a bad row. The public card follows at once.
- AC-7 Room types. `POST /admin/hotels/:id/room-types` adds one, `PATCH /admin/room-types/:id` renames it or changes its capacity, `DELETE` archives it with its rates. A name this hotel already uses, in any case, is `409` (Q3). An archived room type leaves the detail and the public card.
- AC-8 Rate dates. A rate has both dates or neither, and the start is on or before the end (both days count). A second always-valid rate, or a range that shares a day with another active rate of the same room type, is `409`. An always-valid rate may sit next to dated ones.
- AC-9 Rates. `POST /admin/room-types/:id/rates` adds a rate, `PATCH /admin/hotel-rates/:id` changes any subset (the date check skips the rate itself), `DELETE /admin/hotel-rates/:id` archives it.
- AC-10 Cost price. The super admin can set, change and clear `costPrice` and sees it on every rate. For every other role the `costPrice` key is missing from every response (not `null`), and a body that contains it is `403`. Public responses never contain it.
- AC-11 Roles. Both `GET` routes allow `super_admin`, `admin`, `sales`, `operations` and `accounts`. Every write route allows only `super_admin` and `operations`. Every other pair is `403`; signed-out calls are `401`.
- AC-12 Logs. Every write logs one line with ids, enum values, field names and counts, never prices or text.

## Affected modules

- `src/hotels/` (new module): admin controllers, services, mapper, `hotels.logic.ts`, DTOs.
- `src/common/rates/rate-periods.logic.ts` (new, pure): the AC-8 rule, reused by M3-04.
- Reused unchanged: `src/common/images/`, `src/public/hotels/`, `src/auth/permissions.ts`.
- `src/app.module.ts` imports `HotelsModule`; `prisma/schema.prisma` and one migration (see Data).
- Tests: `test/hotels-admin.e2e-spec.ts`, `test/hotel-rates.e2e-spec.ts`, the route audit list. `openapi.json` regenerated.

## API contract

Paths under `/api/v1`, tag `Admin Hotels`, standard error shape. Every route also answers `401`, `403`, and `400` for a bad body, query or non-UUID id.

| Route                               | Body or query                                                                              | Answers                           |
| ----------------------------------- | ------------------------------------------------------------------------------------------ | --------------------------------- |
| `GET /admin/hotels`                 | `page`, `pageSize` (20, max 50), `q`, `destinationId`, `vendorId`, `published`, `archived` | 200 list                          |
| `GET /admin/hotels/:id`             | none                                                                                       | 200 detail, 404                   |
| `POST /admin/hotels`                | hotel fields                                                                               | 201 detail                        |
| `PATCH /admin/hotels/:id`           | any hotel fields, at least one                                                             | 200 detail, 404                   |
| `DELETE /admin/hotels/:id`          | none                                                                                       | 200 detail with `archivedAt`, 404 |
| `PUT /admin/hotels/:id/images`      | `{ images: [{ id?, url, caption? }] }`                                                     | 200 `{ data }`, 404               |
| `POST /admin/hotels/:id/room-types` | `name`, `capacity`                                                                         | 201 room type, 404, 409           |
| `PATCH /admin/room-types/:id`       | `name?`, `capacity?`                                                                       | 200, 404, 409                     |
| `DELETE /admin/room-types/:id`      | none                                                                                       | 200 with `archivedAt`, 404        |
| `POST /admin/room-types/:id/rates`  | rate fields                                                                                | 201 rate, 404, 409                |
| `PATCH /admin/hotel-rates/:id`      | any rate fields, at least one                                                              | 200, 404, 409                     |
| `DELETE /admin/hotel-rates/:id`     | none                                                                                       | 200 with `archivedAt`, 404        |

| Field                          | Rules                                                     |
| ------------------------------ | --------------------------------------------------------- |
| hotel `name`, `address`        | required, 1 to 120 and 1 to 300 characters                |
| `destinationId`, `vendorId`    | as AC-3; `vendorId` optional or `null`                    |
| `starRating`                   | optional whole number 1 to 5, or `null`                   |
| `amenities`                    | optional, 0 to 30 lines of 1 to 60 characters, order kept |
| `isPublished`, `isPricePublic` | optional booleans, default `false`                        |
| room type `name`, `capacity`   | 1 to 60 characters; guests per room, 1 to 20              |
| `pricePerNight`                | required, whole PKR 1 to 10,000,000 (the sell price)      |
| `costPrice`                    | as AC-10; whole PKR 0 to 10,000,000, or `null`            |
| `validFrom`, `validTo`         | `YYYY-MM-DD` Pakistan days, as AC-8                       |
| `seasonLabel`                  | optional, 1 to 60 characters ("Summer peak"), or `null`   |

Empty optional text becomes `null`. A rate answers `{ id, pricePerNight, costPrice?, validFrom, validTo, seasonLabel, archivedAt, updatedAt }`.

## Data and transaction behavior

- Migration `m3_03_hotel_rate_cost_price`: adds nullable `hotel_rate.cost_price` (integer). Additive; existing rates get `null`; public endpoints are not affected.
- Tables touched: `hotel`, `hotel_image`, `hotel_room_type`, `hotel_rate`. Archiving sets `deleted_at`; nothing is hard deleted.
- Adding or changing a rate runs in one transaction that first locks its room type row, so two saves at the same moment cannot both pass the date check.
- Archiving a room type archives its active rates in the same transaction. Archiving a hotel leaves its room types, rates and images as they are (all hidden with it).
- The list count and rows are read in one transaction, as in destinations.

## Authorization behavior

| Routes                                 | Permission                             | Allowed                                                   | 403                                      |
| -------------------------------------- | -------------------------------------- | --------------------------------------------------------- | ---------------------------------------- |
| both `GET` routes                      | `content:read`                         | `super_admin`, `admin`, `sales`, `operations`, `accounts` | `customer`                               |
| every `POST`, `PATCH`, `PUT`, `DELETE` | `content:create`, `:update`, `:delete` | `super_admin`, `operations`                               | `admin`, `sales`, `accounts`, `customer` |
| `costPrice`, read or write             | `rates:cost-price`                     | `super_admin`                                             | everyone else (AC-10)                    |

## Error behavior

| Status | Message                                                                 | When                   |
| ------ | ----------------------------------------------------------------------- | ---------------------- |
| 400    | field `destinationId`: `Choose an active destination`                   | AC-3                   |
| 400    | field `vendorId`: `Choose an active hotel vendor`                       | AC-3                   |
| 400    | field `validTo`: `Send both dates, or neither for an always-valid rate` | AC-8                   |
| 400    | field `validTo`: `The end date must be on or after the start date`      | AC-8                   |
| 400    | `Send at least one field to change`                                     | empty `PATCH`          |
| 403    | `Only the super admin can set the cost price`                           | AC-10                  |
| 404    | `Hotel not found`, `Room type not found`, `Rate not found`              | unknown or archived id |
| 409    | `This hotel already has a room type named Deluxe`                       | AC-7                   |
| 409    | `This room type already has an always-valid rate`                       | AC-8                   |
| 409    | `These dates overlap the rate from June 1st, 2026 to August 31st, 2026` | AC-8 (`formatDate`)    |

## Observability behavior

- One `log` line per write, for example `Hotel rate created rateId=<uuid> roomTypeId=<uuid> dated=true costPrice=set by=<uuid>`.
- Other lines carry ids, changed field names and counts. Never logged: prices, cost prices, names or addresses.

## Assumptions

- Archiving is `DELETE` on every resource. The milestone lists it under `PATCH` for room types and rates; `DELETE` matches the other admin routes.
- Expired rates stay in the detail until staff archive them.

## Decisions

- Q1 A: no hotel slug now; it is added with a public hotel page, if one is ever planned.
- Q2 A: only a vendor with the `hotel` type can be linked; the check runs when the link is saved.
- Q3 A: archived room type names stay reserved (`409`); no index change.
- Q4 A: the public card keeps the M1 "lowest valid today" rule; "the dated rate wins" is decided in M4-02.

## Test evidence

Plan:

| AC         | Level | File                                          | Test                                                                             |
| ---------- | ----- | --------------------------------------------- | -------------------------------------------------------------------------------- |
| AC-8       | unit  | `src/common/rates/rate-periods.logic.spec.ts` | both dates or neither; start before end; overlap and second always-valid refused |
| AC-2       | unit  | `src/hotels/hotels.logic.spec.ts`             | trims text and applies the documented defaults                                   |
| AC-5       | unit  | `src/hotels/hotels.logic.spec.ts`             | keeps only sent fields, null clears, refuses empty                               |
| AC-10      | unit  | `src/hotels/hotels.logic.spec.ts`             | cost price shown to, and accepted from, the super admin only                     |
| AC-1       | e2e   | `test/hotels-admin.e2e-spec.ts`               | lists, hides archived, filters with AND                                          |
| AC-2, AC-3 | e2e   | `test/hotels-admin.e2e-spec.ts`               | creates; refuses bad destination and vendor links                                |
| AC-4       | e2e   | `test/hotels-admin.e2e-spec.ts`               | detail with ordered images, room types and rates                                 |
| AC-5       | e2e   | `test/hotels-admin.e2e-spec.ts`               | updates, publishes on the public list, archives to 404                           |
| AC-6       | e2e   | `test/hotels-admin.e2e-spec.ts`               | replaces images; public card follows                                             |
| AC-7       | e2e   | `test/hotel-rates.e2e-spec.ts`                | adds, renames, archives room types; duplicate name 409                           |
| AC-8, AC-9 | e2e   | `test/hotel-rates.e2e-spec.ts`                | adds, changes, archives rates; overlaps 409                                      |
| AC-10      | e2e   | `test/hotel-rates.e2e-spec.ts`                | cost price for super admin only, never public                                    |
| AC-11      | e2e   | both files above, route audit                 | each of six roles allowed or refused on all twelve routes; signed out 401        |
| AC-12      | e2e   | `test/hotel-rates.e2e-spec.ts`                | log lines carry no prices or text                                                |

Results (November 23rd, 2026):

- Red: unit 12 of 14 failed on assertions against empty stubs (the 2 "no clash" cases passed by chance); HTTP 14 of 14 failed (`404`, routes missing, and the route audit missed the 12 routes).
- Green: the same 28 pass. `npm run test:unit` 722 passed. Lint, format check and typecheck clean. `openapi.json` adds 12 operations and 17 schemas and changes nothing else.
- HTTP full run: 314 of 318; 4 `500`s in untouched files (`leads-admin`, `public-hotel-by-destination`, `public-lead-capture`), the slow remote test database pattern in `docs/PROGRESS.md`. Rerun of those files: `leads-admin` passes; the same 3 destination-text tests logged on November 20th, 2026 still answer `500` (66 of 69). CI passed on PR #44; the 3 failures were a real bug, fixed in `M0-11-prisma-transaction-wait`.
- Live (November 25th, 2026): the migration is applied on production, and a signed-in staff call to `GET /api/v1/admin/hotels` through the website answered `200`.

## Implementation notes

- Four thin controllers (hotels, hotel images and room types, room types, rates) keep each under 150 lines.
- Field rules live in the DTOs; a PATCH field that cannot be cleared refuses `null`. The pure rules are `hotels.logic.ts` and `src/common/rates/rate-periods.logic.ts`.
- A rate save locks its room type row (`FOR UPDATE`), so of two parallel saves for the same days one gets `409` (tested). Its own transaction limits were replaced by the shared ones in `M0-11-prisma-transaction-wait`.
- The shared image planner's "does not belong to this destination" message is rewritten to "this hotel" here; `src/common/images/` is unchanged.
