# M3-02 Destinations CRUD, attractions and images

Status: implemented
Implemented: November 16th, 2026
Repo: api
Related spec: API `M1-01-public-destinations` and `M1-08-public-listing-and-quote-parity` (the public side reads what this slice writes); API `M3-03`, `M3-04`, `M3-05` (reuse the shared slug and image-list rules from this slice); API `M3-07-uploads-presign` (later, gives the image URLs); web M3 destinations admin page (not written yet)
Drafted: November 16th, 2026
Tests: first (unit + HTTP e2e), see Test evidence

## Goal

Let operations and the super admin manage the website's destinations without a developer. Through `/admin/destinations` they can list, create, open, update, publish or unpublish, and archive a destination. They can also replace its ordered attractions and its ordered, captioned images in one call each. Sales and accounts can read everything but change nothing.

Every destination gets a lowercase, unique slug (the part of the web address, such as `/destinations/hunza-valley`). The API makes it from the name. Renaming a destination keeps its slug, so old links keep working. The slug changes only when staff send a new one.

This slice also adds two shared helpers that M3-03 to M3-05 reuse: the slug rules (`src/common/slug/`) and the "replace an ordered list" rule for images (`src/common/images/`).

## Non-goals

- No image upload. Staff send plain `https://` image URLs until `M3-07-uploads-presign` ships.
- No redirect from an old slug to the new one after staff change it (no slug history table). See Open question 1 (resolved).
- No restoring (un-archiving) of an archived destination (same as vendors, a later task).
- No changes to the public destination endpoints. They already read every field this slice writes (M1-01, M1-08).
- No hotel or trip linking from the destination side. Hotels pick their destination in M3-03, trips in M3-05.
- No audit log table entries (M7). This slice writes one log line per change instead.
- No seed changes.
- No database migration (see Migration notes).

## Acceptance criteria

