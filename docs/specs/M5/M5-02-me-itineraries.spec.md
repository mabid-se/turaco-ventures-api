# M5-02 Customer itineraries (`/me/itineraries`)

Status: implemented
Repo: api
Related spec: API `M3-06-itinerary-inclusions-departures`, `M5-01-me-quotes`; web M5 customer account
Drafted: December 3rd, 2026
Approved: December 3rd, 2026 (owner)
Implemented: December 3rd, 2026
Notes: `docs/specs/M5/m5-02-me-itineraries.notes.md` (owner Q&A)

## Goal

A signed-in customer sees the day-by-day plan of each trip they have booked, with real dates, so they know where they will be each day.

## Non-goals

- No trip runs, guides or vehicle details (M6).
- No PDF of the itinerary.
- No custom per-customer itinerary; the plan is the trip's own days.

## Acceptance criteria

AC-1 Booked trips only (Q1)
Given Ayesha has an accepted quotation with a Hunza trip line, a sent one with a Skardu line, and an accepted hotel-only one
When she calls the route
Then she gets one itinerary: Hunza.

AC-2 Own only
Given customers Ayesha and Bilal with accepted trip quotations
When Ayesha calls the route
Then she never sees Bilal's trips.

AC-3 Dated days
Given an accepted quotation with travel start `2026-12-20` for a 3-day trip
When the itinerary is read
Then `startDate` is `2026-12-20`, `endDate` is `2026-12-22`, and the days carry `date` `2026-12-20`, `2026-12-21`, `2026-12-22`.

AC-4 Day content
Given trip days with meals, night stop, travel time and timed stops
When the itinerary is read
Then each day has `dayNumber`, `date`, `title`, `details`, `meals`, `overnightPlace`, `travelTime` and ordered `stops` (`time`, `label`).

AC-5 No start date
Given an accepted trip quotation with no travel start date
When the itinerary is read
Then `startDate`, `endDate` and each day's `date` are `null`; the days still show.

AC-6 Order
Given several itineraries
When the route is called
Then upcoming trips come first (soonest first), then past ones (latest first), then undated ones.

## Affected modules

- New `src/itineraries/` module: customer controller and service, a pure date rule.
- `src/auth/permissions.ts`: new `itineraries:read:own` (customer).

## API contract

| Method and path (operation)                        | Request            | Responses                            |
| -------------------------------------------------- | ------------------ | ------------------------------------ |
| `GET /api/v1/me/itineraries` (`listMyItineraries`) | `page`, `pageSize` | `200` `{ data, meta }`, `401`, `403` |

Itinerary: `quotationId`, `quotationNumber`, `trip` (`slug`, `title`, `coverImageUrl`), `startDate`, `endDate`, `people`, `days[]` (AC-4).

## Data and transaction behavior

- Read only; no migration.
- Days come from the trip as it is now, not a copy taken when quoted; a trip archived later still shows.

## Authorization behavior

| Role           | `/me/itineraries` (`itineraries:read:own`) |
| -------------- | ------------------------------------------ |
| `customer`     | own booked trips only                      |
| any staff role | `403`                                      |
| guest          | `401`                                      |

## Error behavior

| Case                  | Status | Message                         |
| --------------------- | ------ | ------------------------------- |
| Bad `page`/`pageSize` | `400`  | the standard validation message |
| Not signed in         | `401`  | the standard message            |

## Observability behavior

Not applicable: read only, nothing extra is logged.

## Decisions (owner, December 3rd, 2026)

- Q1 A: a booked trip is an accepted quotation with a trip line; M6 switches it to trip runs (AC-1).

## Implementation notes

- Built as a small `src/itineraries/` module; permission `itineraries:read:own` (customer).
- `endDate` uses the trip's `durationDays`; `people` is adults plus children on the trip line.
- A quotation with two trip lines gives two itineraries.

## Test evidence

Red (tests before the code): unit 1 file failed (logic module missing); HTTP 5 failed: the route answered `404`.

Green (after the code): full run, unit 65 files, 923 tests; HTTP 54 files, 535 of 535. Lint, format check and typecheck clean; `openapi:export` only adds paths and schemas (none changed).

| AC    | Level | File                                            | Test name                                |
| ----- | ----- | ----------------------------------------------- | ---------------------------------------- |
| AC-1  | e2e   | `test/me-itineraries.e2e-spec.ts`               | `accepted trip quotations only`          |
| AC-2  | e2e   | `test/me-itineraries.e2e-spec.ts`               | `two customers never see each other's`   |
| AC-3  | unit  | `src/itineraries/itinerary-dates.logic.spec.ts` | `days dated from the start`              |
| AC-4  | e2e   | `test/me-itineraries.e2e-spec.ts`               | `day content and ordered stops`          |
| AC-5  | unit  | `src/itineraries/itinerary-dates.logic.spec.ts` | `no start date gives null dates`         |
| AC-6  | unit  | `src/itineraries/itinerary-dates.logic.spec.ts` | `upcoming, past, undated order`          |
| roles | e2e   | `test/me-itineraries.e2e-spec.ts`               | `customer allowed, staff 403, guest 401` |
