# M3-06 Trip itinerary, inclusions and departures

Status: implemented
Repo: api
Related spec: API `M3-05` (trips admin, extended here), `M1-02` and `M1-08` (public trip detail reads what this slice writes); web M3 trips admin page (not written yet)
Drafted: November 26th, 2026
Approved: November 26th, 2026 (owner, in chat: "approved run prompt b")
Implemented: November 26th, 2026

## Goal

Operations and the super admin write a trip's day-by-day itinerary (with timed stops), its included and excluded lines, and its departure dates. This completes the M3 trip: the public trip page shows all of it without developer help.

## Non-goals

- No booking or seat counting from leads or bookings: staff type `seatsTaken` by hand until M5/M6.
- No archive or delete route for a departure: staff set it to `cancelled` (leads may point at it).
- No separate list routes: the admin trip detail carries the three lists (AC-1).
- No public response change; the public detail already returns days, stops, inclusions and departures.
- No audit log table (M7).

## Acceptance criteria

- AC-1 Detail. `GET /admin/trips/:id` adds `days` (by day number, each with its stops in order), `inclusions` (in order) and every non-archived departure (past, cancelled and completed too, by start date).
- AC-2 Replace days. `PUT /admin/trips/:id/days` with an ordered list saves it as the whole itinerary: day numbers are 1, 2, 3… in the order sent, and each day's stops keep the order sent. `[]` clears it. Answers `200 { data }` as in AC-1.
- AC-3 Day count. A non-empty list must have exactly `durationDays` days (Q1); otherwise `400` and nothing changes.
- AC-4 Stops. Each stop has a `time` from `00:00` to `23:59` (`HH:mm`, Pakistan time) and a label. A bad time is `400` on that field; times need not be in order.
- AC-5 Replace inclusions. `PUT /admin/trips/:id/inclusions` with an ordered list of `{ kind, text }` replaces all lines (`[]` clears). The same text twice in one kind (any case) is `400` and nothing changes.
- AC-6 Add departure. `POST /admin/trips/:id/departures` answers `201` with the departure: status `scheduled`, `seatsTaken` 0 unless sent, `priceOverride` `null` unless sent.
- AC-7 Departure rules. The start date is today or later in Pakistan (Q3), at most one non-cancelled departure per trip per date (Q3), and a `flexible` trip has none (Q2).
- AC-8 Update departure. `PATCH /admin/departures/:id` changes any subset of `startDate`, `seatsTotal`, `seatsTaken`, `priceOverride` (`null` clears) and `status` (any of the three). AC-7 date rules apply to a new date.
- AC-9 Seats. `seatsTaken` never exceeds `seatsTotal`, on create and on any update (either field). Otherwise `400` and nothing changes.
- AC-10 Public effect. After each write the public detail and `nextDeparture` on the card follow at once (cancelled, completed or past departures stay hidden, as today).
- AC-11 Roles and logs. Rules as the table under Authorization. Every write logs one line with ids and counts, never text or prices.

## Affected modules

- `src/trips/`: a second controller for the four routes, two services (itinerary and inclusions, departures), DTOs, a mapper, and the rules in a new `trip-content.logic.ts`.
- `AdminTripDetailDto` gains the three lists (AC-1).
- Reused unchanged: `src/auth/permissions.ts`, the Pakistan "today" helper used by the public trips.
- Tests: `test/trip-content-admin.e2e-spec.ts` (new), the detail keys in `test/trips-admin.e2e-spec.ts`, the route audit list. `openapi.json` regenerated.

## API contract

Paths under `/api/v1`, tag `Admin Trips`, standard error shape. Every route also answers `401`, `403`, and `400` for a bad body or non-UUID id.

| Route                              | Body                                        | Answers                 |
| ---------------------------------- | ------------------------------------------- | ----------------------- |
| `PUT /admin/trips/:id/days`        | `{ days: [day] }`, 0 to 30                  | 200 `{ data }`, 404     |
| `PUT /admin/trips/:id/inclusions`  | `{ inclusions: [{ kind, text }] }`, 0 to 40 | 200 `{ data }`, 404     |
| `POST /admin/trips/:id/departures` | departure fields                            | 201 departure, 404, 409 |
| `PATCH /admin/departures/:id`      | any departure fields, at least one          | 200 departure, 404, 409 |

| Field                                | Rules                                                          |
| ------------------------------------ | -------------------------------------------------------------- |
| day `title`, `details`               | required; 1 to 120 and 1 to 5,000 characters                   |
| day `meals`                          | optional, any of `breakfast`, `lunch`, `dinner`, each once     |
| day `overnightPlace`, `travelTime`   | optional or `null`, 1 to 80 characters ("About 7 hours")       |
| day `stops`                          | optional, 0 to 15 of `{ time, label }`; label 1 to 120         |
| inclusion `kind`, `text`             | `included` or `excluded`; 1 to 200 characters                  |
| departure `startDate`                | required on create, `YYYY-MM-DD`                               |
| departure `seatsTotal`, `seatsTaken` | whole numbers, 1 to 500 and 0 to 500; total required on create |
| departure `priceOverride`            | optional or `null`, whole PKR 1 to 10,000,000                  |
| departure `status` (PATCH only)      | `scheduled`, `cancelled`, `completed`                          |

