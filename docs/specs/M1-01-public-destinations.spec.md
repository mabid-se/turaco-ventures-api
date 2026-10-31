# M1-01 Public destinations API

Status: implemented
Approved: November 1st, 2026
Repo: api
Related spec: none
Tests: first (unit + HTTP e2e), see Test evidence plan

## Goal

Add public destination endpoints for the website so visitors can browse published destinations and open one destination page by slug without logging in.

## Non-goals

- No trips, hotels, vehicles, contact or quote-request endpoints (M1-02 onward).
- No admin CRUD for destinations (M3).
- No quick quotes or lead creation (M1-04 and M1-05).
- No seed content changes in this slice (M1-06).

## Acceptance criteria

- AC-1 Given the API is running, when `GET /api/v1/public/destinations` is called without auth, then it returns `200` with destination cards in the standard list response shape `{ data, meta }`.
- AC-2 Given destinations exist, when the list endpoint runs, then it returns only rows with `isPublished = true` and `deletedAt = null` (never archived or unpublished rows).
- AC-3 Given query filters are sent, when `q`, `region` and `featured` are provided, then only matching published destinations are returned (`q` searches both destination `name` and `summary`, case-insensitive).
- AC-4 Given `region` is provided with an invalid value, when validation runs, then the endpoint returns `400` in the standard error shape.
- AC-5 Given `featured=true`, when the list endpoint returns rows, then rows are ordered by `sortOrder` ascending and then `name` ascending.
- AC-6 Given a published destination slug exists, when `GET /api/v1/public/destinations/:slug` is called, then it returns `200` with destination details including core fields, images, attractions, and linked published hotels.
- AC-7 Given a slug does not exist or points to unpublished/archived data, when the detail endpoint is called, then it returns `404` in the standard error shape.
- AC-8 Given Swagger export runs, when `npm run openapi:export` is executed, then `openapi.json` includes both destination endpoints, their query params, and enum values (including `region`).
- AC-9 Given these are public endpoints, when requests are served, then global request-id, logging, helmet and throttling still apply.
- AC-10 Given pagination query params are sent, when `page` and `pageSize` are valid, then the endpoint returns that page and `meta` includes `page`, `pageSize` and `total`.

## Affected modules

- `src/public/destinations/public-destinations.module.ts` (new).
- `src/public/destinations/public-destinations.controller.ts` (new public read routes).
- `src/public/destinations/public-destinations.service.ts` (new read orchestration).
- `src/public/destinations/public-destinations.logic.ts` + `.spec.ts` (new pure mapping/sorting helpers, if needed).
- `src/public/destinations/dto/*` (request query DTOs and response DTOs).
- `src/app.module.ts` (imports the new public destinations module).
- `prisma/schema.prisma` (destination-related models for this slice).
- `prisma/migrations/<timestamp>_m1_01_public_destinations/*` (new migration; exact timestamp set by Prisma).
- `test/public-destinations.e2e-spec.ts` (new HTTP tests).
- `test/swagger-openapi.e2e-spec.ts` (assert new paths in docs JSON if needed).
- `openapi.json` (regenerated after endpoint addition).

## API contract

- Method/path: `GET /api/v1/public/destinations`
  - Auth: public.
  - Query params / filters:
    - `q?: string` (search text over `name` + `summary`, case-insensitive)
    - `region?: DestinationRegion` (`gilgit_baltistan`, `khyber_pakhtunkhwa`, `azad_kashmir`, `punjab`)
    - `featured?: boolean`
    - `page?: number` (default `1`, minimum `1`)
    - `pageSize?: number` (default `20`, minimum `1`, maximum `50`)
  - `200` response (planned list shape):
    - `data: PublicDestinationCardDto[]`
    - `meta: { page, pageSize, total }`
  - Destination list item fields (planned):
    - `id: string`
    - `name: string`
    - `slug: string`
    - `region: DestinationRegion`
    - `summary: string`
    - `isFeatured: boolean`
    - `coverImageUrl: string | null`

