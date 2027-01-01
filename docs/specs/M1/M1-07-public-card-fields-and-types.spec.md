# M1-07 Public card fields and OpenAPI types

Status: implemented
Repo: api
Related spec: web M1-01 landing page (`turaco-web/docs/specs/M1/M1-01-landing-page.spec.md`, revision 2, November 6th, 2026); API M1-01 and M1-02 (implemented).
Drafted: November 8th, 2026 (from the web M1-01 review with the owner)
Approved: November 8th, 2026
Implemented: November 8th, 2026
Tests: first (unit + HTTP e2e), see Test evidence
Order: after M1-05 (implemented) and before M1-06 (seed starter content), so the seed fills the new fields.

## Goal

Make the public list endpoints return every field the website's cards show, so that one API decides every card field (owner, November 6th, 2026). The trip card is the same on the landing page, the trips list and the destination page, and it never needs an extra detail call. Also fix the 11 fields that `openapi.json` describes as `object` instead of string or number, so the web's generated types are usable.

## Non-goals

- No new endpoints, filters or sorting.
- No changes to the M1-04 lead work.
- No seed content (M1-06 seeds the new fields).
- No admin forms for the new trip fields (M3; the admin trip form must include them, see Affected modules).
- No hotel or vehicle card changes beyond the type fixes. Their photo carousel needs an image list, which is a separate question for web M1-05.

## Acceptance criteria

- AC-1 Given a published trip with linked published destinations, when `GET /api/v1/public/trips` returns it, then `primaryDestination` is `{ name, slug, region }` of the first linked published, non-archived destination (by destination `sort_order`, then name), or `null` when there is none.
- AC-2 Given a trip with a `best_season` value (for example "May–Sep"), when it is listed, then `bestSeason` returns that text; it is `null` when empty.
- AC-3 Given a trip with future `scheduled` departures (Pakistan calendar day), when it is listed, then `nextDeparture` is `{ startDate, price }` of the earliest one. `startDate` is a `YYYY-MM-DD` date, and `price` is the departure price (override, else default), or `null` when the trip's price is not public. `nextDeparture` is `null` when there is no future scheduled departure.
- AC-4 Given a trip whose price is public, when `startingPrice` is lower than `defaultPrice`, then `savings` is `defaultPrice - startingPrice` (whole PKR); otherwise, and always when the price is not public, `savings` is `null`.
- AC-5 Given a trip with a `card_note` value (for example "Custom groups of 10 or more"), when it is listed, then `cardNote` returns that text; it is `null` when empty.
- AC-6 Given a published destination, when `GET /api/v1/public/destinations` returns it, then the item has `bestSeason` (the existing `best_season`, or `null`) and `tripCount`, the number of linked trips that are published and not archived.
- AC-7 Given the trip detail endpoint, when `GET /api/v1/public/trips/{slug}` returns a trip, then it also carries `bestSeason` and `cardNote` (same rules as AC-2 and AC-5), so the list card and the detail page agree.
- AC-8 Given Swagger export runs, when `npm run openapi:export` is executed, then none of these fields are typed `object`, and all of them are `nullable: true`:
  - **strings:** `PublicDestinationListItemDto.coverImageUrl`, `PublicDestinationHotelDto.coverImageUrl`, `PublicHotelListItemDto.coverImageUrl`, `PublicVehicleListItemDto.coverImageUrl`, `PublicAttractionDto.imageUrl`, `PublicDestinationDetailDto.bestSeason` and `PublicDestinationDetailDto.travelTips`
  - **numbers:** `PublicHotelListItemDto.starRating`, `PublicDestinationHotelDto.starRating`, `PublicDestinationDetailDto.latitude` and `PublicDestinationDetailDto.longitude`

  A test fails if any public response DTO property is typed `object` without a `$ref` or properties.

- AC-9 Given the new fields, when `openapi.json` is exported, then they are documented with examples: `primaryDestination` as a `$ref` to a small DTO, `nextDeparture` as a `$ref` (nullable), `bestSeason`, `cardNote` (string, nullable), `savings` (number, nullable) and `tripCount` (number).

## Affected modules

- `prisma/schema.prisma`: `Trip.bestSeason String? @map("best_season")` and `Trip.cardNote String? @map("card_note")`.
- `prisma/migrations/<timestamp>_m1_07_public_card_fields/*` (new; two nullable columns, no data change).
- `src/public/trips/public-trips.logic.ts` and `.spec.ts`: pure rules for `primaryDestination`, `nextDeparture` and `savings`.
- `src/public/trips/public-trips.service.ts`: select the linked destinations and the earliest future scheduled departure per listed trip, without one query per trip.
- `src/public/trips/dto/*`: new `PublicTripCardDestinationDto` and `PublicTripNextDepartureDto`; new list and detail fields.
- `src/public/destinations/public-destinations.service.ts` and `dto/*`: `bestSeason` and `tripCount` on the list item; the `type` fixes.
- `src/public/hotels/dto/*`, `src/public/vehicles/dto/*`: the `type` fixes. The likely cause is `string | null` or `number | null` properties without an explicit `type`, which Swagger then reflects as `Object`. The fix is `type: String` or `type: Number`.
- `test/public-content.e2e-spec.ts` (or the existing public e2e files) and `test/factories/public-content.factory.ts`: the new fields and the OpenAPI type check.
- `openapi.json` (regenerated).
- Docs:
  - `docs/reference/database.md`: `trip` row gets `best_season` and `card_note`
  - `docs/requirements-full.md`: the public content section lists the card fields
  - `docs/milestones/M1-*.md`: suggested slice line
  - `docs/milestones/M3-*.md`: the admin trip form includes best season and card note
  - `docs/PROGRESS.md`

