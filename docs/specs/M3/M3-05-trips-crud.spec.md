# M3-05 Trips CRUD and images

Status: implemented
Repo: api
Related spec: API `M1-02`, `M1-07` and `M1-08` (public trip cards read what this slice writes; AC-6 adds one field), `M3-02` (slug and image-list rules reused), `M3-06` (days, inclusions, departures, next); web M3 trips admin page (not written yet)
Drafted: November 25th, 2026
Approved: November 26th, 2026 (owner, in chat: "specs approved, run prompt b")
Implemented: November 26th, 2026
Notes: `docs/specs/M3/m3-05-trips-crud.notes.md`

## Goal

Operations and the super admin manage trips through `/admin/trips`: list, create, open, update, publish and archive, link destinations and replace the ordered images. This covers every public trip card field, and a trip now holds a list of departure cities (Lahore and Islamabad) instead of one.

## Non-goals

- No itinerary days, inclusions or departures (M3-06).
- No image upload: plain `https://` URLs until `M3-07-uploads-presign`.
- No other public trip change than AC-6. No public filter by departure city.
- The quote form's `startCity` stays free text on the lead; the API does not check it against the trip's list.
- No restoring archived trips, no old-slug redirects (as M3-02). No audit log table (M7).

## Acceptance criteria

- AC-1 List. Given trips (some unpublished, some archived), when staff call `GET /admin/trips`, then `200` in the pagination shape, in the public order (`sortOrder`, `title`, `id`), archived hidden (`archived=true` lists only archived). Filters `q` (any part of title or slug, any case), `category`, `type`, `destinationId`, `published`, `featured` combine with AND.
- AC-2 Create. Given operations or the super admin, when they `POST /admin/trips` with the required fields, then `201` with the detail. Defaults: not published, not featured, price hidden, no highlights, `sortOrder` 0. Text is trimmed.
- AC-3 Slug. The M3-02 rule with trips as the scope: made from the title when not sent (`Skardu & Deosai` → `skardu-deosai`, then `-2`), kept on rename, archived trips still hold theirs. A taken explicit slug is `409`.
- AC-4 Categories. 1 to 6 different values from the trip category list; `custom` is refused (leads only). The public `category` filter follows at once.
- AC-5 Destinations. `destinationIds` holds 1 to 10 different active destinations (unpublished allowed, Q2). An unknown or archived id is `400` on that field and nothing is saved. `PATCH` with the list replaces the whole set.
- AC-6 Departure cities. `departureCities` holds 1 to 5 cities in staff order, the first being the main one; a repeat (any case) is `400`. The public list and detail return `departureCities`, and `startCity` stays as the first city until the web moves over.
- AC-7 Detail. `GET /admin/trips/:id` answers `200` with every field, the linked destinations (by name, each with `isPublished`) and the active images in order.
- AC-8 Update. `PATCH` changes any subset; the title change keeps the slug; `scheduleLabel`, `bestSeason` and `cardNote` clear with `null`, `highlights` with `[]`. The other fields can change but never be cleared.
- AC-9 Public effect. `isPublished`, `isFeatured` and `isPricePublic` change `GET /public/trips` and the public detail at once (shown or `404`; featured filter; `defaultPrice` and `startingPrice` shown or `null`).
- AC-10 Archive. `DELETE` sets `archivedAt` and keeps the row, images, destination links and departures. Then every route on that id answers `404`, and the public slug is `404`.
- AC-11 Images. `PUT /admin/trips/:id/images` replaces the ordered list with the M3-02 rule (ids kept, missing rows archived, 0 to 20 rows, `https://` only, no duplicate URL, nothing changes on a bad row). The public `coverImageUrl` follows.
- AC-12 Roles. Both `GET` routes allow `super_admin`, `admin`, `sales`, `operations`, `accounts`. Every write allows only `super_admin` and `operations`. Every other pair is `403`; signed out is `401`.
- AC-13 Logs. Every write logs one line with ids, the slug, field names and counts, never prices or text.

## Affected modules

