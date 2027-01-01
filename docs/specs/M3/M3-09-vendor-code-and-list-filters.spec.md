# M3-09 Vendor code and list filters

Status: implemented
Repo: api
Related spec: API `M3-01-vendors-crud`, `M3-02` to `M3-05` (the lists this slice extends), `M2-14` (the filter style); web `M3-08-m3-mockups` (asked for it), web `M3-02-vendors-panel` (waits for it)
Drafted: December 3rd, 2026
Approved: December 3rd, 2026 (owner)
Notes: `docs/specs/M3/m3-09-vendor-code-and-list-filters.notes.md`
Tests: first (unit + HTTP e2e), see Test evidence

## Goal

Vendor codes read `TVN-001` instead of `VN-0001`. The admin lists of vendors, destinations, hotels, vehicles and trips take several values per filter, each included or excluded, as the staff list does (M2-14).

## Non-goals

- No migration: the code is still built from `code_number` when a vendor is read.
- `vendorId` (hotels, vehicles) and `destinationId` (trips) stay single-value filters; `q`, paging and sorting are unchanged.
- The Archived view stays its own switch (`archived=true`), not a status value.
- No change to public lists or to who can call each list.
- No city list route: the web's City filter is a box staff type into (Q1 C).

## Acceptance criteria

AC-1 Vendor codes read TVN-001
Given vendors with code numbers 7, 999 and 1000
When staff read the vendor list, a vendor, or a hotel or vehicle that links one
Then the codes are `TVN-007`, `TVN-999` and `TVN-1000`.

AC-2 Search finds the new code
Given vendor 7
When the vendor list is called with `q=TVN-007`, `q=tvn-7` or `q=tvn7`
Then it is found. `q=VN-0007` no longer matches a code.

AC-3 Vendor type takes several values
Given guides, hotels and a vendor that is both
When the list is called with `type=guide&type=hotel`, optionally with `typeMode=exclude`
Then the rows have any of those types (include), or none of them (exclude).

AC-4 Vendor city takes several typed values (Q1 C)
Given vendors in "Skardu", "Skrdo" and "Hunza"
When the list is called with `city=sk&city=hunza`, optionally with `cityMode=exclude`
Then a city matches when it contains any value, any case (include: all three), or none of them (exclude: vendors with no city stay).

AC-5 Destination list
Given destinations in several regions, published, draft and featured
When the list is called with repeated `region` and `status`, each with an optional `regionMode` or `statusMode`
Then the rows match as in AC-3, with the status values in the API contract.

AC-6 Hotel list
Given hotels in several destinations, with their price shown or hidden
When the list is called with repeated `destinationId` and `status`, each with an optional mode
Then the rows match as in AC-3.

AC-7 Vehicle and trip lists
Given vehicles of every type and trips of every category and type
When the vehicle list gets repeated `type` and `status`, or the trip list repeated `category`, `type` and `status`, each with an optional mode
Then the rows match as in AC-3 (a trip matches a category when it has it).

AC-8 Filters combine and stay compatible
Given any of these lists
When several filters are sent together with `q` and `archived`
Then all of them must match (AND). One value still works as before. A mode with no values for its filter is ignored.

AC-9 Bad values are refused
Given any of these lists
When a value or mode is unknown, or a `destinationId` is not a UUID
Then the answer is `400` naming the field. A removed `published` or `featured` (Q2) is dropped and filters nothing.

## Affected modules

- `src/common/listing/`: one shared pure rule for include and exclude filters.
- `src/vendors/`: code format and search, list query (`type`, `city`, modes).
- `src/destinations/`, `src/hotels/`, `src/vehicles/`, `src/trips/`: list query and filters.
- `src/hotels/`, `src/vehicles/`: the vendor reference examples in Swagger (`TVN-007`).
- `openapi.json`: exported again.

## API contract

All under `/api/v1`. Repeated params (`?type=guide&type=hotel`) or one value; each mode is `include` (default) or `exclude`.

| Method and path           | Request (new or changed)                                                                 | Responses                           |
| ------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------- |
| GET `/admin/vendors`      | `type[]`, `typeMode`, `city[]`, `cityMode`                                               | 200 rows with `code` `TVN-007`; 400 |
| GET `/admin/destinations` | `region[]`, `regionMode`, `status[]`, `statusMode`; `published`, `featured` removed (Q2) | 200; 400                            |
| GET `/admin/hotels`       | `destinationId[]`, `destinationIdMode`, `status[]`, `statusMode`; `published` removed    | 200; 400                            |
| GET `/admin/vehicles`     | `type[]`, `typeMode`, `status[]`, `statusMode`; `published` removed                      | 200; 400                            |
| GET `/admin/trips`        | `category[]`, `type[]`, `status[]`, each with a mode; `published`, `featured` removed    | 200; 400                            |

