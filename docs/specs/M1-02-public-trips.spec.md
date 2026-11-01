# M1-02 Public trips API

Status: implemented
Approved: November 2nd, 2026
Repo: api
Related spec: none
Tests: first (unit + HTTP e2e), see Test evidence plan

## Goal

Add public trip endpoints so the website can list published trips with filters and open one trip page by slug, including itinerary and departures, without login.

## Non-goals

- No public hotels, vehicles, contact or quote-request endpoints (M1-03 onward).
- No admin trip CRUD or departure management endpoints (M3).
- No quick quote creation or lead writes (M1-04 and M1-05).
- No seed-content expansion in this slice (M1-06).

## Acceptance criteria

- AC-1 Given the API is running, when `GET /api/v1/public/trips` is called without auth, then it returns `200` with the standard list response shape `{ data, meta }`.
- AC-2 Given trips exist, when the list endpoint runs, then it returns only rows with `isPublished = true` and `deletedAt = null` (never unpublished or archived trips).
- AC-3 Given filters are sent, when `category`, `type`, `destinationSlug` and `featured` are provided, then only matching published trips are returned.
- AC-4 Given a trip has `isPricePublic = false`, when list or detail responses are returned, then `defaultPrice`, `startingPrice` and departure prices are `null` (the website can show "Price on request").
- AC-5 Given a trip has `isPricePublic = true`, when list or detail responses are returned, then `defaultPrice` and `startingPrice` are returned, and each visible departure may return its own price.
- AC-6 Given pagination query params are sent, when `page` and `pageSize` are valid, then the endpoint returns that page and `meta` includes `page`, `pageSize` and `total`.
- AC-7 Given `featured=true`, when the list endpoint returns rows, then rows are ordered by `sortOrder` ascending and then `title` ascending.
- AC-8 Given a published trip slug exists, when `GET /api/v1/public/trips/:slug` is called, then it returns `200` with trip core fields, images, itinerary days, inclusions/exclusions and future bookable departures.
- AC-9 Given a slug does not exist or points to unpublished/archived data, when the detail endpoint is called, then it returns `404` in the standard error shape.
- AC-10 Given Swagger export runs, when `npm run openapi:export` is executed, then `openapi.json` includes both trip endpoints, filter query params and enum values used by the website (trip categories and trip type).
- AC-11 Given these are public endpoints, when requests are served, then global request-id, logging, helmet and throttling still apply.

## Affected modules

- `src/public/trips/public-trips.module.ts` (new).
- `src/public/trips/public-trips.controller.ts` (new public read routes).
- `src/public/trips/public-trips.service.ts` (new read orchestration).
- `src/public/trips/public-trips.logic.ts` + `.spec.ts` (new pure mapping/filter helpers where useful).
- `src/public/trips/dto/*` (request query DTOs and response DTOs).
- `src/app.module.ts` (imports the new public trips module).
- `prisma/schema.prisma` (trip-related models and enums for this slice).
- `prisma/migrations/20261101192211_m1_02_public_trips/*` (new migration).
- `test/public-trips.e2e-spec.ts` (new HTTP tests).
- `test/factories/public-content.factory.ts` (trip/day/inclusion/image/departure factory helpers).
- `openapi.json` (regenerated after endpoint addition).

## API contract