- Method/path: `GET /api/v1/public/destinations/:slug`
  - Auth: public.
  - Path param: `slug: string`.
  - `200` response (planned): `data: PublicDestinationDetailDto`.
  - Destination detail fields (planned):
    - Core: `id`, `name`, `slug`, `region`, `summary`, `description`, `bestSeason`, `travelTips`, `latitude`, `longitude`, `isFeatured`
    - `images[]`: `{ id, url, sortOrder }`
    - `attractions[]`: `{ id, name, description, imageUrl }`
    - `hotels[]`: linked published hotels with teaser fields:
      - `{ id, name, starRating, address, coverImageUrl }`

- Error responses: `400`, `404`, `429` use the standard error shape `{ statusCode, message, errors }`.
- Swagger/OpenAPI:
  - Tag: `Public Destinations`.
  - Operation names (planned): `listPublicDestinations`, `getPublicDestinationBySlug`.
  - `region` enum values are documented in OpenAPI for web filter generation.

## Data and transaction behavior

- Planned migration name: `m1_01_public_destinations`.
- Planned tables touched in this slice:
  - `destination`
  - `destination_image`
  - `attraction`
  - `hotel` (for linked hotels in destination detail)
  - `hotel_image` (cover image URL for linked hotels)
- Planned constraints/indexes:
  - unique `destination.slug`
  - indexes on `destination.region`, `destination.is_published`, `destination.is_featured`, `destination.deleted_at`
  - FK indexes on child tables (`destination_image.destination_id`, `attraction.destination_id`, `hotel.destination_id`, `hotel_image.hotel_id`)
- Endpoints are read-only; no write transaction is needed.
- No money or sequence-number behavior in this slice.
- Soft delete rule applies: archived rows (`deletedAt != null`) are never returned.

## Authorization behavior

- Both endpoints are public (no login, no `@Roles`).
- No `/me` ownership rule applies.
- Staff/customer role permissions are unchanged in this slice.

## Error behavior

- `400` for invalid query/path inputs (for example invalid `region`, non-numeric pagination).
- `404` for unknown slug or slug that is unpublished/archived.
- `429` when throttling limits are exceeded.
- `401` and `403` are not expected here because endpoints are public.
- `409` is not applicable in this read-only slice.

## Observability behavior

- Request logging remains via the global interceptor with method, path, status, latency and request id.
- The response and logs must not include secrets.
- No personal data should be logged (for these endpoints this mainly means avoiding accidental logging of full query payloads beyond existing structured line output).
- No audit-log write is needed because this slice is read-only.

## Open questions

None.

## Dependencies

- Depends on M0 foundations (config, Prisma module, global validation/error/logging, Swagger export, public health routes).
- Unblocks M1 web pages that need destination lists and destination detail pages.

## Assumptions

- Region enum starts with: `gilgit_baltistan`, `khyber_pakhtunkhwa`, `azad_kashmir`, `punjab`.
- Unpublished and archived rows should be indistinguishable from missing rows at detail level (same `404` behavior).

## Test evidence

Planned tests (all written before the code):

| AC    | Level       | File                                                        | Test name / check                                                      |
| ----- | ----------- | ----------------------------------------------------------- | ---------------------------------------------------------------------- |
| AC-1  | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `is public and returns an empty page in the standard list shape`       |
| AC-1  | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `returns the documented card fields`                                   |
| AC-2  | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `excludes unpublished and archived destinations`                       |
| AC-3  | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `searches both name and summary, ignoring case`                        |
| AC-3  | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `filters by region` / `filters by featured`                            |
| AC-4  | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `rejects an unknown region with the standard 400 shape`                |
| AC-5  | Unit (pure) | `src/public/destinations/public-destinations.logic.spec.ts` | `returns the url of the image with the lowest sort order` (cover pick) |
| AC-5  | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `orders featured destinations by sort order then name`                 |
| AC-6  | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `returns the destination with images, attractions and linked hotels`   |
| AC-7  | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `returns 404 for an unknown slug` / `unpublished or archived`          |
| AC-8  | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `documents both endpoints and the region enum in OpenAPI`              |
| AC-9  | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `keeps the request id, helmet headers and throttling headers`          |
| AC-10 | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `paginates with page and pageSize and reports the total`               |
| AC-10 | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `rejects a page size above the cap`                                    |