Status values (Q3 B: values of one kind match any, kinds must all match):

| List                | Values and meaning                                                                   |
| ------------------- | ------------------------------------------------------------------------------------ |
| destinations, trips | `published`, `draft` (not published), `featured`                                     |
| hotels, vehicles    | `published`, `draft`, `price_shown`, `price_hidden` (the "Show price publicly" flag) |

## Data and transaction behavior

- Read only: no writes, no migration, no new index (the flags and foreign keys are already indexed).
- The vendor code stays a stored whole number (`code_number`); only its text form changes (AC-1).

## Authorization behavior

- Who may call each list is unchanged: every staff role reads vendors and content (`vendors:read`, `content:read`); `customer` gets `403`.

## Error behavior

| Case                                                               | Status    | Message                              |
| ------------------------------------------------------------------ | --------- | ------------------------------------ |
| Unknown type, region, category, status or mode value               | 400       | `Validation failed`, names the field |
| A `destinationId` that is not a UUID; a `city` over 100 characters | 400       | `Validation failed`, names the field |
| No session / customer                                              | 401 / 403 | unchanged                            |

## Observability behavior

Not applicable: list reads write no log lines; create, update and archive logs keep the vendor code, now `TVN-007`.

## Assumptions

- Codes have at least three digits (`TVN-001`); old `VN-` searches stop matching (web `M3-08` notes).

## Decisions (owner, December 3rd, 2026)

- Q1 C: each `city` value matches any part of the city name, any case; no city list route, so staff type the city (a part like `sk` also finds misspellings such as "Skrdo").
- Q2 A: `published` and `featured` are removed from the admin lists; `status` replaces them.
- Q3 B: status values of one kind match any; different kinds must all match ("Draft" + "Featured" = featured drafts).

## Test evidence

Red (before the code, real output):

- Unit `list-filter.logic.spec.ts` (stub) and `vendors.logic.spec.ts`: `Tests 9 failed | 12 passed (21)`, assertions such as `expected 'VN-0001' to be 'TVN-001'`.
- e2e, the 5 list files: `Tests 22 failed | 37 passed (59)`. Reasons: codes still `VN-0005`, repeated params refused with `400`, `status` ignored, `published` still filtering.

Green (after the code, real output, December 3rd, 2026):

- The 5 list files: `Test Files 5 passed (5)`, `Tests 59 passed (59)`.
- Full `npm test` on the local test database: unit `Test Files 59 passed (59)`, `Tests 893 passed (893)`; e2e `Test Files 46 passed (46)`, `Tests 476 passed (476)`.
- `npm run lint`, `typecheck`, `format:check` clean; `openapi:export` updated `openapi.json`.

Implementation notes:

- One shared pure rule (`src/common/listing/list-filter.logic.ts`) and small query decorators serve all five lists.
- An excluded city keeps vendors with no city through an explicit "or no city" condition, because the database drops empty values from a plain "not".
- Status chips that rule out every row (for example excluding both published and draft) become "no id in an empty list", so the answer is an empty page, not an error.

Plan:

| AC           | Level | File                                                              | Test name                                          |
| ------------ | ----- | ----------------------------------------------------------------- | -------------------------------------------------- |
| AC-1, AC-2   | unit  | `src/vendors/vendors.logic.spec.ts`                               | `formats TVN-007 and TVN-1000; parses tvn7`        |
| AC-3 to AC-8 | unit  | `src/common/listing/list-filter.logic.spec.ts`                    | `include and exclude several values; status kinds` |
| AC-1, AC-2   | e2e   | `test/vendors-admin.e2e-spec.ts`, `test/hotels-admin.e2e-spec.ts` | `AC-1 codes read TVN-007; AC-2 tvn-7 finds it`     |
| AC-3, AC-4   | e2e   | `test/vendors-admin.e2e-spec.ts`                                  | `AC-3 type; AC-4 city include and exclude`         |
| AC-5         | e2e   | `test/destinations-admin.e2e-spec.ts`                             | `AC-5 region and status include and exclude`       |
| AC-6         | e2e   | `test/hotels-admin.e2e-spec.ts`                                   | `AC-6 destination and status include and exclude`  |
| AC-7         | e2e   | `test/vehicles-admin.e2e-spec.ts`, `test/trips-admin.e2e-spec.ts` | `AC-7 type, category and status filters`           |
| AC-8, AC-9   | e2e   | each list's file                                                  | `AC-8 filters combine; AC-9 bad values 400`        |