## API contract

`GET /api/v1/public/trips` list item, new fields (existing fields unchanged):

```json
{
  "primaryDestination": {
    "name": "Kaghan Valley",
    "slug": "kaghan-valley",
    "region": "khyber_pakhtunkhwa"
  },
  "bestSeason": "May–Sep",
  "nextDeparture": { "startDate": "2026-12-03", "price": 16500 },
  "savings": 500,
  "cardNote": null
}
```

`GET /api/v1/public/trips/{slug}`: adds `bestSeason` and `cardNote`.

`primaryDestination` keeps machine-friendly fields (`name`, `slug`, `region`). The web builds card eyebrow text (for example `Kaghan Valley, KPK`) from these fields; the API does not return a separate ready-made `label`.

`GET /api/v1/public/destinations` list item, new fields:

```json
{ "bestSeason": "April to October", "tripCount": 3 }
```

Error responses are unchanged (`400` for invalid queries, `404` for unknown slugs, `429` when throttled, in the standard error shape).

## Data and transaction behavior

- Read only. The migration adds two nullable text columns; existing rows get `null`.
- "Future" means on or after today's Pakistan calendar day (`Asia/Karachi`), the same rule as the public trip detail (API M1-02) and rates (API M1-03), through the shared helper in `src/common/listing/public-listing.logic.ts`.
- `savings` is a display value, never saved. It follows the price visibility rule: no price, no saving.
- `tripCount` counts only published, non-archived trips, so it never reveals hidden content.
- The list stays one query for the page plus batched relation loads (Prisma `include` or one grouped query), not one query per row.

## Authorization behavior

Public endpoints, no login, unchanged. Unpublished or archived trips and destinations never appear, never count in `tripCount`, and never become a `primaryDestination`.

## Error behavior

No new error cases. A trip with no linked published destination returns `primaryDestination: null`, not an error.

## Observability behavior

Unchanged: one request log line per request. No personal data is involved.

## Decisions (owner approved November 8th, 2026)

- Primary destination rule for M1-07: use the first linked published destination by destination `sort_order`, then name. Per-trip ordering (`trip_destination.sort_order`) is deferred to M3 if needed.
- Card eyebrow text is built by the web from API fields (`name` plus a region label). The API will not add a separate `label` field in this slice.

## Test evidence

| AC               | Level       | File                                          | Test name / check                                                                                                  |
| ---------------- | ----------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| AC-1             | Unit (pure) | `src/public/trips/public-trips.logic.spec.ts` | `selectPrimaryDestination` tests: first by sort order then name, hidden destinations skipped, else null            |
| AC-1             | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `AC-1 returns the primary destination and skips hidden destinations`; `AC-1 returns a null primary destination...` |
| AC-2, AC-5, AC-7 | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `AC-2, AC-5 and AC-7 return bestSeason and cardNote on the list and detail`                                        |
| AC-3             | Unit (pure) | `src/public/trips/public-trips.logic.spec.ts` | `selectNextDeparture` tests: earliest future scheduled, hidden statuses skipped, price hidden when not public      |
| AC-3             | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `AC-3 returns the earliest future scheduled departure`; `AC-3 hides the next departure price...`                   |
| AC-4             | Unit (pure) | `src/public/trips/public-trips.logic.spec.ts` | `calculateSavings` tests: difference only when public and lower, else null                                         |
| AC-4             | HTTP (e2e)  | `test/public-trips.e2e-spec.ts`               | `AC-4 returns savings...`; `AC-4 returns null savings...`                                                          |
| AC-6             | HTTP (e2e)  | `test/public-destinations.e2e-spec.ts`        | `AC-6 returns bestSeason and counts only published, non-archived trips`                                            |
| AC-8             | HTTP (e2e)  | `test/swagger-openapi.e2e-spec.ts`            | `AC-8 types the eleven public nullable fields as string or number`; `AC-8 keeps every public response property...` |
| AC-9             | HTTP (e2e)  | `test/swagger-openapi.e2e-spec.ts`            | `AC-9 documents the new card fields with nullable refs, types and examples`                                        |

Red (before implementation):

- `npm run test:unit -- src/public/trips/public-trips.logic.spec.ts` → 12 failed, 11 passed (`selectPrimaryDestination`, `selectNextDeparture` and `calculateSavings` did not exist).
- `npm run test:e2e -- test/public-trips.e2e-spec.ts` → 21 failed, 6 passed (Prisma rejected `bestSeason` and `cardNote`; the new card fields were absent).

Green (after implementation):

- `npm test` → 151 unit tests and 125 HTTP tests passing.
- `npm run lint`, `npm run typecheck` and `npm run openapi:export` clean; `openapi.json` regenerated.
