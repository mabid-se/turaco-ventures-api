# M1-03 Public hotels and vehicles API

Status: implemented
Approved: November 3rd, 2026
Repo: api
Related spec: none
Tests: first (unit + HTTP e2e), see Test evidence plan

## Goal

Add public hotels and vehicles list endpoints so the website can show published options with filters and show a starting price ("From PKR ...") only when the business allows that price to be visible on the website.

## Non-goals

- No hotel or vehicle detail endpoint in this slice (list endpoints only).
- No lead/contact/quote creation (M1-04 and M1-05).
- No admin CRUD for hotels, vehicles, room types or rates (M3).
- No vendor management in this slice (M3).
- No seed-content expansion in this slice (M1-06).

## Acceptance criteria

- AC-1 Given the API is running, when `GET /api/v1/public/hotels` is called without auth, then it returns `200` in the standard list response shape `{ data, meta }`.
- AC-2 Given hotels exist, when the hotels list endpoint runs, then it returns only hotels that are published and not archived, and whose destination is also published and not archived.
- AC-3 Given hotel filters are sent, when `destinationSlug`, `page` and `pageSize` are provided, then only matching published hotels are returned and pagination metadata is correct.
- AC-4 Given hotel cards are returned, when each row is mapped, then each card includes the documented fields (hotel identity, destination teaser, amenities, cover image, and `startingPrice`).
- AC-5 Given hotel pricing is evaluated, when price visibility is off for that hotel (`isPricePublic = false`) then `startingPrice` is `null`; when price visibility is on (`isPricePublic = true`) then `startingPrice` is the lowest current room-per-night rate for that hotel (or `null` if no current rate exists).
- AC-6 Given the API is running, when `GET /api/v1/public/vehicles` is called without auth, then it returns `200` in the standard list response shape `{ data, meta }`.
- AC-7 Given vehicles exist, when the vehicles list endpoint runs, then it returns only rows with `isPublished = true` and `deletedAt = null`, and `type` filter returns only matching vehicle types.
- AC-8 Given vehicle cards are returned, when each row is mapped, then each card includes the documented fields (name, type, capacity, description, features, cover image, and `startingPrice`), and `startingPrice` follows the same visibility rule (`null` when price is not public).
- AC-9 Given invalid query values are sent (unknown `type`, invalid pagination), when validation runs, then the endpoints return `400` in the standard error shape; and throttling still returns `429` when exceeded.
- AC-10 Given Swagger export runs, when `npm run openapi:export` is executed, then `openapi.json` includes both endpoints, their query parameters, and enum values used by the website (including vehicle type values).

## Affected modules

- `src/public/hotels/public-hotels.module.ts` (new).
- `src/public/hotels/public-hotels.controller.ts` (new public read route).
- `src/public/hotels/public-hotels.service.ts` (new read orchestration).
- `src/public/hotels/dto/*` (hotel query and response DTOs).
- `src/public/vehicles/public-vehicles.module.ts` (new).
- `src/public/vehicles/public-vehicles.controller.ts` (new public read route).
- `src/public/vehicles/public-vehicles.service.ts` (new read orchestration).
- `src/public/vehicles/dto/*` (vehicle query and response DTOs).
- `src/common/listing/public-listing.logic.ts` + `.spec.ts` (shared pure helpers for the cover image, the Pakistan "today" date and the price rule; both lists use them so the rule is tested once).
- `src/app.module.ts` (imports the new public hotels and vehicles modules).
- `prisma/schema.prisma` (vehicle models/enums plus hotel/vehicle rate models for this slice).
- `prisma/migrations/<timestamp>_m1_03_public_hotels_and_vehicles/*` (new migration).
- `test/public-hotels-vehicles.e2e-spec.ts` (new HTTP tests).
- `test/factories/public-content.factory.ts` (add vehicle, room type and rate helpers for test setup).
- `openapi.json` (regenerated after endpoint addition).

## API contract

