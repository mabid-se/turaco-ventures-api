# M1-08 Public listing and quote parity

Status: implemented
Implemented: November 9th, 2026
Repo: api
Related spec: `docs/specs/M0/M0-09-requirements-alignment-with-web.spec.md` (decisions 27 and 28), web M1 pages (`turaco-web` M1-03 to M1-06)
Tests: first (unit + HTTP e2e), see Test evidence
Drafted: November 9th, 2026
Approved: November 9th, 2026

## Goal

Bring the public API responses and quote-request validation to parity with the approved website mockups and the November 9th, 2026 requirements decisions, so the web can build destinations, trips, hotels, vehicles and quote pages without temporary field workarounds.

## Non-goals

- No new public endpoints; this slice extends existing M1 endpoints only.
- No admin CRUD for these new fields (captions, season months, stops, attraction order); admin write flows stay in M3.
- No quotation creation, pricing calculation or money writes (public quote requests remain lead-only).
- No auth or role changes (M2).
- No dependency changes.

## Acceptance criteria

- AC-1 Given a published destination with images, attractions, season-month data, travel tips and linked hotels, when `GET /api/v1/public/destinations/:slug` is called, then:
  - destination `images[]` include `id`, `url`, `sortOrder` and nullable `caption`
  - `attractions[]` are ordered by `sortOrder`, then `name`
  - `seasonMonths` returns exactly 12 values from January (`best`, `possible`, `closed`)
  - `bestSeason` is derived from `seasonMonths` (for example `May–Sep`, or `null` when no month is `best`)
  - `travelTips` is a string list (ordered)
  - `hotels[]` use the same card DTO as `GET /api/v1/public/hotels`.

- AC-2 Given published hotels and vehicles with multiple images and room types, when `GET /api/v1/public/hotels` and `GET /api/v1/public/vehicles` are called, then each card still keeps `coverImageUrl` and also returns `images[]` (`url`, `sortOrder`, nullable `caption`); hotel cards also return `roomTypes[]` (`id`, `name`, `capacity`) with archived room types hidden.

- AC-3 Given trips of type `scheduled`, `flexible` and `both`, when `GET /api/v1/public/trips?type=scheduled` or `type=flexible` is called, then trips of the requested type and `both` are returned; when `type=both` is called, only `both` trips are returned.

- AC-4 Given trips with and without future scheduled departures, when `GET /api/v1/public/trips?sort=next_departure` is called, then trips with a future scheduled departure come first (earliest departure first), followed by the rest ordered by `sortOrder`, then `title`; without `sort`, ordering remains `sortOrder`, then `title`.

- AC-5 Given a published trip with captioned images and itinerary stops, when `GET /api/v1/public/trips/:slug` is called, then trip `images[]` include nullable `caption`, and each itinerary day includes ordered `stops[]` (`time` as `HH:mm`, `label`).

- AC-6 Given a hotel quote request (`requestType=hotel`), when `POST /api/v1/public/quote-requests` is called, then `roomTypeId` is optional for each chosen hotel, `rooms` remains required (`>= 1`), and a provided `roomTypeId` must belong to that hotel.

- AC-7 Given public read and write calls in this slice, when they execute, then unpublished or archived data remains hidden/rejected exactly as before (including nested lists such as room types and stops), and price-visibility rules (`is_price_public`) remain unchanged.

- AC-8 Given OpenAPI export runs, when `npm run openapi:export` is executed, then all new query params and DTO fields are documented with correct nullable/array/enum typing, including:
  - trip list `sort` enum with `next_departure`
  - `seasonMonths` enum-array values
  - image captions
  - trip-day stops
  - hotel card `roomTypes` and `images`.

- AC-9 Given `npm run db:seed` runs, when starter content is inserted, then seed data includes values for captions, destination season months, destination travel tips list, attraction sort order and trip-day stops so every new public field is exercised.

## Affected modules

- `prisma/schema.prisma`:
  - destination content fields (`seasonMonths`, `travelTips` list)
  - image captions on destination/trip/hotel/vehicle image models
  - attraction ordering (`sortOrder`)
  - new trip-day-stop model and relation
  - any required enums for month-state values.
- `prisma/migrations/<timestamp>_m1_08_public_listing_and_quote_parity/*` (new migration).
- `src/public/destinations/*` DTO/service/logic.
- `src/public/hotels/*` DTO/service.
- `src/public/vehicles/*` DTO/service.
- `src/public/trips/*` query DTO/service/logic/response DTO.
- `src/public/leads/public-leads.logic.ts` and `src/public/leads/lead-references.service.ts` (hotel `roomTypeId` optional rule).
- `src/public/leads/dto/create-quote-request.dto.ts` and OpenAPI schema (contract clarity; behavior must match DTO docs).
- Seed files under `src/prisma/starter-content/*`.
- Tests:
  - `src/public/destinations/public-destinations.logic.spec.ts`
  - `src/public/trips/public-trips.logic.spec.ts`
  - `src/public/leads/public-leads.logic.spec.ts`
  - `test/public-destinations.e2e-spec.ts`
  - `test/public-hotels-vehicles.e2e-spec.ts`
  - `test/public-trips.e2e-spec.ts`
  - `test/public-lead-capture.e2e-spec.ts`
  - `test/swagger-openapi.e2e-spec.ts`
- `openapi.json` (regenerated after implementation).
- `docs/PROGRESS.md`.

## API contract

All routes stay public and keep existing operation IDs.

