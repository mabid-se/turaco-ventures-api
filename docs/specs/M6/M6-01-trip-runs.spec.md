# M6-01 Trip runs

Status: implemented
Repo: api
Related spec: API `M3-10` (Day 0 date rule), `M5-02` (itinerary dates), `M2-07` (dashboard count); web M6 `M6-01-trip-runs-list-and-create`
Drafted: December 5th, 2026
Approved: December 5th, 2026 (owner, all recommended answers)
Implemented: December 5th, 2026
Notes: `docs/specs/M6/m6-01-trip-runs.notes.md` (owner Q&A)

## Goal

Operations staff record each trip that actually happens (a "trip run"), started from scratch, from an accepted quotation or from a departure. Every staff member can list and open them; later M6 slices hang expenses and payments on a run.

## Non-goals

- No expenses, payments, summary or reports (M6-02 to M6-06).
- No automatic status change by date; staff set the status.
- No change to `/me/itineraries` or to the review "Travelled with us" link (a later slice, once runs exist).
- No changing a run's quotation, departure or trip after it is created.

## Acceptance criteria

AC-1 Create from scratch
Given operations sends a title, start and end date, customer name and people count
When they create a run
Then it is saved as `planned`, with `createdBy` set to them and no links.

AC-2 Create from an accepted quotation
Given quotation `QT-2026-0012` is accepted, with a Hunza trip line, customer Ayesha and a travel start date
When operations sends only `quotationId`
Then title, dates, customer name, people, trip and customer account are filled from it; any field sent wins.

AC-3 Create from a departure
Given the Naran trip has a scheduled departure on January 9th, 2027
When operations sends `departureId` and a group name as `customerName`
Then trip, title and dates are filled from the departure and trip.

AC-4 End date from the trip
Given a 3-day trip that starts the night before (Day 0)
When a run is filled from it starting October 29th, 2026
Then the end date is November 1st, 2026 (the M3-10 AC-8 rule).

AC-5 Wrong sources refused
Given a quotation that is not accepted, or a quotation or departure that already has a run, or a cancelled departure
When it is used to create a run
Then the answer is `409` and nothing is saved; both `quotationId` and `departureId` answers `400`.

AC-6 List and filters
Given runs of each status
When staff list them with `status` (several values, include or exclude, as M3-09), `q`, `from` and `to`
Then only matches come back, latest start date first; `q` matches the title or customer name.

AC-7 Update and status changes
Given a `planned` run
When operations changes its fields or status
Then allowed changes are saved: planned to ongoing or cancelled, ongoing to completed or cancelled; others answer `409`.

AC-8 Archive
Given a run
When operations deletes it
Then it is archived (decision 38): gone from the list and detail (`404`), still in the database.

AC-9 Dashboard count
Given two planned runs from today on, one past and one cancelled
When staff read `/admin/dashboard`
Then `upcomingTripRuns` is `2` (Pakistan date; archived runs never count).

## Affected modules

- New `src/trip-runs/` (controller, service, DTOs, `trip-runs.logic.ts` for prefill, end date and status rules).
- `src/dashboard/`: the real `upcomingTripRuns` count.
- Prisma: new `TripRun` model and `trip_run_status` enum (migration below). Permissions already exist.

## API contract

| Method and path (operation)                             | Request                                                                                                                  | Responses                                   |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- |
| `GET /api/v1/admin/trip-runs` (`listTripRuns`)          | `status`, `statusMode`, `q`, `from`, `to`, `page`, `pageSize`                                                            | `200` `{ data, meta }`, `400`, `401`, `403` |
| `POST /api/v1/admin/trip-runs` (`createTripRun`)        | `title`, `startDate`, `endDate`, `customerName`, `peopleCount`, `notes`, `quotationId`, `departureId` (see AC-1 to AC-3) | `201`, `400`, `401`, `403`, `404`, `409`    |
| `GET /api/v1/admin/trip-runs/:id` (`getTripRun`)        | none                                                                                                                     | `200`, `400`, `401`, `403`, `404`           |
| `PATCH /api/v1/admin/trip-runs/:id` (`updateTripRun`)   | `title`, `startDate`, `endDate`, `customerName`, `peopleCount`, `notes`, `status` (all optional)                         | `200`, `400`, `401`, `403`, `404`, `409`    |
| `DELETE /api/v1/admin/trip-runs/:id` (`archiveTripRun`) | none                                                                                                                     | `204`, `400`, `401`, `403`, `404`           |

Response (list row and detail): `id`, `title`, `startDate`, `endDate` (`YYYY-MM-DD`), `status`, `customerName`, `peopleCount`, `notes`, `trip` (`id`, `title`) , `departure` (`id`, `startDate`), `quotation` (`id`, `number`), `customer` (`id`, `name`) (each `null` when not linked), `createdBy` (`id`, `name`, `image`), `createdAt`, `updatedAt`.

Limits: title 3 to 120 characters, customer name 2 to 120, people 1 to 500, notes up to 1,000; end date on or after start date.

## Data and transaction behavior