- AC-1 Given destinations in the database (some unpublished, some archived), when a staff member with `content:read` calls `GET /admin/destinations`, then the response is `200` in the pagination shape (`data`, `meta: { page, pageSize, total }`). Rows are sorted by `sortOrder`, then `name`, then `id` (the same order as the public list). Archived rows are hidden; unpublished rows are shown. `pageSize` defaults to 20 and is capped at 50. With `archived=true`, only archived rows are returned, each with its `archivedAt` time.
- AC-2 Given destinations in different regions and states, when the list is called with `region=punjab`, `published=false`, `featured=true` or `q=hunza`, then only matching rows are returned and `meta.total` counts only them. `q` matches any part of the name, slug or summary, in any case. Filters combine with AND. An unknown `region`, a `published`/`featured`/`archived` value other than `true`/`false`, or a `q` longer than 100 characters is `400`.
- AC-3 Given an operations or super admin user, when they `POST /admin/destinations` with `name`, `region`, `summary` and `description` and no `slug`, then the response is `201` with the destination detail. The slug is made from the name (`Naran & Kaghan` gives `naran-kaghan`, `Dēosai Plains` gives `deosai-plains`). If that slug is already taken by any destination, archived ones included, the API adds the lowest free number (`skardu-2`, then `skardu-3`). Defaults: `seasonMonths` twelve `possible`, `travelTips` empty, `isFeatured` and `isPublished` `false`, `sortOrder` `0`, no coordinates. Text is trimmed. `id`, `createdAt`, `bestSeason` or `deletedAt` in the body are ignored.
- AC-4 Given a `POST` or `PATCH` with an explicit `slug`, then the slug is saved exactly as sent if it is 1 to 80 characters of lowercase letters, digits and single hyphens, with no hyphen at the start or end. Any other value is `400` with a field error. A slug already used by another destination (archived ones included) is `409 This slug is already used by another destination`, and nothing is saved.
- AC-5 Given invalid input, when `POST` or `PATCH` is called, then the response is `400` with field errors. Invalid means: `name`, `region`, `summary` or `description` missing on create, or empty after trimming; an unknown `region`; text longer than its limit (API contract); `seasonMonths` that is not exactly twelve values of `best`, `possible` or `closed`; more than 20 `travelTips`, or a tip that is empty after trimming or longer than 200 characters; `latitude` outside -90 to 90 or `longitude` outside -180 to 180, or only one of the two; `sortOrder` that is not a whole number from 0 to 9999; a name that gives an empty slug (for example `!!!`) when no `slug` is sent.
- AC-6 Given a destination with images, attractions and `seasonMonths` with `best` from May to September, when staff with `content:read` call `GET /admin/destinations/:id`, then the response is `200` with every field in the API contract. `bestSeason` is derived from `seasonMonths` with the M1-08 rule (`May–Sep`). Only active images and attractions are returned, each list in its saved order.
- AC-7 Given an active destination, when an operations or super admin user calls `PATCH /admin/destinations/:id` with any subset of the create fields, then the response is `200` with the updated detail, and fields not sent stay unchanged. Changing `name` does not change `slug`. `latitude` and `longitude` sent together as `null` clear the coordinates. `travelTips: []` clears the tips. `name`, `region`, `summary`, `description`, `slug` and `seasonMonths` can change but never be cleared. An empty body is `400` (`Send at least one field to change`). Every write of `seasonMonths` also saves the derived text in the `best_season` column, so the database and the API always agree.
- AC-8 Given an unpublished destination, when staff send `PATCH` with `isPublished: true`, then `GET /api/v1/public/destinations/:slug` returns it and the public list includes it. When staff send `isPublished: false`, or archive it, the public slug answers `404` and the public list no longer includes it. The same toggle works for `isFeatured` and the public `featured=true` filter.
- AC-9 Given an active destination, when an operations or super admin user calls `DELETE /admin/destinations/:id`, then the response is `200` with the detail and `archivedAt` set. The row stays in the database with `deleted_at` set, and its slug stays reserved (AC-3 and AC-4 still treat it as taken). Linked hotels, trips and leads are not changed. After that, and for any unknown id, `GET`, `PATCH`, `DELETE` and both `PUT` routes on that id answer `404 Destination not found`. A `:id` that is not a UUID is `400`.
- AC-10 Given a destination with attractions A and B, when an operations or super admin user calls `PUT /admin/destinations/:id/attractions` with `[B (changed), C (no id)]`, then the response is `200` with `[B, C]` in that order. B keeps its id and gets the new values and `sortOrder` 0, C is added with `sortOrder` 1, and A is archived, not deleted. An empty list archives every active attraction. An `id` that is not an active attraction of this destination, more than 30 rows, or a row with an empty `name`/`description`, too-long text or an `imageUrl` that is not an `https://` URL is `400` on that row, and nothing changes.
- AC-11 Given a destination with images A and B, when an operations or super admin user calls `PUT /admin/destinations/:id/images` with `[B, C]`, then the same replace rule as AC-10 applies: order from the list position, ids kept, missing rows archived, nothing changed on any error. Each row has `url` (required, an `https://` URL up to 2048 characters) and `caption` (optional, up to 200 characters; empty becomes `null`). More than 20 rows, or the same `url` twice in one list, is `400`. The public detail and the card's `coverImageUrl` follow the new order at once.
- AC-12 Given each of the five roles, when they call the seven routes, then both `GET` routes are allowed for `super_admin`, `sales`, `operations` and `accounts`, and `POST`, `PATCH`, `DELETE` and both `PUT` routes only for `super_admin` and `operations`. Every other role and route pair is `403`, and a signed-out caller gets `401` on all seven.
- AC-13 Given any write, then the API writes one log line with ids, the slug, enum values, field names and row counts only.

## Affected modules