| Method | Path                                | Contract change                                                                                                                                                                                          |
| ------ | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/v1/public/destinations`       | `bestSeason` remains in list output and is derived from month data; existing filters/pagination unchanged                                                                                                |
| GET    | `/api/v1/public/destinations/:slug` | destination images gain nullable `caption`; adds `seasonMonths: SeasonMonthState[]` (12), `travelTips: string[]`; attractions sorted by `sortOrder` then `name`; `hotels` use full public hotel card DTO |
| GET    | `/api/v1/public/hotels`             | hotel cards add `images[]` and `roomTypes[]` while keeping `coverImageUrl` and `startingPrice`                                                                                                           |
| GET    | `/api/v1/public/vehicles`           | vehicle cards add `images[]` while keeping `coverImageUrl` and `startingPrice`                                                                                                                           |
| GET    | `/api/v1/public/trips`              | type filter includes `both` for `scheduled`/`flexible`; new optional `sort=next_departure`                                                                                                               |
| GET    | `/api/v1/public/trips/:slug`        | trip images gain nullable `caption`; itinerary day adds ordered `stops[]` with `time` and `label`                                                                                                        |
| POST   | `/api/v1/public/quote-requests`     | hotel request rule changed: `roomTypeId` optional, `rooms` required; all existing status codes and duplicate/idempotency behavior unchanged                                                              |

Example additions (shape only):

```json
{
  "seasonMonths": [
    "closed",
    "closed",
    "possible",
    "best",
    "best",
    "best",
    "best",
    "best",
    "possible",
    "possible",
    "closed",
    "closed"
  ],
  "travelTips": ["Carry cash", "Keep a light jacket"],
  "images": [
    { "url": "https://cdn.example.com/hotel-1.jpg", "sortOrder": 0, "caption": "Mountain view" }
  ],
  "roomTypes": [{ "id": "...", "name": "Deluxe", "capacity": 2 }],
  "stops": [{ "time": "07:30", "label": "Pickup in Islamabad" }]
}
```

## Data and transaction behavior

- Schema change required (new migration): additive columns/tables for captions, attraction ordering, season-month values and trip-day stops, plus destination travel-tips list storage.
- Migration backfill rules (owner decision, November 9th, 2026):
  - existing destinations without month-level values get all 12 `seasonMonths` entries set to `possible`
  - existing non-empty destination travel-tips text is migrated as a one-item list (`[text]`) without newline splitting.
- Public listing endpoints remain read-only.
- `POST /public/quote-requests` keeps the current single transaction (submission-key idempotency, duplicate check, lead/lead-item insert, per-phone advisory lock); only hotel validation rules change.
- No money-changing writes, no sequence numbers and no hard deletes in this slice.
- Existing and new selects must continue to avoid N+1 query patterns for lists.

## Authorization behavior

- All affected endpoints remain public (no login, no roles).
- Existing visibility rules remain: only published, non-archived business rows are returned publicly.
- No `/me` routes and no role-guard behavior changes.

## Error behavior

- Existing shape remains `{ statusCode, message, errors }`.
- `400` cases expanded to cover:
  - invalid `sort` query value for trips
  - invalid `roomTypeId`/hotel pair on quote requests
  - missing `rooms` for hotel requests.
- `404` behavior for unknown/unpublished slugs remains unchanged.
- `409` remains duplicate quote request only; `429` remains public throttling only.
- Error responses must not expose internal IDs or hidden content details.

## Observability behavior

- Existing request logging and `x-request-id` behavior remain unchanged.
- No phone, email or other personal data is added to logs.
- No audit-log entry is required (public endpoints, no staff-sensitive write in this slice).

## Open questions

- Resolved (owner, November 9th, 2026):
  1. destination season-month backfill default is all 12 months as `possible`
  2. travel tips conversion is a one-item list (`[text]`) for non-empty existing values.

## Test evidence

Planned tests (red first, then green in Prompt B):

| AC   | Level             | File                                                                                                                      | Test name / check                                                                                                                        |
| ---- | ----------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| AC-1 | HTTP (e2e)        | `test/public-destinations.e2e-spec.ts`                                                                                    | destination detail returns captioned images, ordered attractions, seasonMonths, derived bestSeason, travelTips list, and full hotel card |
| AC-2 | HTTP (e2e)        | `test/public-hotels-vehicles.e2e-spec.ts`                                                                                 | hotels and vehicles return `images[]`; hotels return `roomTypes[]`; hidden room types are excluded                                       |
| AC-3 | HTTP (e2e)        | `test/public-trips.e2e-spec.ts`                                                                                           | `type=scheduled                                                                                                                          | flexible`includes`both`; `type=both`returns only`both` |
| AC-4 | Unit + HTTP       | `src/public/trips/public-trips.logic.spec.ts`, `test/public-trips.e2e-spec.ts`                                            | `sort=next_departure` ordering and default ordering behavior                                                                             |
| AC-5 | HTTP (e2e)        | `test/public-trips.e2e-spec.ts`                                                                                           | trip detail returns captioned images and ordered day stops (`HH:mm`, `label`)                                                            |
| AC-6 | Unit + HTTP       | `src/public/leads/public-leads.logic.spec.ts`, `test/public-lead-capture.e2e-spec.ts`                                     | hotel request accepts missing `roomTypeId`, still requires `rooms`, rejects room type not in hotel                                       |
| AC-7 | HTTP (e2e)        | `test/public-destinations.e2e-spec.ts`, `test/public-hotels-vehicles.e2e-spec.ts`, `test/public-lead-capture.e2e-spec.ts` | unpublished/archived nested rows remain hidden or rejected                                                                               |
| AC-8 | HTTP (e2e)        | `test/swagger-openapi.e2e-spec.ts`                                                                                        | OpenAPI typing for `sort`, season-month enum array, captions, stops, and roomTypes/images fields                                         |
| AC-9 | Unit + seed check | `src/prisma/starter-content/starter-content.logic.spec.ts` (+ seed verification in implementation run)                    | starter content includes values for all new public fields                                                                                |