- Migration `m6_01_trip_runs`: new enum `trip_run_status` (`planned`, `ongoing`, `completed`, `cancelled`) and new empty table `trip_run` (database reference section 6.5 columns, plus `notes`, `created_by_id`, timestamps, `deleted_at`). Additive only; no existing row changes.
- Indexes on every link, `status`, `start_date` and `deleted_at`.
- One quotation and one departure each have at most one active run, enforced by the database, so two clicks at once make one run (the second gets `409`).
- A status change is saved only if the status is still the one read, so two staff at once cannot both win.

## Authorization behavior

| Role                         | List and detail | Create, update, archive |
| ---------------------------- | --------------- | ----------------------- |
| `super_admin`, `operations`  | yes             | yes                     |
| `admin`, `sales`, `accounts` | yes             | `403`                   |
| `customer`                   | `403`           | `403`                   |
| guest                        | `401`           | `401`                   |

This follows section 7 and `permissions.ts` (`trip-runs:*`); Q1 A.

## Error behavior

| Case                                            | Status | Message                                                              |
| ----------------------------------------------- | ------ | -------------------------------------------------------------------- |
| Bad body, query or `id`; both sources sent      | `400`  | the standard validation message                                      |
| Run, quotation or departure missing or archived | `404`  | `Trip run not found` / `Quotation not found` / `Departure not found` |
| Quotation not accepted                          | `409`  | `Only an accepted quotation can start a trip run`                    |
| Quotation already has a run                     | `409`  | `This quotation already has a trip run`                              |
| Departure already has a run                     | `409`  | `This departure already has a trip run`                              |
| Departure cancelled                             | `409`  | `This departure is cancelled`                                        |
| Status change not allowed                       | `409`  | `A trip run that is <status> cannot become <status>`                 |

## Observability behavior

Create, status change and archive log the run id, the action and the actor id at `log` level; never the customer name or notes.

## Decisions (owner, December 5th, 2026)

- Q1 A: only `operations` and `super_admin` write trip runs (section 7); `accounts` reads.
- Q2 A: only an accepted quotation starts a run, one active run each.
- Q3 A: one active run per departure; staff type a group name.
- Q4 A: completed and cancelled are final (AC-7).

## Implementation notes

- Migration `20261205120000_m6_01_trip_runs`: the SQL came from the schema difference; two partial unique indexes (one live run per quotation, per departure) and two checks (end on or after start, people above 0) were added by hand, as in M5-07.
- A quotation fills from its first trip line (title, trip, people); without one, the title is the quotation number and people come from the lead. A quotation run never links the departure, so it cannot clash with a departure run.
- A departure fills people from its seats taken when above 0; otherwise `peopleCount` must be sent.
- The status change message reads `A trip run that is <status> cannot become <status>` (owner-readable wording of the draft's message).
- A change made at the same moment by someone else answers `409` `This trip run was just changed; reload and try again`.

## Test evidence

Red (tests before the code): unit 1 file failed (`trip-runs.logic.js` missing); HTTP 10 of 10 failed (routes answered `404`); dashboard AC-9 failed (`upcomingTripRuns` was `0`, expected `2`).

Green (after the code): full local run, unit 66 files, 938 tests; HTTP 55 files, 549 of 549 (7.2 minutes). Lint, format check and typecheck clean; `openapi:export` only adds 2 paths and 10 schemas (plus the `upcomingTripRuns` description).

| AC    | Level | File                                    | Test name                                |
| ----- | ----- | --------------------------------------- | ---------------------------------------- |
| AC-1  | e2e   | `test/admin-trip-runs.e2e-spec.ts`      | `creates a planned run from scratch`     |
| AC-2  | e2e   | `test/admin-trip-runs.e2e-spec.ts`      | `fills a run from an accepted quotation` |
| AC-3  | e2e   | `test/admin-trip-runs.e2e-spec.ts`      | `fills a run from a departure`           |
| AC-4  | unit  | `src/trip-runs/trip-runs.logic.spec.ts` | `end date with and without Day 0`        |
| AC-5  | e2e   | `test/admin-trip-runs.e2e-spec.ts`      | `refuses wrong sources and double runs`  |
| AC-5  | e2e   | `test/admin-trip-runs.e2e-spec.ts`      | `two clicks at once make one run`        |
| AC-1  | e2e   | `test/admin-trip-runs.e2e-spec.ts`      | `missing fields and reversed dates 400`  |
| AC-6  | e2e   | `test/admin-trip-runs.e2e-spec.ts`      | `status, q and date filters`             |
| AC-7  | unit  | `src/trip-runs/trip-runs.logic.spec.ts` | `allowed status changes`                 |
| AC-7  | e2e   | `test/admin-trip-runs.e2e-spec.ts`      | `updates fields; bad status change 409`  |
| AC-8  | e2e   | `test/admin-trip-runs.e2e-spec.ts`      | `archive hides the run`                  |
| AC-9  | e2e   | `test/admin-dashboard.e2e-spec.ts`      | `counts upcoming planned trip runs`      |
| roles | e2e   | `test/admin-trip-runs.e2e-spec.ts`      | `each role allowed or forbidden`         |