- `src/destinations/` (new feature module, admin side only; the public module stays in `src/public/destinations/`):
  - `destinations.module.ts` (imports `AuthModule` for the guard, like `VendorsModule`)
  - `admin-destinations.controller.ts`: list, read, create, update, archive (thin)
  - `admin-destination-content.controller.ts`: the two `PUT` routes. A second controller keeps each one under 150 lines, as in M3-01b.
  - `destinations.service.ts`: list, detail, create, update, archive
  - `destination-content.service.ts`: replace attractions, replace images
  - `destination.mapper.ts`: Prisma rows to response DTOs
  - `destination-filters.ts`: the list `where` (region, published, featured, archived, `q`)
  - `destinations.logic.ts` + `.spec.ts` (pure): trim text; check `seasonMonths`, `travelTips` and the coordinate pair; build create and update data from a partial body, including clearing; build the changed-field list for the log line
  - `dto/`: `ListAdminDestinationsQueryDto`, `AdminDestinationListItemDto`, `AdminDestinationListResponseDto`, `AdminDestinationDetailDto`, `AdminDestinationImageDto`, `AdminAttractionDto`, `CreateDestinationDto`, `UpdateDestinationDto`, `ReplaceDestinationAttractionsDto`, `AttractionInputDto`, `ReplaceDestinationImagesDto`, `ImageInputDto`, `AttractionListResponseDto`, `DestinationImageListResponseDto`
- Shared helpers (outside the module on purpose, because `docs/PROGRESS.md` plans them here for reuse in M3-03 to M3-05):
  - `src/common/slug/slug.logic.ts` + `.spec.ts` (pure): `slugify(name)` (lowercase, accents removed, anything that is not a letter or digit becomes one hyphen, trimmed to 80 characters without a trailing hyphen); `isValidSlug(value)`; `pickFreeSlug(base, takenSlugs)` (the base, else the lowest free `base-2`, `base-3`...).
  - `src/common/images/ordered-list.logic.ts` + `.spec.ts` (pure): `planOrderedListReplace(savedIds, rows)` splits a sent list into update, add and archive, with `sortOrder` = position, and reports unknown ids per row. Used here for images and attractions; trips, hotels and vehicles reuse it. The M3-01b bank-account version is left as it is (Non-goal: no change to `src/vendors/`).
  - `src/common/images/image-list.logic.ts` + `.spec.ts` (pure): clean one image row (trim, empty caption to `null`, `https://` only) and find duplicate URLs.
- `src/public/destinations/public-destinations.logic.ts`: unchanged; `deriveBestSeason` and `normalizeSeasonMonths` are imported from it.
- `src/app.module.ts`: import `DestinationsModule`.
- `src/auth/permissions.ts`: unchanged. It already has `content:read`, `content:create`, `content:update` and `content:delete`.
- `prisma/schema.prisma`: unchanged (see Migration notes).
- `test/destinations-admin.e2e-spec.ts` (new) and `test/destination-content.e2e-spec.ts` (new). `test/factories/public-content.factory.ts` already creates destinations, images and attractions; reuse it. The route audit in `test/route-permissions.e2e-spec.ts` gains the seven routes in its expected list.
- `openapi.json`: regenerated (four new paths, seven operations).
- No new dependency. Accent removal uses the built-in `String.prototype.normalize('NFKD')`.

## API contract

All paths are under `/api/v1`. Tag `Admin Destinations`. Errors use the standard shape `{ statusCode, message, errors }`. Timestamps are UTC ISO strings. Single-item responses are the object itself, as in `/admin/vendors`.

`region` values: `gilgit_baltistan`, `khyber_pakhtunkhwa`, `azad_kashmir`, `punjab` (the existing enum). `seasonMonths`: exactly twelve values from January, each `best`, `possible` or `closed`.

### `GET /admin/destinations` (operationId `listAdminDestinations`, `content:read`)

| Param       | Type            | Notes                                            |
| ----------- | --------------- | ------------------------------------------------ |
| `page`      | int >= 1        | default 1                                        |
| `pageSize`  | int 1 to 50     | default 20                                       |
| `q`         | string, max 100 | any part of name, slug or summary, any case      |
| `region`    | one region      |                                                  |
| `published` | `true\|false`   | omitted: both                                    |
| `featured`  | `true\|false`   | omitted: both                                    |
| `archived`  | `true\|false`   | default `false`; `true` lists only archived rows |