- Method/path: `GET /api/v1/public/hotels`
  - Auth: public.
  - Query params / filters:
    - `destinationSlug?: string` (destination slug such as `hunza-valley`)
    - `page?: number` (default `1`, minimum `1`)
    - `pageSize?: number` (default `20`, minimum `1`, maximum `50`)
  - `200` response (list shape):
    - `data: PublicHotelListItemDto[]`
    - `meta: { page, pageSize, total }`
  - Hotel list item fields (planned):
    - `id: string`
    - `name: string`
    - `destination: { id: string; name: string; slug: string }`
    - `address: string`
    - `starRating: number | null`
    - `amenities: string[]`
    - `coverImageUrl: string | null`
    - `startingPrice: number | null` (lowest current room-per-night rate when visible on website)

- Method/path: `GET /api/v1/public/vehicles`
  - Auth: public.
  - Query params / filters:
    - `type?: VehicleType` (`car`, `van`, `jeep`, `coaster`, `bus`)
    - `page?: number` (default `1`, minimum `1`)
    - `pageSize?: number` (default `20`, minimum `1`, maximum `50`)
  - `200` response (list shape):
    - `data: PublicVehicleListItemDto[]`
    - `meta: { page, pageSize, total }`
  - Vehicle list item fields (planned):
    - `id: string`
    - `name: string`
    - `type: VehicleType`
    - `capacity: number`
    - `description: string`
    - `features: string[]`
    - `coverImageUrl: string | null`
    - `startingPrice: number | null` (lowest current day rate when visible on website)

- Error responses: `400`, `429` use the standard error shape `{ statusCode, message, errors }`.
- Swagger/OpenAPI:
  - Tags: `Public Hotels`, `Public Vehicles`.
  - Operation names: `listPublicHotels`, `listPublicVehicles`.
  - Enum values used by filters are fully documented in OpenAPI for frontend client generation.

## Data and transaction behavior

- Planned migration name: `m1_03_public_hotels_and_vehicles`.
- Planned tables read:
  - `hotel`, `hotel_image`, `destination`.
  - `hotel_room_type`, `hotel_rate` (for current room rates and hotel `startingPrice`).
  - `vehicle`, `vehicle_image`, `vehicle_rate` (for vehicle list and `startingPrice`).
- Planned enum added in this slice:
  - `vehicle_type` with values `car`, `van`, `jeep`, `coaster`, `bus`.
- Planned constraints/indexes:
  - index/filter support on public visibility fields (`is_published`, `deleted_at`) for new `vehicle` table.
  - index on `vehicle.type` for public filter.
  - FK indexes for `vehicle_image.vehicle_id`, `vehicle_rate.vehicle_id`, `hotel_room_type.hotel_id`, `hotel_rate.room_type_id`.
  - unique composite for `hotel_room_type (hotel_id, name)` to avoid duplicate room labels per hotel.
- Price selection rules:
  - Hotel `startingPrice` is the minimum `hotel_rate.price_per_night` among rates valid "today" for that hotel's room types.
  - Vehicle `startingPrice` is the minimum `vehicle_rate.price_per_day` among rates valid "today" for that vehicle.
  - A rate is valid when:
    - `validFrom` is null or `validFrom <= today` (Pakistan calendar day, `Asia/Karachi`)
    - and `validTo` is null or `validTo >= today` (Pakistan calendar day, `Asia/Karachi`)
  - If no valid rate exists, `startingPrice` is `null`.
  - If `isPricePublic = false`, `startingPrice` is always `null` even if rates exist.
- Public-content visibility rule:
  - A hotel is shown only when both the hotel row and its destination row are published and not archived.
- Endpoints are read-only; no write transaction is required.
- Soft delete rule applies: archived rows (`deletedAt != null`) are never returned.

## Authorization behavior

- Both endpoints are public (no login, no `@Roles`).
- No `/me` ownership rule applies.
- Staff/customer role permissions are unchanged in this slice.