A departure answers `{ id, tripId, startDate, seatsTotal, seatsTaken, priceOverride, status, updatedAt }`. Text is trimmed.

## Data and transaction behavior

- No migration: `trip_day`, `trip_day_stop`, `trip_inclusion` and `departure` exist since M1.
- Days, stops and inclusions have no archive column. A replace deletes the trip's old rows and writes the new ones in one transaction, so a failed save keeps the old list (as M3-05 destination links).
- Departures are never deleted; leads and later trip runs may point at them.
- The seats check and the date checks read and write in one transaction, so two quick edits cannot leave `seatsTaken` above `seatsTotal`.
- An archived trip answers `404` on its routes, and so do its departures on `PATCH`.

## Authorization behavior

| Routes                                 | Permission                  | Allowed                                                   | 403                                      |
| -------------------------------------- | --------------------------- | --------------------------------------------------------- | ---------------------------------------- |
| `GET /admin/trips/:id` (AC-1)          | `content:read`              | `super_admin`, `admin`, `sales`, `operations`, `accounts` | `customer`                               |
| both `PUT`, the `POST` and the `PATCH` | `content:update`, `:create` | `super_admin`, `operations`                               | `admin`, `sales`, `accounts`, `customer` |

## Error behavior

| Status | Message                                                           | When                   |
| ------ | ----------------------------------------------------------------- | ---------------------- |
| 400    | field `days`: `Add one day for each of the trip's 5 days`         | AC-3 (number varies)   |
| 400    | field `time`: `Use a time like 09:30`                             | AC-4                   |
| 400    | field `inclusions`: `List each line once`                         | AC-5                   |
| 400    | field `startDate`: `Choose today or a later date`                 | AC-7                   |
| 400    | `A flexible trip has no fixed departures`                         | AC-7                   |
| 400    | field `seatsTaken`: `Seats taken cannot be more than seats total` | AC-9                   |
| 404    | `Trip not found` / `Departure not found`                          | unknown or archived id |
| 409    | `This trip already has a departure on this date`                  | AC-7                   |

## Observability behavior

- One `log` line per write, for example `Trip days replaced tripId=<uuid> days=5 stops=12 by=<uuid>` or `Departure updated departureId=<uuid> fields=seatsTaken,status by=<uuid>`.
- Never logged: titles, details, inclusion text or prices.

## Assumptions

- Seats are entered by staff for now; a later booking slice may count them instead.
- A trip may be published with no days, inclusions or departures (as M3-05).

## Decisions

- Q1 A: a non-empty itinerary has exactly `durationDays` days (owner, November 26th, 2026).
- Q2 A: a `flexible` trip cannot get a departure; changing a trip to flexible later keeps its old departures (owner, November 26th, 2026).
- Q3 A: no start date before today, and no second non-cancelled departure on the same date (owner, November 26th, 2026).

## Test evidence

Plan:

| AC               | Level | File                                   | Test                                                            |
| ---------------- | ----- | -------------------------------------- | --------------------------------------------------------------- |
| AC-2, AC-3, AC-5 | unit  | `src/trips/trip-content.logic.spec.ts` | numbers days; day count rule; repeat inclusion in a kind        |
| AC-4, AC-7, AC-9 | unit  | `src/trips/trip-content.logic.spec.ts` | time format; past date; seats taken above total                 |
| AC-1             | e2e   | `test/trip-content-admin.e2e-spec.ts`  | detail returns days with stops, inclusions, all departures      |
| AC-2, AC-3, AC-4 | e2e   | `test/trip-content-admin.e2e-spec.ts`  | replaces and clears days; refuses wrong count and bad time      |
| AC-5             | e2e   | `test/trip-content-admin.e2e-spec.ts`  | replaces and clears inclusions; refuses a repeat                |
| AC-6, AC-7       | e2e   | `test/trip-content-admin.e2e-spec.ts`  | adds a departure; refuses past date, same date, flexible trip   |
| AC-8, AC-9       | e2e   | `test/trip-content-admin.e2e-spec.ts`  | updates a subset; refuses seats above total either way          |
| AC-10            | e2e   | `test/trip-content-admin.e2e-spec.ts`  | public detail and next departure follow the writes              |
| AC-11            | e2e   | same file, route audit                 | six roles allowed or refused on the four routes; 401; log lines |

Results (November 26th, 2026):

- Red: the unit file failed on the missing module; HTTP 8 of 8 failed (`404`, routes missing; the detail had no `days`).
- Green: unit 748 of 748, HTTP 352 of 352 (`npm run ci:local`). Lint, format check, typecheck and the OpenAPI drift check clean.
- `openapi.json` adds 4 operations and 15 schemas; `AdminTripDetailDto` gains `days`, `inclusions` and `departures`; nothing else changes. No migration.

## Implementation notes

- Every write first locks the trip row (`SELECT … FOR UPDATE`), so two saves on one trip run one after the other and the seats and same-date checks see fresh rows.
- A date sent unchanged on `PATCH` is not checked again, so a past departure can still be marked `completed`.
- A replace writes days, then all stops, in two inserts, which keeps it fast on the remote database.