`200`:

```json
{
  "data": [
    {
      "id": "uuid",
      "name": "Hunza Valley",
      "slug": "hunza-valley",
      "region": "gilgit_baltistan",
      "summary": "Apricot orchards, Rakaposhi views and Attabad Lake.",
      "isPublished": true,
      "isFeatured": true,
      "sortOrder": 1,
      "bestSeason": "Apr–Oct",
      "coverImageUrl": "https://images.example.com/hunza-1.jpg",
      "archivedAt": null,
      "updatedAt": "2026-11-16T09:30:00.000Z"
    }
  ],
  "meta": { "page": 1, "pageSize": 20, "total": 1 }
}
```

`coverImageUrl` is the active image with the lowest `sortOrder` (the M1 rule), `null` when there is none. Errors: `400`, `401`, `403`.

### `GET /admin/destinations/:id` (operationId `getAdminDestination`, `content:read`)

`200` (`AdminDestinationDetailDto`):

```json
{
  "id": "uuid",
  "name": "Hunza Valley",
  "slug": "hunza-valley",
  "region": "gilgit_baltistan",
  "summary": "Apricot orchards, Rakaposhi views and Attabad Lake.",
  "description": "Long text for the destination page.",
  "seasonMonths": [
    "closed",
    "closed",
    "possible",
    "best",
    "best",
    "best",
    "best",
    "best",
    "best",
    "best",
    "possible",
    "closed"
  ],
  "bestSeason": "Apr–Oct",
  "travelTips": ["Carry cash; ATMs are few after Gilgit.", "Nights are cold even in June."],
  "latitude": 36.3167,
  "longitude": 74.65,
  "isFeatured": true,
  "isPublished": true,
  "sortOrder": 1,
  "images": [
    {
      "id": "uuid",
      "url": "https://images.example.com/hunza-1.jpg",
      "caption": "Rakaposhi at sunrise",
      "sortOrder": 0
    }
  ],
  "attractions": [
    {
      "id": "uuid",
      "name": "Altit Fort",
      "description": "A 1,100-year-old fort above Karimabad.",
      "imageUrl": null,
      "sortOrder": 0
    }
  ],
  "archivedAt": null,
  "createdAt": "2026-11-16T09:30:00.000Z",
  "updatedAt": "2026-11-16T09:30:00.000Z"
}
```

`latitude`, `longitude`, `bestSeason`, `caption`, `imageUrl` and `archivedAt` are `null` when not set. Errors: `400`, `401`, `403`, `404`.

### `POST /admin/destinations` (operationId `createDestination`, `content:create`)

| Field                    | Rules                                                                  |
| ------------------------ | ---------------------------------------------------------------------- |
| `name`                   | required, trimmed, 1 to 100 characters                                 |
| `slug`                   | optional; see AC-4. Omitted: made from `name` (AC-3)                   |
| `region`                 | required, one region                                                   |
| `summary`                | required, trimmed, 1 to 300 characters (card text)                     |
| `description`            | required, trimmed, 1 to 10000 characters                               |
| `seasonMonths`           | optional, exactly 12 values; default twelve `possible`                 |
| `travelTips`             | optional, 0 to 20 lines, each trimmed, 1 to 200 characters, order kept |
| `latitude` + `longitude` | optional, both or neither; -90 to 90 and -180 to 180                   |
| `isFeatured`             | optional boolean, default `false`                                      |
| `isPublished`            | optional boolean, default `false`                                      |
| `sortOrder`              | optional whole number 0 to 9999, default `0` (lower shows first)       |

`201`: `AdminDestinationDetailDto` (with empty `images` and `attractions`). Errors: `400`, `401`, `403`, `409`.

### `PATCH /admin/destinations/:id` (operationId `updateDestination`, `content:update`)

Body: any subset of the create fields, at least one. `latitude`/`longitude` may be `null` together to clear them; `travelTips` may be `[]`. Publishing and unpublishing is `isPublished: true|false` here; there is no separate publish route. `200`: `AdminDestinationDetailDto`. Errors: `400`, `401`, `403`, `404`, `409`.