## Error behavior

- `400` for invalid query/path inputs (for example unknown `type`, invalid pagination values).
- `429` when throttling limits are exceeded.
- `404` is not expected in normal behavior for these list-only endpoints.
- `401` and `403` are not expected because endpoints are public.
- `409` is not applicable in this read-only slice.

## Observability behavior

- Request logging remains through the global interceptor with method, path, status, latency and request id.
- Logs and responses must not include secrets.
- No personal data should be logged for these endpoints.
- No audit-log write is needed because this slice is read-only.

## Open questions

None.

## Dependencies

- Depends on M1-01 (destinations) and M1-02 (public list patterns, pagination, OpenAPI conventions).
- Unblocks web M1 hotel and vehicle listing pages and related filter UI.

## Assumptions

- Pagination defaults and cap match existing public list endpoints (`page=1`, `pageSize=20`, cap `50`).
- Results are deterministically ordered (planned: `name` ascending for both lists unless you want a different order).
- Vehicles do not need a public detail page in M1.
- Hotels are filtered by `destinationSlug` (not by destination id).
- Rate validity for "today" uses Pakistan calendar day (`Asia/Karachi`).

## Test evidence

Planned tests (written before production code):

| AC    | Level       | File                                              | Test name / check                                                                        |
| ----- | ----------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| AC-1  | HTTP (e2e)  | `test/public-hotels-vehicles.e2e-spec.ts`         | `is public and returns an empty page in the standard list shape` (hotels)                |
| AC-2  | HTTP (e2e)  | `test/public-hotels-vehicles.e2e-spec.ts`         | `excludes unpublished and archived hotels and hotels under hidden destinations`          |
| AC-3  | HTTP (e2e)  | `test/public-hotels-vehicles.e2e-spec.ts`         | `filters by destination slug and paginates with meta`                                    |
| AC-4  | HTTP (e2e)  | `test/public-hotels-vehicles.e2e-spec.ts`         | `returns the documented hotel card fields`                                               |
| AC-5  | Unit (pure) | `src/common/listing/public-listing.logic.spec.ts` | `pickStartingPrice` (7 cases: hidden, no rates, lowest, not started, ended, today, none) |
| AC-5  | HTTP (e2e)  | `test/public-hotels-vehicles.e2e-spec.ts`         | `returns a null starting price when the hotel price is hidden`                           |
| AC-5  | HTTP (e2e)  | `test/public-hotels-vehicles.e2e-spec.ts`         | `returns the lowest current room rate when the price is public`                          |
| AC-5  | HTTP (e2e)  | `test/public-hotels-vehicles.e2e-spec.ts`         | `returns a null starting price when no rate is valid today`                              |
| AC-6  | HTTP (e2e)  | `test/public-hotels-vehicles.e2e-spec.ts`         | `is public and returns an empty page in the standard list shape` (vehicles)              |
| AC-7  | HTTP (e2e)  | `test/public-hotels-vehicles.e2e-spec.ts`         | `excludes unpublished and archived vehicles and filters by type`                         |
| AC-8  | Unit (pure) | `src/common/listing/public-listing.logic.spec.ts` | same price rule, shared by both lists                                                    |
| AC-8  | HTTP (e2e)  | `test/public-hotels-vehicles.e2e-spec.ts`         | `returns the documented vehicle card fields`                                             |
| AC-8  | HTTP (e2e)  | `test/public-hotels-vehicles.e2e-spec.ts`         | `returns a null starting price when hidden and the lowest current day rate when public`  |
| AC-9  | HTTP (e2e)  | `test/public-hotels-vehicles.e2e-spec.ts`         | `rejects an unknown vehicle type with the standard 400 shape`                            |
| AC-9  | HTTP (e2e)  | `test/public-hotels-vehicles.e2e-spec.ts`         | `rejects a page size above the cap on both lists`                                        |
| AC-9  | HTTP (e2e)  | `test/public-hotels-vehicles.e2e-spec.ts`         | `keeps the request id, helmet headers and throttling headers`                            |
| AC-10 | HTTP (e2e)  | `test/public-hotels-vehicles.e2e-spec.ts`         | `documents both endpoints and the vehicle type enum in the OpenAPI document`             |