RED (November 1st, 2026), before any production code existed:

```text
npx vitest run src/public/destinations/public-destinations.logic.spec.ts
  Test Files 1 failed (1), Tests no tests
  -> Cannot find module './public-destinations.logic.js'

npm run test:e2e -- test/public-destinations.e2e-spec.ts
  Test Files 1 failed (1), Tests 14 failed | 1 passed (15)
  -> TypeError: Cannot read properties of undefined (reading 'create')   (Prisma model missing)
  -> TypeError: Cannot read properties of undefined (reading 'get')      (route missing in OpenAPI)
  -> the "unknown slug returns 404" case passed only because every route was missing
```

GREEN (November 1st, 2026):

| AC    | Level       | File                                                        | Test name / check                                                    | Result |
| ----- | ----------- | ----------------------------------------------------------- | -------------------------------------------------------------------- | ------ |
| AC-1  | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `is public and returns an empty page in the standard list shape`     | pass   |
| AC-1  | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `returns the documented card fields`                                 | pass   |
| AC-2  | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `excludes unpublished and archived destinations`                     | pass   |
| AC-3  | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `searches both name and summary, ignoring case`                      | pass   |
| AC-3  | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `filters by region`                                                  | pass   |
| AC-3  | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `filters by featured`                                                | pass   |
| AC-4  | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `rejects an unknown region with the standard 400 shape`              | pass   |
| AC-5  | Unit (pure) | `src/public/destinations/public-destinations.logic.spec.ts` | cover image, pagination meta (6 tests)                               | pass   |
| AC-5  | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `orders featured destinations by sort order then name`               | pass   |
| AC-6  | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `returns the destination with images, attractions and linked hotels` | pass   |
| AC-7  | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `returns 404 for an unknown slug`                                    | pass   |
| AC-7  | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `returns 404 for an unpublished or archived destination`             | pass   |
| AC-8  | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `documents both endpoints and the region enum in OpenAPI`            | pass   |
| AC-9  | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `keeps the request id, helmet headers and throttling headers`        | pass   |
| AC-10 | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `paginates with page and pageSize and reports the total`             | pass   |
| AC-10 | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`                      | `rejects a page size above the cap`                                  | pass   |

Full commands, all on November 1st, 2026:

```text
npm run lint            exit 0
npm run typecheck       exit 0
npm run format:check    all files use Prettier code style
npm run test:unit       11 files, 62 tests passed
npm run test:e2e        6 files, 50 tests passed
npm run openapi:export  exit 0; openapi.json has both public destination paths
```

## Migration and rollout notes

- Migration `20261101030000_m1_01_public_destinations` creates the enum
  `destination_region` and the tables `destination`, `destination_image`,
  `attraction`, `hotel` and `hotel_image`. It only adds objects: no existing
  column or row is dropped, so it is safe on a database that already has data.
- The Prisma CLI's schema engine could not reach Neon from the owner's Windows
  machine (`P1001`) at the time of this slice: the machine's IPv6 TLS handshake
  to Neon hangs, and the engine has no IPv4/IPv6 race, so it spent the whole
  5 second budget on IPv6. This migration was therefore applied with a one-off
  `pg` script that also recorded the matching row in `_prisma_migrations` (same
  SQL file, same checksum). `prisma.config.ts` now raises the CLI connect
  timeout so the engine falls back to IPv4; `prisma migrate status` and
  `npm run db:migrate:test` were re-run successfully after the fix, and CI runs
  `prisma migrate deploy` from the file as usual.