### `DELETE /admin/destinations/:id` (operationId `archiveDestination`, `content:delete`)

Archives (soft delete). No body. `200`: `AdminDestinationDetailDto` with `archivedAt` set. Errors: `400`, `401`, `403`, `404`.

### `PUT /admin/destinations/:id/attractions` (operationId `replaceDestinationAttractions`, `content:update`)

```json
{
  "attractions": [
    {
      "id": "uuid-of-B",
      "name": "Baltit Fort",
      "description": "The old palace of the Mir of Hunza.",
      "imageUrl": null
    },
    {
      "name": "Attabad Lake",
      "description": "Turquoise lake formed in 2010.",
      "imageUrl": "https://images.example.com/attabad.jpg"
    }
  ]
}
```

| Field         | Rules                                                     |
| ------------- | --------------------------------------------------------- |
| `attractions` | required array, 0 to 30 rows, order = display order       |
| `id`          | optional UUID of an active attraction of this destination |
| `name`        | required, trimmed, 1 to 120 characters                    |
| `description` | required, trimmed, 1 to 1000 characters                   |
| `imageUrl`    | optional `https://` URL up to 2048 characters, or `null`  |

`200`: `{ "data": [AdminAttractionDto, ...] }` in the new order. Errors: `400`, `401`, `403`, `404`.

### `PUT /admin/destinations/:id/images` (operationId `replaceDestinationImages`, `content:update`)

```json
{
  "images": [
    {
      "id": "uuid-of-B",
      "url": "https://images.example.com/hunza-2.jpg",
      "caption": "Karimabad bazaar"
    },
    { "url": "https://images.example.com/hunza-3.jpg", "caption": null }
  ]
}
```

| Field     | Rules                                                                       |
| --------- | --------------------------------------------------------------------------- |
| `images`  | required array, 0 to 20 rows, order = display order; the first is the cover |
| `id`      | optional UUID of an active image of this destination                        |
| `url`     | required `https://` URL up to 2048 characters, unique in the list           |
| `caption` | optional, trimmed, up to 200 characters; empty becomes `null`               |

`200`: `{ "data": [AdminDestinationImageDto, ...] }` in the new order. Errors: `400`, `401`, `403`, `404`.

## Data and transaction behavior

- Tables touched: `destination`, `destination_image`, `attraction`. No new columns, tables or indexes.
- Slug uniqueness is enforced by the existing unique index on `destination.slug`. A unique index means the database itself refuses a second row with the same value, so two saves at the same moment can never share a slug. It covers archived rows too, which is why an archived slug stays reserved: an old link to an archived place answers `404` instead of opening a different place.
- Create with a generated slug: read the slugs that start with the base (`skardu`, `skardu-2`, ...), pick the free one with `pickFreeSlug`, insert. If the insert still hits the unique index (someone saved the same name at that moment), pick again and retry, up to 3 times, then answer `409`. Create or update with an explicit slug: no retry; a clash is `409`.
- `best_season` is written as `deriveBestSeason(seasonMonths)` on create and whenever `seasonMonths` changes. The public API already derives it from the months, so this only keeps the stored column honest.
- List: one `count` and one `findMany` with the same `where`, in one read transaction so `total` and `data` agree (same as vendors). Images for the cover are loaded with `where: { deletedAt: null }`, lowest `sortOrder` first.
- Update and archive put `deletedAt: null` in the `where`, so a destination archived at the same moment is not changed. Archive sets `deleted_at` only; `is_published` keeps its value, and the public endpoints already hide archived rows. Hotels under an archived destination are already hidden publicly (M1-03 rule); trips simply stop listing it.
- `PUT` attractions and `PUT` images: each runs in one transaction (all or nothing). Inside it: check the destination is active, read its active rows, plan with `planOrderedListReplace`, then update, insert and archive (`deleted_at = now()`), and touch the destination's `updated_at`. If two staff `PUT` at the same moment, the last one wins; that is acceptable for content.
- Validation happens before the transaction starts, so a bad row changes nothing.
- No hard deletes. No money, no sequence numbers.