- `src/trips/` (new module): admin controller(s), service(s), mapper, `trips.logic.ts`, DTOs. `src/app.module.ts` imports it.
- `src/public/trips/`: list and detail add `departureCities` (AC-6).
- `prisma/schema.prisma`, one migration (see Data), and the starter seed (`src/prisma/starter-content/`): the Naran trip departs from Lahore and Islamabad.
- Reused unchanged: `src/common/slug/`, `src/common/images/`, `src/auth/permissions.ts`.
- Docs: `docs/reference/database.md`; the open item in `docs/reference/open-items.md` is closed.
- Tests: `test/trips-admin.e2e-spec.ts`, `test/public-trips.e2e-spec.ts`, the route audit list. `openapi.json` regenerated.

## API contract

Paths under `/api/v1`, tag `Admin Trips`, standard error shape. Every route also answers `401`, `403`, and `400` for a bad body, query or non-UUID id.

| Route                         | Body or query                                                                                                  | Answers                           |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `GET /admin/trips`            | `page`, `pageSize` (20, max 50), `q`, `category`, `type`, `destinationId`, `published`, `featured`, `archived` | 200 list                          |
| `GET /admin/trips/:id`        | none                                                                                                           | 200 detail, 404                   |
| `POST /admin/trips`           | trip fields                                                                                                    | 201 detail, 409                   |
| `PATCH /admin/trips/:id`      | any trip fields, at least one                                                                                  | 200 detail, 404, 409              |
| `DELETE /admin/trips/:id`     | none                                                                                                           | 200 detail with `archivedAt`, 404 |
| `PUT /admin/trips/:id/images` | `{ images: [{ id?, url, caption? }] }`                                                                         | 200 `{ data }`, 404               |

| Field                                        | Rules                                                           |
| -------------------------------------------- | --------------------------------------------------------------- |
| `title`                                      | required, 1 to 120 characters                                   |
| `slug`                                       | optional, as AC-3 (1 to 80, lowercase words and single hyphens) |
| `categories`, `destinationIds`               | required, as AC-4 and AC-5                                      |
| `type`                                       | required: `scheduled`, `flexible`, `both`                       |
| `durationDays`                               | required, whole number 1 to 30                                  |
| `departureCities`                            | required, as AC-6; each 1 to 60 characters ("Islamabad")        |
| `description`                                | required, 1 to 10,000 characters                                |
| `basePrice`                                  | required, whole PKR 1 to 10,000,000 (the default sell price)    |
| `scheduleLabel`, `bestSeason`, `cardNote`    | optional or `null`; 1 to 80, 1 to 40, 1 to 120 characters       |
| `highlights`                                 | optional, 0 to 10 lines of 1 to 80 characters, order kept       |
| `isPublished`, `isFeatured`, `isPricePublic` | optional booleans, default `false`                              |
| `sortOrder`                                  | optional whole number 0 to 9999, default 0 (lower shows first)  |

A list row answers `{ id, title, slug, categories, type, durationDays, basePrice, isPricePublic, isPublished, isFeatured, sortOrder, coverImageUrl, destinations: [{ id, name }], archivedAt, updatedAt }`.

## Data and transaction behavior

- Migration `m3_05_trip_departure_cities`: adds `trip.departure_cities` (list of text), fills it with each trip's `start_city`, then drops `start_city`. No trip loses its city. Lead `start_city` is not touched.
- Tables touched: `trip`, `trip_destination`, `trip_image`.
- Archiving sets `deleted_at`; nothing is hard deleted except destination links left out of a new `destinationIds` (link rows only, they have no archive column).
- Create and update save the trip and its destination links in one transaction, so a failed save leaves no half trip.
- The list count and rows are read in one transaction, as in hotels and vehicles.
- Archiving a trip leaves its departures as they are. Old leads keep their link to it.

## Authorization behavior

| Routes                                 | Permission                             | Allowed                                                   | 403                                      |
| -------------------------------------- | -------------------------------------- | --------------------------------------------------------- | ---------------------------------------- |
| both `GET` routes                      | `content:read`                         | `super_admin`, `admin`, `sales`, `operations`, `accounts` | `customer`                               |
| every `POST`, `PATCH`, `PUT`, `DELETE` | `content:create`, `:update`, `:delete` | `super_admin`, `operations`                               | `admin`, `sales`, `accounts`, `customer` |