RED (November 3rd, 2026), before any production code existed:

```text
npx vitest run src/common/listing/public-listing.logic.spec.ts
  Test Files 1 failed (1), Tests no tests
  -> Cannot find module './public-listing.logic.js'

npm run test:e2e -- test/public-hotels-vehicles.e2e-spec.ts
  Test Files 1 failed (1), Tests 15 failed (15)
  -> expected 200 "OK", got 404 "Not Found"    (routes missing)
  -> TypeError: Cannot read properties of undefined (reading 'create')
     (vehicle, hotelRoomType and vehicleRate models missing)
  -> TypeError: Cannot read properties of undefined (reading 'get')
     (new paths missing from the OpenAPI document)
```

GREEN (November 3rd, 2026):

| AC    | Level       | File                                              | Test name / check                                            | Result |
| ----- | ----------- | ------------------------------------------------- | ------------------------------------------------------------ | ------ |
| AC-1  | HTTP (e2e)  | `test/public-hotels-vehicles.e2e-spec.ts`         | hotels empty page in the standard list shape                 | pass   |
| AC-2  | HTTP (e2e)  | `test/public-hotels-vehicles.e2e-spec.ts`         | unpublished/archived hotels and hidden destinations excluded | pass   |
| AC-3  | HTTP (e2e)  | `test/public-hotels-vehicles.e2e-spec.ts`         | destination slug filter and pagination                       | pass   |
| AC-4  | HTTP (e2e)  | `test/public-hotels-vehicles.e2e-spec.ts`         | hotel card fields                                            | pass   |
| AC-5  | Unit (pure) | `src/common/listing/public-listing.logic.spec.ts` | 7 price-rule cases + 6 date/cover cases (13 unit tests)      | pass   |
| AC-5  | HTTP (e2e)  | `test/public-hotels-vehicles.e2e-spec.ts`         | hidden price, lowest current room rate, no valid rate today  | pass   |
| AC-6  | HTTP (e2e)  | `test/public-hotels-vehicles.e2e-spec.ts`         | vehicles empty page in the standard list shape               | pass   |
| AC-7  | HTTP (e2e)  | `test/public-hotels-vehicles.e2e-spec.ts`         | unpublished/archived excluded, type filter                   | pass   |
| AC-8  | HTTP (e2e)  | `test/public-hotels-vehicles.e2e-spec.ts`         | vehicle card fields, hidden and lowest current day rate      | pass   |
| AC-9  | HTTP (e2e)  | `test/public-hotels-vehicles.e2e-spec.ts`         | unknown type, page size cap, request id/helmet/throttle      | pass   |
| AC-10 | HTTP (e2e)  | `test/public-hotels-vehicles.e2e-spec.ts`         | OpenAPI paths and vehicle type enum                          | pass   |

Full commands, all on November 3rd, 2026:

```text
npm run lint            exit 0
npm run typecheck       exit 0
npm run format:check    all files use Prettier code style
npm run test:unit       13 files, 90 tests passed
npm run test:e2e        8 files, 85 tests passed
npm run openapi:export  exit 0; openapi.json has both new public paths
```

## Migration and rollout notes

- Migration `20261103030000_m1_03_public_hotels_and_vehicles` only adds objects:
  the `vehicle_type` enum and the tables `hotel_room_type`, `hotel_rate`,
  `vehicle`, `vehicle_image` and `vehicle_rate`, with their indexes and foreign
  keys. No existing column or row is changed, so it is safe on a database that
  already has data.
- Applied with `npx prisma migrate deploy` on the dev database and
  `npm run db:migrate:test` on `turaco_test`. CI repeats `prisma migrate deploy`
  from the same file.