## Authorization behavior

| Route                                           | Permission       | Allowed                                          | 403                             |
| ----------------------------------------------- | ---------------- | ------------------------------------------------ | ------------------------------- |
| `GET /admin/destinations`, `GET .../:id`        | `content:read`   | `super_admin`, `sales`, `operations`, `accounts` | `customer`                      |
| `POST /admin/destinations`                      | `content:create` | `super_admin`, `operations`                      | `sales`, `accounts`, `customer` |
| `PATCH /admin/destinations/:id`                 | `content:update` | `super_admin`, `operations`                      | `sales`, `accounts`, `customer` |
| `PUT .../:id/attractions`, `PUT .../:id/images` | `content:update` | `super_admin`, `operations`                      | `sales`, `accounts`, `customer` |
| `DELETE /admin/destinations/:id`                | `content:delete` | `super_admin`, `operations`                      | `sales`, `accounts`, `customer` |

- Signed out: `401` on all seven. A deactivated session gets `401 Your account is deactivated` (from M2-02).
- Admin reads show unpublished and (with `archived=true`) archived rows; public routes never do (unchanged).
- The acting user for log lines comes from `@CurrentUser()`, never from the body.
- The route audit test from M2-02 fails if any of the seven routes loses its permission.

## Error behavior

| Status | Message                                                                | When                                                                          |
| ------ | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 400    | standard validation message with field errors                          | bad query values, non-UUID `:id`, missing or too long fields, bad enum values |
| 400    | field `slug`: `Use lowercase letters, numbers and single hyphens`      | explicit slug in the wrong form                                               |
| 400    | field `name`: `Add a slug: this name has no letters or numbers`        | generated slug would be empty                                                 |
| 400    | field `seasonMonths`: `Send exactly twelve months, from January`       | wrong count or value                                                          |
| 400    | field error: `Send both latitude and longitude`                        | only one coordinate                                                           |
| 400    | field `images.<n>.url`: `Use an https:// image address`                | non-https or malformed URL (same text for `attractions.<n>.imageUrl`)         |
| 400    | field `images.<n>.url`: `This image is already in the list`            | duplicate URL                                                                 |
| 400    | field `<list>.<n>.id`: `This item does not belong to this destination` | unknown, archived or other destination's id                                   |
| 400    | `Send at least one field to change`                                    | empty `PATCH` body                                                            |
| 401    | `Please sign in to continue` / `Your account is deactivated`           | no valid session (M2-02)                                                      |
| 403    | `You do not have permission to do this`                                | role without the permission                                                   |
| 404    | `Destination not found`                                                | unknown or archived destination id                                            |
| 409    | `This slug is already used by another destination`                     | slug clash (explicit, or generated after 3 retries)                           |
| 429    | `Too many requests`                                                    | default throttle (60 per minute per IP per route)                             |

## Observability behavior

- The request log keeps its one line per request with the request id.
- One `log` line per write, with ids, the slug, enum values, field names and counts only:
  - `Destination created destinationId=<uuid> slug=hunza-valley region=gilgit_baltistan published=false by=<uuid>`
  - `Destination updated destinationId=<uuid> fields=<name,isPublished,...> by=<uuid>`
  - `Destination archived destinationId=<uuid> by=<uuid>`
  - `Destination attractions replaced destinationId=<uuid> updated=1 added=1 archived=1 by=<uuid>`
  - `Destination images replaced destinationId=<uuid> updated=1 added=1 archived=1 by=<uuid>`
- Destination content is public marketing text, not personal data, but the log still carries field names, not values (descriptions are long).
- No audit log table entry yet (M7).

## Migration notes