## Error behavior

| Status | Message                                                  | When                   |
| ------ | -------------------------------------------------------- | ---------------------- |
| 400    | field `destinationIds`: `Choose active destinations`     | AC-5                   |
| 400    | field `categories`: `A listed trip cannot be custom`     | AC-4                   |
| 400    | field `departureCities`: `List each departure city once` | AC-6                   |
| 400    | `Send at least one field to change`                      | empty `PATCH`          |
| 404    | `Trip not found`                                         | unknown or archived id |
| 409    | `This slug is already used by another trip`              | AC-3                   |

## Observability behavior

- One `log` line per write, for example `Trip updated tripId=<uuid> slug=hunza-autumn-escape fields=title,isPublished by=<uuid>`.
- Never logged: prices, titles, descriptions, highlights or notes.

## Assumptions

- `bestSeason` is free text on the trip ("September to November", as seeded), not worked out from the destinations.
- A trip may be published with no images or days; staff decide when it is ready.

## Decisions

- Q1 B: a trip holds several departure cities, built in this slice (owner, November 26th, 2026).
- Q2 A: a trip links 1 to 10 destinations, unpublished ones allowed.

## Test evidence

Plan:

| AC                     | Level | File                            | Test                                                                 |
| ---------------------- | ----- | ------------------------------- | -------------------------------------------------------------------- |
| AC-2, AC-4, AC-6, AC-8 | unit  | `src/trips/trips.logic.spec.ts` | trims, defaults; refuses custom and repeat cities; null and [] clear |
| AC-1                   | e2e   | `test/trips-admin.e2e-spec.ts`  | lists in public order, hides archived, filters with AND              |
| AC-2, AC-3, AC-5       | e2e   | `test/trips-admin.e2e-spec.ts`  | creates; makes and reserves slugs; refuses bad destinations          |
| AC-6                   | e2e   | `test/public-trips.e2e-spec.ts` | public list and detail return the cities; startCity is the first     |
| AC-7, AC-8             | e2e   | `test/trips-admin.e2e-spec.ts`  | detail; updates a subset, keeps slug, replaces destinations          |
| AC-9, AC-10            | e2e   | `test/trips-admin.e2e-spec.ts`  | public list and detail follow flags; archive answers 404             |
| AC-11                  | e2e   | `test/trips-admin.e2e-spec.ts`  | replaces images; public cover follows                                |
| AC-12                  | e2e   | same file, route audit          | each of six roles allowed or refused on all six routes; 401          |
| AC-13                  | e2e   | `test/trips-admin.e2e-spec.ts`  | log lines carry no prices or text                                    |

Results (November 26th, 2026):

- Red: the unit file failed on the missing module; HTTP 36 of 36 failed (`404`, routes missing; the factory and public tests on the missing `departure_cities` column; the route audit missed the 6 routes).
- Green: the same tests pass. Full run: unit 733 of 733, HTTP 344 of 344. Lint, format check and typecheck clean. `openapi.json` adds 6 operations and 12 schemas; the two public trip schemas gain `departureCities` (and `startCity` is marked deprecated); nothing else changes.
- Migration `20261125204654_m3_05_trip_departure_cities` applied to the development and test databases.

## Implementation notes

- Prisma's generated SQL dropped `start_city` first; the migration was edited to add the list, copy each city, then drop the column. It was made with `migrate diff` and applied with `migrate deploy`, because `migrate dev` timed out on this machine's IPv6 path (`docs/reference/prisma-cli-connectivity.md`).
- One controller, two services (trips, images) and a mapper, as in vehicles. Create and update save the trip and its destination links in one Prisma write, which runs as one transaction.
- Links to destinations archived later stay in the table but are left out of the list and detail.
- The seed's Naran trip departs from Lahore and Islamabad; the other trips keep Islamabad.
