# M1-06 Seed starter content for M1 public website

Status: implemented
Repo: api
Related spec: `docs/specs/M1/M1-01-public-destinations.spec.md`, `docs/specs/M1/M1-02-public-trips.spec.md`, `docs/specs/M1/M1-03-public-hotels-and-vehicles.spec.md`, `docs/specs/M1/M1-04-quote-request-and-contact.spec.md`, `docs/specs/M1/M1-05-quote-request-response-and-add-ons-note.spec.md`, `docs/specs/M1/M1-07-public-card-fields-and-types.spec.md`
Drafted: November 8th, 2026
Approved: November 8th, 2026
Tests: first (unit + HTTP e2e), see Test evidence

## Goal

Seed realistic, linked starter data so the M1 public website works end-to-end without manual database setup: destinations, trips, hotels and vehicles load with usable media, pricing-visibility combinations, departures, and references the quote form can submit directly.

## Non-goals

- No new public or staff endpoints.
- No schema change and no Prisma migration.
- No auth, permissions, or role behavior changes.
- No quotation creation logic (M4 scope).
- No admin CRUD workflows (M3 scope).
- No test-only factory redesign beyond what is needed for seed verification.

## Acceptance criteria

- AC-1 Given `npx prisma db seed` runs on a database that already has this slice's seed rows and other manual rows, when the command is run again, then it is idempotent (no duplicate business rows), keeps linked references valid, and does not update non-seed manual rows.
- AC-2 Given public content is seeded, when lists are fetched, then destinations and trips include both `isFeatured = true` and `isFeatured = false` published examples, ordered by existing list rules, with starter catalog volume in the agreed range (5-10 per entity set).
- AC-3 Given pricing visibility rules from M1, when lists/details are fetched, then trips, hotels and vehicles each include at least one published record with `isPricePublic = true` and at least one published record with `isPricePublic = false`, so the website can show both visible price and "Price on request" states.
- AC-4 Given hotel and vehicle cards need carousel-ready media, when seed completes, then each published starter hotel and vehicle has multiple image rows (not only one cover), with deterministic `sortOrder` so the same cover image is selected every run, and image count per published row in the agreed range (3-6).
- AC-5 Given public pages and quote prefills rely on linked data, when seed completes, then it includes linked records for:
  - destination ↔ trip links (`trip_destination`),
  - destination ↔ hotel links (`hotel.destinationId`),
  - trip ↔ departures,
  - hotel ↔ room types ↔ room rates,
  - vehicle ↔ rates and images.
- AC-6 Given M1-07 added trip card fields, when public trip list/detail endpoints are called against seeded data, then seeded published trips include realistic non-empty `bestSeason` and `cardNote` values (with at least one nullable case preserved).
- AC-7 Given quote request prefills need resolvable IDs, when seed completes, then there is at least one published reference chain usable by the website payload: `tripId` + `departureId` + `hotelId` + optional `roomTypeId` + `vehicleId`.
- AC-8 Given public pricing depends on "current" rates and future departures, when seed creates dates, then seeded rates and departures are valid relative to Pakistan calendar day so M1 price and `nextDeparture` behavior is demonstrable without manual date edits.
- AC-9 Given M1 public endpoints must never leak unpublished/archived rows, when seed completes, then starter rows intended for public pages are published and non-archived, and any non-public examples remain hidden by existing endpoint rules.
- AC-10 Given this is a data-seeding slice, when `npm run openapi:export` runs, then `openapi.json` has no contract drift from this task.

## Affected modules

- `src/prisma/seed.ts` (seed entrypoint orchestration).
- `src/prisma/system-setting-seed.ts` (integration point only, existing system-setting seed behavior unchanged).
- `src/prisma/starter-content/` (new seed slice):
  - `destinations.data.ts`, `trips.data.ts`, `trip-content.ts`, `hotels.data.ts`, `vehicles.data.ts` (starter content).
  - `starter-content.types.ts` (seed data types).
  - `seed-id.ts` (stable seed-owned UUIDs).
  - `seed-destinations.ts`, `seed-trips.ts`, `seed-hotels.ts`, `seed-vehicles.ts` (flat inserts per table).
  - `starter-content-seed.ts` (orchestration and summary).
  - `starter-content.logic.ts` and `starter-content.logic.spec.ts` (pure date/image rules).
- `test/starter-content-seed.e2e-spec.ts` (seed verification through the public endpoints and the test database).
- `docs/PROGRESS.md` (M1-06 marked done after implementation).

## API contract

Not applicable: this slice does not add or change HTTP endpoints or DTOs. Public API contracts remain as implemented in M1-01, M1-02, M1-03, M1-04, M1-05 and M1-07.

Operational contract for this slice:

- Seed command remains `npx prisma db seed` (or `npm run db:seed`).
- Successful run returns exit code `0` and leaves starter content available to existing public endpoints.

## Data and transaction behavior