- None. Every column this slice writes already exists: `destination` (M1-01, plus `season_months` and the `travel_tips` list from M1-08), `destination_image.caption` and `attraction.sort_order` (M1-08), `deleted_at` on all three tables, and the unique index on `destination.slug`. The Prisma schema does not change.
- Known gap, left as it is: `destination.name` uses the database default collation (`C.UTF-8`), so a name starting with a lowercase letter sorts after `Z`. Destination names are written in Title Case and the list sorts by `sortOrder` first, so this does not need the M3-01 collation migration. If it ever matters, it is a one-line migration like `m3_01_vendors`.

## Assumptions

- Admin routes use the destination `id` in the path, not the slug, because the slug can change.
- Archiving a destination that still has active hotels or trips is allowed, with no warning from the API (the web can warn). See Open question 2 (resolved).
- Publishing has no extra checks beyond the fields already required on create. See Open question 3 (resolved).
- `sortOrder` is entered by staff as a number (lower first), as the public list already uses it; there is no drag-and-drop reorder endpoint for destinations.
- Images and attractions accept any `https://` URL until M3-07; M3-07 may later restrict them to our storage domain.

## Open questions

None. Resolved by the owner on November 16th, 2026:

1. **Old links after a slug change.** Accepted: the old address answers `404`; the web warns "Old links will stop working". No slug history table (a later task if needed).
2. **Archiving with linked content.** Allowed, with no `409`. Its hotels disappear from the public site and trips stop showing it; the web can warn.
3. **Publish checks.** No extra check in the API. A destination with no images shows the web's placeholder (`coverImageUrl: null`, as in M1); the admin web warns "This destination has no images" next to the publish switch.
4. **Limits.** Confirmed as written in the API contract.
5. **Slice size.** One slice, as planned in `docs/PROGRESS.md`. Images and attractions already live in their own tables (`destination_image`, `attraction`, from M1).

## Test evidence

Built over two agent sessions on November 16th, 2026. The first session wrote the tests and
code but ran out of quota before recording its red run, so only the second session's red run
is shown here.

Implementation notes:

- The pure rules are split over more files than the module list above names, to stay under
  the 250-line limit: `destination-validation.logic.ts` (field readers),
  `destination-audit.logic.ts` (changed field names for the log line), `attractions.logic.ts`
  (attraction rows) and `destination.types.ts`. All are pure and covered by
  `destinations.logic.spec.ts` and `attractions.logic.spec.ts`.
- `cleanImageList` and `isHttpsUrl` moved into `src/common/images/image-list.logic.ts` so
  M3-03 to M3-05 reuse them. This also fixed a wrong row number: a duplicate URL that came
  after an invalid row was reported one position too early.

Red run (second session, before the refactor):

- `npx vitest run src/common/images/image-list.logic.spec.ts` → `Tests 2 failed | 3 passed (5)`,
  `TypeError: cleanImageList is not a function` and `isHttpsUrl is not a function`.

Green run:

- `npm run test:unit` → `34 files, 579 passed` (24 new: slug 5, ordered list 3, image list 5,
  attractions 2, destinations 9).
- `npm run test:e2e` (whole suite, before the refactor) → `25 files, 290 passed` (14 new:
  11 in `test/destinations-admin.e2e-spec.ts`, 3 in `test/destination-content.e2e-spec.ts`).
- After the refactor, `npm run test:e2e -- test/destinations-admin.e2e-spec.ts
test/destination-content.e2e-spec.ts test/route-permissions.e2e-spec.ts
test/swagger-openapi.e2e-spec.ts test/public-destinations.e2e-spec.ts` → `5 files, 39 passed`.
- `npm run lint`, `npm run format:check` and `npm run typecheck` clean; `npm run openapi:export`
  adds four paths, seven operations and 13 schemas, and changes or removes nothing else.

Plan:

| AC    | Level | File                                           | Test name                                                                                                                                                                                                     |
| ----- | ----- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-3  | unit  | `src/common/slug/slug.logic.spec.ts`           | `slugify lowercases, removes accents and joins words with single hyphens`; `slugify trims to 80 characters without a trailing hyphen`; `slugify returns empty text for a name with no letters or digits`      |
| AC-3  | unit  | `src/common/slug/slug.logic.spec.ts`           | `pickFreeSlug returns the base, else the lowest free number`                                                                                                                                                  |
| AC-4  | unit  | `src/common/slug/slug.logic.spec.ts`           | `isValidSlug accepts lowercase words with single hyphens and refuses everything else`                                                                                                                         |
| AC-5  | unit  | `src/destinations/destinations.logic.spec.ts`  | `refuses a create without the required fields`; `refuses season months that are not twelve known values`; `refuses too many or empty travel tips`; `refuses one coordinate without the other or out of range` |
| AC-7  | unit  | `src/destinations/destinations.logic.spec.ts`  | `builds update data from a partial body and clears coordinates and tips`; `refuses clearing required fields`; `refuses an empty update body`; `adds best_season whenever season months change`                |
| AC-10 | unit  | `src/common/images/ordered-list.logic.spec.ts` | `splits a sent list into update, add and archive with sortOrder from the position`; `reports an unknown id on its row`                                                                                        |
| AC-11 | unit  | `src/common/images/image-list.logic.spec.ts`   | `trims captions and turns empty ones into null`; `refuses non-https addresses`; `finds duplicate URLs`                                                                                                        |
| AC-13 | unit  | `src/destinations/destinations.logic.spec.ts`  | `lists changed field names only, never values`                                                                                                                                                                |
| AC-1  | e2e   | `test/destinations-admin.e2e-spec.ts`          | `AC-1 lists unpublished and published destinations, hides archived, with the pagination meta`                                                                                                                 |
| AC-2  | e2e   | `test/destinations-admin.e2e-spec.ts`          | `AC-2 filters by region, published, featured and q, with AND`                                                                                                                                                 |
| AC-3  | e2e   | `test/destinations-admin.e2e-spec.ts`          | `AC-3 creates a destination with a generated slug and adds a number when it is taken, archived ones included`                                                                                                 |
| AC-4  | e2e   | `test/destinations-admin.e2e-spec.ts`          | `AC-4 saves an explicit slug, refuses a bad one with 400 and a taken one with 409`                                                                                                                            |
| AC-5  | e2e   | `test/destinations-admin.e2e-spec.ts`          | `AC-5 answers 400 with field errors for every invalid body`                                                                                                                                                   |
| AC-6  | e2e   | `test/destinations-admin.e2e-spec.ts`          | `AC-6 returns the full detail with derived bestSeason and only active images and attractions in order`                                                                                                        |
| AC-7  | e2e   | `test/destinations-admin.e2e-spec.ts`          | `AC-7 updates only the fields sent and keeps the slug when the name changes`                                                                                                                                  |
| AC-8  | e2e   | `test/destinations-admin.e2e-spec.ts`          | `AC-8 publish, unpublish and archive show and hide the destination on the public endpoints`                                                                                                                   |
| AC-9  | e2e   | `test/destinations-admin.e2e-spec.ts`          | `AC-9 archives a destination, keeps the row and its slug reserved, then answers 404 on every route`                                                                                                           |
| AC-10 | e2e   | `test/destination-content.e2e-spec.ts`         | `AC-10 replaces attractions in order, keeps ids, archives the rest and changes nothing on a bad row`                                                                                                          |
| AC-11 | e2e   | `test/destination-content.e2e-spec.ts`         | `AC-11 replaces images in order, keeps ids, archives the rest and the public cover follows`                                                                                                                   |
| AC-12 | e2e   | `test/destinations-admin.e2e-spec.ts`          | `AC-12 lets each role do exactly what the matrix allows and refuses signed-out calls`                                                                                                                         |
| AC-12 | e2e   | `test/route-permissions.e2e-spec.ts`           | `every admin and me route has a permission; public routes have none` (expected list gains the seven routes)                                                                                                   |
| AC-13 | e2e   | `test/destination-content.e2e-spec.ts`         | `AC-13 logs ids, the slug, field names and counts only`                                                                                                                                                       |