- Method/path: `GET /api/v1/public/trips`
  - Auth: public.
  - Query params / filters:
    - `category?: TripCategory` (public values: `students`, `families`, `honeymoon`, `friends_and_solo`, `corporate`, `visitors_from_abroad`; `custom` is not returned for listed trips)
    - `type?: TripType` (`scheduled`, `flexible`, `both`)
    - `destinationSlug?: string` (destination slug such as `hunza-valley`)
    - `featured?: boolean`
    - `page?: number` (default `1`, minimum `1`)
    - `pageSize?: number` (default `20`, minimum `1`, maximum `50`)
  - `200` response (list shape):
    - `data: PublicTripListItemDto[]`
    - `meta: { page, pageSize, total }`
  - Trip list item fields (planned):
    - `id: string`
    - `title: string`
    - `slug: string`
    - `categories: TripCategory[]`
    - `type: TripType`
    - `durationDays: number`
    - `startCity: string`
    - `scheduleLabel: string | null`
    - `highlights: string[]`
    - `isFeatured: boolean`
    - `coverImageUrl: string | null`
    - `defaultPrice: number | null` (the trip's default package price; `null` when hidden)
    - `startingPrice: number | null` (the lowest visible starting price for public display; `null` when hidden)

- Method/path: `GET /api/v1/public/trips/:slug`
  - Auth: public.
  - Path param: `slug: string`.
  - `200` response: `data: PublicTripDetailDto`.
  - Trip detail fields (planned):
    - Core: `id`, `title`, `slug`, `description`, `categories`, `type`, `durationDays`, `startCity`, `scheduleLabel`, `highlights`, `isFeatured`, `defaultPrice`, `startingPrice`
    - `destinations[]`: `{ id, name, slug, region, summary }`
    - `images[]`: `{ id, url, sortOrder }`
    - `itineraryDays[]`: `{ id, dayNumber, title, details, meals, overnightPlace, travelTime }`
    - `inclusions[]`: `{ id, text, kind }` where `kind` is `included | excluded`
    - `departures[]`: `{ id, startDate, seatsTotal, seatsTaken, status, departurePrice }` (future bookable only; `departurePrice` follows visibility rules)

- Price meaning:
  - `defaultPrice` is the trip's package price (`trip.base_price` in the database).
  - `departurePrice` is that departure's effective price: its `priceOverride` when set, otherwise `defaultPrice`.
  - `startingPrice` is the lowest effective price among `defaultPrice` and the future bookable departures.

- Error responses: `400`, `404`, `429` use the standard error shape `{ statusCode, message, errors }`.
- Swagger/OpenAPI:
  - Tag: `Public Trips`.
  - Operation names: `listPublicTrips`, `getPublicTripBySlug`.
  - OpenAPI documents the query enums used by web filters (trip category and trip type).

## Data and transaction behavior

- Planned migration name: `m1_02_public_trips`.
- Applied migration: `20261101192211_m1_02_public_trips` (additive only: new enums, tables, indexes and foreign keys; no existing column or row is changed).
- Planned tables added in this slice:
  - `trip`
  - `trip_destination`
  - `trip_day`
  - `trip_inclusion`
  - `trip_image`
  - `departure`
- Planned enums added in this slice (exact names to match Prisma style):
  - `trip_category`
  - `trip_type`
  - `trip_meal`
  - `trip_inclusion_kind`
  - `departure_status` (values: `scheduled` bookable, `cancelled`, `completed`)
- Planned constraints/indexes:
  - unique `trip.slug`
  - index on `trip.is_published`, `trip.is_featured`, `trip.deleted_at`, `trip.type`
  - index on `trip.sort_order` for featured ordering
  - FK indexes on `trip_destination.trip_id`, `trip_destination.destination_id`, `trip_day.trip_id`, `trip_inclusion.trip_id`, `trip_image.trip_id`, `departure.trip_id`
  - unique composite on `trip_destination (trip_id, destination_id)`
  - unique composite on `trip_day (trip_id, day_number)`
- Read-only endpoints: no write transaction is required.
- Soft delete rule applies: archived rows (`deletedAt != null`) are never returned.
- Public price visibility rule applies at response mapping time: when `isPricePublic = false`, return `null` for `defaultPrice`, `startingPrice` and `departurePrice`.
- `startingPrice` is the smallest visible public starting value for the trip (from the default trip price and future bookable departures).

## Authorization behavior

- Both endpoints are public (no login, no `@Roles`).
- No `/me` ownership rule applies.
- Staff and customer role permissions are unchanged in this slice.

## Error behavior

- `400` for invalid query/path inputs (for example unknown `category` or `type`, invalid `featured`, invalid pagination values).
- `404` for unknown slug or slug that is unpublished/archived.
- `429` when throttling limits are exceeded.
- `401` and `403` are not expected because these endpoints are public.
- `409` is not applicable in this read-only slice.

## Observability behavior

- Request logging remains through the global interceptor with method, path, status, latency and request id.
- Logs and responses must not include secrets.
- No personal data should be logged for these endpoints.
- No audit-log write is needed because this slice is read-only.

## Open questions

None.

## Dependencies

- Depends on M1-01 (destinations and destination enums/models already in place).
- Unblocks web M1 trips listing and trip detail pages.

## Assumptions

- Trips use the same pagination defaults as destinations (`page=1`, `pageSize=20`, cap `50`).
- Trip categories on listed trips never include `custom` (that value remains lead-only).
- Ordering for featured results uses `sortOrder` then `title`; if `featured` is not requested, the same deterministic ordering is still preferred.
- "Future bookable departures" means departures with a start date on or after the request date and a status that allows booking.
- "Status that allows booking" means `scheduled`. `cancelled` and `completed` departures are never returned publicly.
- The database keeps the requirements column name `base_price`; the public API exposes it as `defaultPrice` so the field reads clearly for the website.

## Test evidence

Planned tests (written before the production code):

| AC    | Level       | File                                          | Test name / check                                                                                 |
| ----- | ----------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| AC-1  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `is public and returns an empty page in the standard list shape`                                  |
| AC-1  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `returns the documented card fields`                                                              |
| AC-2  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `excludes unpublished and archived trips`                                                         |
| AC-3  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `filters by category` / `filters by type` / `filters by destination slug` / `filters by featured` |
| AC-4  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `returns null prices when the trip price is hidden`                                               |
| AC-4  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `returns null prices on the detail when the trip price is hidden`                                 |
| AC-5  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `returns default and starting prices when the trip price is public`                               |
| AC-6  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `paginates with page and pageSize and reports the total`                                          |
| AC-7  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `orders featured trips by sort order then title`                                                  |
| AC-7  | Unit (pure) | `src/public/trips/public-trips.logic.spec.ts` | cover image, departure price, starting price and date helpers (11 tests)                          |
| AC-8  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `returns the trip with images, itinerary, inclusions and future departures`                       |
| AC-8  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `returns only future scheduled departures`                                                        |
| AC-9  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `returns 404 for an unknown slug` / `returns 404 for an unpublished or archived trip`             |
| AC-10 | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `documents both endpoints and the filter enums in the OpenAPI document`                           |
| AC-11 | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `keeps the request id, helmet headers and throttling headers`                                     |
| AC-11 | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `rejects an unknown category` / `rejects an unknown type` with the standard 400 shape             |

RED (November 2nd, 2026), before any production code existed:

```text
npx vitest run src/public/trips/public-trips.logic.spec.ts
  Test Files 1 failed (1), Tests no tests
  -> Cannot find module './public-trips.logic.js'

npm run test:e2e -- test/public-trips.e2e-spec.ts
  Test Files 1 failed (1), Tests 19 failed | 1 passed (20)
  -> TypeError: Cannot read properties of undefined (reading 'create')   (Prisma model missing)
  -> TypeError: Cannot read properties of undefined (reading 'get')      (route missing in OpenAPI)
  -> the "unknown slug returns 404" case passed only because every route was missing
```

GREEN (November 2nd, 2026):

| AC    | Level       | File                                          | Test name / check                                                           | Result |
| ----- | ----------- | --------------------------------------------- | --------------------------------------------------------------------------- | ------ |
| AC-1  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `is public and returns an empty page in the standard list shape`            | pass   |
| AC-1  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `returns the documented card fields`                                        | pass   |
| AC-2  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `excludes unpublished and archived trips`                                   | pass   |
| AC-3  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `filters by category`                                                       | pass   |
| AC-3  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `filters by type`                                                           | pass   |
| AC-3  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `filters by destination slug`                                               | pass   |
| AC-3  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `filters by featured`                                                       | pass   |
| AC-4  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `returns null prices when the trip price is hidden`                         | pass   |
| AC-4  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `returns null prices on the detail when the trip price is hidden`           | pass   |
| AC-5  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `returns default and starting prices when the trip price is public`         | pass   |
| AC-6  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `paginates with page and pageSize and reports the total`                    | pass   |
| AC-7  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `orders featured trips by sort order then title`                            | pass   |
| AC-7  | Unit (pure) | `src/public/trips/public-trips.logic.spec.ts` | 11 pure helper tests                                                        | pass   |
| AC-8  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `returns the trip with images, itinerary, inclusions and future departures` | pass   |
| AC-8  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `returns only future scheduled departures`                                  | pass   |
| AC-9  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `returns 404 for an unknown slug`                                           | pass   |
| AC-9  | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `returns 404 for an unpublished or archived trip`                           | pass   |
| AC-10 | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `documents both endpoints and the filter enums in the OpenAPI document`     | pass   |
| AC-11 | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `keeps the request id, helmet headers and throttling headers`               | pass   |
| AC-11 | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `rejects an unknown category with the standard 400 shape`                   | pass   |
| AC-11 | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `rejects an unknown type with the standard 400 shape`                       | pass   |

Full commands, all on November 2nd, 2026:

```text
npm run lint            exit 0
npm run typecheck       exit 0
npm run format:check    all files use Prettier code style
npm run test:unit       12 files, 77 tests passed
npm run test:e2e        7 files, 70 tests passed
npm run openapi:export  exit 0; openapi.json has both public trip paths
```

## Migration and rollout notes

- Migration `20261101192211_m1_02_public_trips` only adds objects: five enums,
  six tables (`trip`, `trip_destination`, `trip_day`, `trip_inclusion`,
  `trip_image`, `departure`), their indexes and foreign keys. No existing
  column or row is changed, so it is safe on a database that already has data.
- Applied with `npx prisma migrate dev --name m1_02_public_trips` on the dev
  database and `npm run db:migrate:test` on `turaco_test`. CI repeats
  `prisma migrate deploy` from the same file.