- No schema change; no migration file.
- Tables written by this slice: `destination`, `destination_image`, `attraction`, `trip`, `trip_destination`, `trip_day`, `trip_inclusion`, `trip_image`, `departure`, `hotel`, `hotel_image`, `hotel_room_type`, `hotel_rate`, `vehicle`, `vehicle_image`, `vehicle_rate`.
- Existing `system_setting` seed behavior remains intact.
- Seed writes use stable seed-owned UUIDs derived from a seed key (`seed-id.ts`). The seed only ever inserts or targets those ids, so rows created by hand are outside its key set and are never updated.
- Reruns use flat `createMany(..., { skipDuplicates: true })` inserts per table. Missing seed rows are inserted, existing seed rows are left as they are, and no duplicate business rows are created. This keeps the seed fast over the remote Neon test database while preserving the "seed-owned rows only" boundary.
- Seeded rows required for public pages use `isPublished = true` and `deletedAt = null`.
- Seed includes explicit price-visibility pairs (`isPricePublic` true/false) for trips/hotels/vehicles.
- Seed includes enough hotel and vehicle images per published row for carousel UI (3-6 per published hotel/vehicle), and deterministic `sortOrder` values.
- Seeded rates/departures use date values that are valid for Pakistan-calendar "today" and future list behavior. The `now` argument is injectable for tests; the CLI uses the real clock.
- No money-changing writes, sequence numbers, or business transactions (`QT-`/`RC-`) are involved in this slice.

## Authorization behavior

- No authorization logic changes.
- Public endpoints remain public and continue to enforce published/non-archived visibility.
- Seed command is a development/operations action (not an HTTP route) and does not introduce role checks.

## Error behavior

- No new HTTP error cases.
- Seed run fails fast with a clear non-secret error when required configuration is missing (existing seed behavior remains).
- Idempotency failures (for example unique collisions from unstable keys) are treated as seed defects and must fail the run rather than silently skipping broken links.

## Observability behavior

- Existing request logging for HTTP routes is unchanged.
- The seed logs safe counts for destinations, trips, hotels, vehicles and images, and never logs secrets or personal data.
- No audit-log write is needed; this is setup content, not a staff-facing money or permission-sensitive action.

## Open questions

None. All planning questions were resolved and locked by owner decisions on November 8th, 2026 (see `docs/specs/M1/m1-06-seed-starter-content.notes.md`).

## Dependencies

- Depends on implemented public modules from M1-01, M1-02, M1-03 and card-field behavior from M1-07.
- Supports web M1 pages and quote-form prefills by providing complete linked starter data before M3 admin CRUD exists.

## Assumptions

- This slice stays additive at the data level and does not remove user-created content.
- Public quote requests keep using existing validation and publication checks from M1-04/M1-05.
- Seeded "hidden price" examples are published but return `null` price via `isPricePublic = false` (not by unpublishing the row).
- Starter content volume target is 5-10 records per public catalog set (destinations, trips, hotels, vehicles), while still satisfying visibility/linking coverage.
- Each published starter hotel and vehicle has 3-6 images for carousel UX.
- Starter content uses real demo-oriented Pakistan tourism examples (not generic placeholders).
- Image URLs may be temporary placeholders in M1-06 and can be replaced later without schema changes.
- Seed ownership boundary: seed touches only seed-owned rows and never updates manual rows created outside the seed set.
- Seed rows are inserted once. Existing seed rows are intentionally not overwritten, so later edits stay in place; changing starter content means deleting that seed row or using the M3 admin tools once they exist.

## Test evidence

Written first, then implemented (strict TDD). The unit tests are co-located; the seed verification runs against the `_test` database and the real public HTTP routes.

| AC    | Level                    | File                                                                                                | Test name / check                                                                                     |
| ----- | ------------------------ | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| AC-1  | HTTP (e2e)               | `test/starter-content-seed.e2e-spec.ts`                                                             | `AC-1 reruns without duplicates and leaves non-seed rows untouched`                                   |
| AC-2  | HTTP (e2e)               | `test/starter-content-seed.e2e-spec.ts`                                                             | `AC-2 seeds featured and non-featured destinations and trips with enough volume`                      |
| AC-3  | HTTP (e2e)               | `test/starter-content-seed.e2e-spec.ts`                                                             | `AC-3 seeds visible and hidden prices for trips, hotels and vehicles`                                 |
| AC-4  | HTTP (e2e) + database    | `test/starter-content-seed.e2e-spec.ts`                                                             | `AC-4 gives every published hotel and vehicle 3-6 ordered images`                                     |
| AC-5  | Database (e2e)           | `test/starter-content-seed.e2e-spec.ts`                                                             | `AC-5 links destinations, trips, departures, hotels, room types, rates and vehicles`                  |
| AC-6  | HTTP (e2e)               | `test/starter-content-seed.e2e-spec.ts`                                                             | `AC-6 fills bestSeason and cardNote for the trip cards`                                               |
| AC-7  | HTTP (e2e)               | `test/starter-content-seed.e2e-spec.ts`                                                             | `AC-7 seeds a resolvable trip, departure, hotel, room type and vehicle chain`                         |
| AC-8  | Unit (pure) + HTTP (e2e) | `src/prisma/starter-content/starter-content.logic.spec.ts`, `test/starter-content-seed.e2e-spec.ts` | `starter content logic` date/image tests and `AC-8 keeps seeded departures and rates valid for today` |
| AC-9  | HTTP (e2e)               | `test/starter-content-seed.e2e-spec.ts`                                                             | `AC-9 keeps unpublished seed examples out of public responses`                                        |
| AC-10 | Command check            | `npm run openapi:check`                                                                             | Regenerates `openapi.json`; no diff because no endpoint or DTO changed                                |

Focused run: 8 unit tests passed; 9 seed e2e tests passed.

Full local gate:

- `npm run lint` — clean.
- `npm run format:check` — clean.
- `npm run typecheck` — clean.
- `npm test` — 159 unit tests (18 files) and 134 HTTP e2e tests (10 files) passed.
- `npm run openapi:check` — `openapi.json` unchanged.

The e2e file shares one seed run across its read-only tests (the seed is setup data, not per-test business data). AC-1 creates its own manual row and reruns the seed inside the test.
