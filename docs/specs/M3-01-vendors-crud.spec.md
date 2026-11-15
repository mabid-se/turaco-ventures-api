# M3-01 Vendors CRUD

Status: implemented
Approved: November 15th, 2026
Repo: api
Related spec: API `M3-01b-vendor-bank-accounts` (next slice, builds on this one); API `M3-03-hotels-room-types-and-rates` and `M3-04-vehicles-and-rates` (they set `vendorId` on hotels and vehicles); web M3 vendors admin page (not written yet)
Drafted: November 15th, 2026 (revised the same day with the owner's answers; bank accounts split into M3-01b at the owner's request)
Tests: first (unit + HTTP e2e), see Test evidence

## Goal

Give staff an address book of the outside people and businesses we work with (vendors): hotel owners, transporters, guides, restaurants, campsites, activity providers, porters and other tour operators. Operations and the super admin can list, create, open, update and archive a vendor through `/admin/vendors`. Sales and accounts can read the list and open a vendor. Every vendor gets a readable code such as `VN-0001`.

In the northern areas one owner often runs several businesses at once, such as a hotel, a restaurant, a few 4x4 jeeps and guiding. Staff can record that as one vendor with several **types**, or as one vendor per business sharing a phone number. Both work.

This slice also adds an empty, nullable `vendor_id` link on `hotel` and `vehicle`, so M3-03 and M3-04 can connect hotels and vehicles to their vendor.

Vendors never log in (decision 8).

## Non-goals

- No bank accounts or mobile wallets. They are the next slice, `M3-01b-vendor-bank-accounts`.
- No endpoint sets or changes `hotel.vendor_id` or `vehicle.vendor_id` (M3-03, M3-04).
- No restoring (un-archiving) of an archived vendor (owner, November 15th, 2026: later task).
- No vendor login, portal or messages to vendors.
- No vendor costs or rates. Cost price lives on `hotel_rate` and `vehicle_rate` (M3-03, M3-04).
- No vendor data in any public endpoint, now or later.
- No duplicate check on name or phone. Several vendors may share a phone.
- No audit log table entries (M7). This slice writes one log line per change instead.
- No starter-content seed changes. Seeded hotels and vehicles keep `vendor_id = null`.

## Acceptance criteria

- AC-1 Given vendors in the database (some archived), when a staff member with `vendors:read` calls `GET /admin/vendors`, then the response is `200` in the pagination shape (`data`, `meta: { page, pageSize, total }`). Rows are sorted by `name` A to Z (any case), then `id`. Archived vendors are not shown. `pageSize` defaults to 20 and is capped at 50. Each row has the list fields in the API contract. With `archived=true`, only archived vendors are returned, each with its `archivedAt` time.
- AC-2 Given vendors of different types and cities, when the list is called with `type=guide`, `city=skardu` or `q=karim`, then only matching vendors are returned and `meta.total` counts only them. `type` matches vendors whose `types` include it. `city` matches any part of the city name, in any case. `q` searches three things: the vendor code (`VN-0007`, `vn-7` or `vn7`, exact), any part of the vendor name in any case, and the primary or secondary phone by its digits (spaces, dashes, `+` and leading zeros are ignored, as in leads). For example, "Karim Hotel Skardu", "Karim Guide Skardu" and "Karim Prado Skardu" share one phone number, so `q=0300 1234567` returns all three. Filters combine with AND. An unknown `type`, or a `q` or `city` longer than 100 characters, is `400`.
- AC-3 Given an operations or super admin user, when they `POST /admin/vendors` with `name`, `types` (one or more), `countryCode` + `phoneNumber` and any of the optional fields, then the response is `201` with the vendor detail. Text fields are trimmed and empty optional text is saved as `null`. Duplicate values in `types` are removed and the list is saved in the fixed order of the type list in the API contract. Both phones are saved in E.164 form (`+923001234567`) through the shared `normalizePhone` helper. `id`, `code`, `createdAt` or `deletedAt` in the body are ignored.
- AC-4 Given invalid input, when `POST` or `PATCH` is called, then the response is `400` with field errors. Invalid input means: `name` missing or empty after trimming; `types` missing, empty or with an unknown value; the primary phone missing on create; a phone pair with only one of its two fields; a phone that `normalizePhone` refuses (its own message); or any text longer than its limit (`name` 120, `contactPerson` 120, `secondaryContactName` 120, `city` 100, `address` 300, `notes` 2000).
- AC-5 Given vendors created one after another, then each gets the next vendor code (`VN-0001`, `VN-0002`, and so on; after `VN-9999` comes `VN-10000`). A code is shown in the list and the detail. It is never changed or reused, not even after archiving. Two vendors created at the same moment get different codes. Two vendors may share a phone number, because the phone is contact information, not an identifier. So there is no duplicate check and no `409`.
- AC-6 Given a vendor linked to one active hotel, one archived hotel and one active vehicle, when staff with `vendors:read` call `GET /admin/vendors/:id`, then the response is `200` with every vendor field in the API contract plus `hotels: [{ id, name }]` and `vehicles: [{ id, name }]`. These lists show only non-archived linked rows, sorted by name.
- AC-7 Given an active vendor, when an operations or super admin user calls `PATCH /admin/vendors/:id` with any subset of the create fields, then the response is `200` with the updated detail, and fields not sent stay unchanged. Sending `contactPerson`, `secondaryContactName`, `city`, `address` or `notes` as `null` or as empty text clears it. Sending `secondaryCountryCode: null` and `secondaryPhoneNumber: null` together clears the secondary phone. The primary phone and `types` can be changed but never cleared (`400`). An empty body is `400` ("Send at least one field to change").
- AC-8 Given an active vendor, when an operations or super admin user calls `DELETE /admin/vendors/:id`, then the response is `200` with the vendor detail and `archivedAt` set. The row stays in the database with `deleted_at` set, and linked hotels and vehicles keep their `vendor_id`. After that, and for any unknown id, `GET`, `PATCH` and `DELETE` on that id answer `404 Vendor not found`. A `:id` that is not a UUID is `400`.
- AC-9 Given each of the five roles, when they call the five routes, then `GET /admin/vendors` and `GET /admin/vendors/:id` are allowed for `super_admin`, `sales`, `operations` and `accounts`. `POST`, `PATCH` and `DELETE` are allowed only for `super_admin` and `operations`. Every other role and route pair is `403`, and a signed-out caller gets `401` on all five.
- AC-10 Given the migration is applied to a database that already has hotels and vehicles, then every existing `hotel` and `vehicle` row has `vendor_id = null` and is otherwise unchanged. The public hotel and vehicle endpoints return exactly the same shapes as before, with no vendor fields, even when a hotel or vehicle is linked to a vendor.
- AC-11 Given a create, update or archive, then the API writes one log line with ids, the vendor code, enum values and field names only. No log line contains a contact name, a phone number, the address or notes.

## Affected modules

- `src/vendors/` (new feature module):
  - `vendors.module.ts` (imports `AuthModule` for the guard, like `LeadsModule`)
  - `admin-vendors.controller.ts`: the five routes below, thin
  - `vendors.service.ts`: list, detail, create, update, archive
  - `vendor.mapper.ts`: Prisma rows to response DTOs
  - `vendor-filters.ts`: the list `where` (type, city, search, archived), like `lead-filters.ts`
  - `vendors.logic.ts` + `vendors.logic.spec.ts` (pure): trim text and turn empty optional text into `null`; remove duplicate `types` and sort them; check that each phone comes as a pair, then call `normalizePhone`; build the update data from a partial body, including clearing; build the changed-field list for the log line; `formatVendorCode(7)` gives `VN-0007`; `parseVendorCodeSearch("vn-7")` gives `7` (or `null` when `q` is not a code)
  - `dto/`: `ListVendorsQueryDto`, `VendorListItemDto`, `VendorListResponseDto`, `VendorDetailResponseDto` (with a small `VendorLinkDto { id, name }`), `CreateVendorDto`, `UpdateVendorDto`
- `src/app.module.ts`: import `VendorsModule`.
- `src/auth/permissions.ts`: unchanged. It already has `vendors:read`, `vendors:create`, `vendors:update` and `vendors:delete`.
- Phone search helper (outside the module, owner OK in chat, November 15th, 2026): move `phoneSearchDigits` from `src/leads/leads.logic.ts` to `src/common/phone/phone.logic.ts` with its tests, and update the one import in `src/leads/`. Leads search behaves as before.
- `src/common/phone/phone.logic.ts`: `normalizePhone` reused, unchanged.
- `prisma/schema.prisma` + migration `m3_01_vendors` (see Migration notes).
- Public hotel and vehicle modules: no change. They map to response DTOs, so the new column cannot leak. AC-10 tests this.
- `test/vendors-admin.e2e-spec.ts` (new) and a `createVendor` test factory. The route audit in `test/route-permissions.e2e-spec.ts` picks up the five routes automatically. `test/helpers/test-database.ts` truncates every table, so the new table needs no change there.
- `openapi.json`: regenerated (two new paths, five operations).
- No new dependency.

## API contract

All paths are under `/api/v1`. Tag `Admin Vendors`. Errors use the standard shape `{ statusCode, message, errors }`. Timestamps are UTC ISO strings.

`types` values (one or more, in this fixed order): `hotel` (hotel or guest house), `transport` (transporter or vehicle owner), `guide`, `restaurant`, `campsite` (tents and camps at lakes and meadows), `activity` (jeep safaris, boating, paragliding, horse riding), `porter` (porters and mules for treks), `tour_operator` (other agencies we share groups with) and `other` (anything else, so staff are never stuck). More can be added later with a small migration.

### `GET /admin/vendors` (operationId `listVendors`, `vendors:read`)

| Param      | Type                  | Notes                                                                          |
| ---------- | --------------------- | ------------------------------------------------------------------------------ |
| `page`     | int >= 1              | default 1                                                                      |
| `pageSize` | int 1 to 50           | default 20                                                                     |
| `type`     | any one `types` value | one value; vendors that have this type                                         |
| `city`     | string, max 100       | any part of the city, any case                                                 |
| `q`        | string, max 100       | vendor code (exact), vendor name (any part, any case) or either phone's digits |
| `archived` | `true\|false`         | default `false`; `true` lists only archived vendors                            |

`200`:

```json
{
  "data": [
    {
      "id": "uuid",
      "code": "VN-0001",
      "name": "Karim Hotel Skardu",
      "types": ["hotel", "restaurant"],
      "contactPerson": "Karim Baig",
      "phone": "+923001234567",
      "city": "Skardu",
      "archivedAt": null,
      "updatedAt": "2026-11-15T09:30:00.000Z"
    }
  ],
  "meta": { "page": 1, "pageSize": 20, "total": 1 }
}
```

Errors: `400`, `401`, `403`.

### `GET /admin/vendors/:id` (operationId `getVendor`, `vendors:read`)

`200`:

```json
{
  "id": "uuid",
  "code": "VN-0001",
  "name": "Karim Hotel Skardu",
  "types": ["hotel", "restaurant"],
  "contactPerson": "Karim Baig",
  "phone": "+923001234567",
  "secondaryContactName": "Ali (manager)",
  "secondaryPhone": "+923451234567",
  "city": "Skardu",
  "address": "Near Shangrila Chowk, Skardu Road",
  "notes": "Prefers WhatsApp.",
  "hotels": [{ "id": "uuid", "name": "Karim Inn Skardu" }],
  "vehicles": [],
  "archivedAt": null,
  "createdAt": "2026-11-15T09:30:00.000Z",
  "updatedAt": "2026-11-15T09:30:00.000Z"
}
```

`contactPerson`, `secondaryContactName`, `secondaryPhone`, `city`, `address`, `notes` and `archivedAt` are `null` when not set. Staff are expected to reach the primary phone on WhatsApp. The website already uses a WhatsApp link for any phone, so there is no separate WhatsApp field. Errors: `400`, `401`, `403`, `404`.

### `POST /admin/vendors` (operationId `createVendor`, `vendors:create`)

```json
{
  "name": "Karim Hotel Skardu",
  "types": ["hotel", "restaurant"],
  "contactPerson": "Karim Baig",
  "countryCode": "+92",
  "phoneNumber": "0300 1234567",
  "secondaryContactName": "Ali (manager)",
  "secondaryCountryCode": "+92",
  "secondaryPhoneNumber": "0345 1234567",
  "city": "Skardu",
  "address": "Near Shangrila Chowk, Skardu Road",
  "notes": "Prefers WhatsApp."
}
```

| Field                                           | Rules                                                                |
| ----------------------------------------------- | -------------------------------------------------------------------- |
| `name`                                          | required, trimmed, 1 to 120 characters                               |
| `types`                                         | required, 1 to 9 values from the list above                          |
| `countryCode` + `phoneNumber`                   | required (primary phone, expected to be on WhatsApp); saved as E.164 |
| `contactPerson`                                 | optional, trimmed, up to 120 characters                              |
| `secondaryContactName`                          | optional, trimmed, up to 120 characters                              |
| `secondaryCountryCode` + `secondaryPhoneNumber` | optional, but both or neither; saved as E.164                        |
| `city`                                          | optional, trimmed, up to 100 characters                              |
| `address`                                       | optional, trimmed, up to 300 characters                              |
| `notes`                                         | optional, trimmed, up to 2000 characters, staff only                 |

Phones are sent as two fields, like the public forms, so the web can reuse its phone input. They come back as one field (`phone`, `secondaryPhone`) in E.164 form.

`201`: `VendorDetailResponseDto`. Errors: `400`, `401`, `403`.

### `PATCH /admin/vendors/:id` (operationId `updateVendor`, `vendors:update`)

Body: any subset of the create fields, at least one. The optional fields may be `null` to clear them. `name`, `types` and the primary phone may change but not be cleared.

`200`: `VendorDetailResponseDto`. Errors: `400`, `401`, `403`, `404`.

### `DELETE /admin/vendors/:id` (operationId `archiveVendor`, `vendors:delete`)

Archives the vendor (soft delete). No body. `200`: `VendorDetailResponseDto` with `archivedAt` set, so the web can show "Archived" without another request. Errors: `400`, `401`, `403`, `404`.

## Data and transaction behavior

- New enum `vendor_type` (`hotel`, `transport`, `guide`, `restaurant`, `campsite`, `activity`, `porter`, `tour_operator`, `other`).
- New table `vendor`: `id` (uuid, used in URLs and links between tables), `code_number` (whole number, filled by the database, unique, never changed; the API shows it as `code` = `VN-` plus the number padded to 4 digits), `name`, `types` (`vendor_type[]`, at least one), `contact_person`, `phone` (required, E.164), `secondary_contact_name`, `secondary_phone` (E.164), `city`, `address`, `notes` (all nullable unless stated), `created_at`, `updated_at`, `deleted_at`. Index on `deleted_at`; unique index on `code_number`.
- New nullable column `hotel.vendor_id` and `vehicle.vendor_id` (uuid, foreign key to `vendor.id`, `ON DELETE RESTRICT`, one index each). "Restrict" means the database refuses to really delete a vendor that is still linked. The app never hard deletes vendors, so this is only a safety net.
- Vendor code: `code_number` uses a database counter (a Postgres sequence, which Prisma creates for `@default(autoincrement())`). The database hands out the next number itself, so two staff saving at the same moment can never get the same code, and no extra transaction is needed. If a save fails after taking a number, that number is skipped. A gap in vendor codes is harmless, unlike receipt numbers, which M6 handles differently. The code is not stored as text, so `VN-10000` never gets cut short.
- Same phone on two vendors: allowed. To help staff avoid typing the same business twice, the web can search `GET /admin/vendors?q=<phone>` while staff type the phone and show "Vendors with this phone: VN-0003 Karim Hotel Skardu". No extra endpoint is needed.
- List: one `count` and one `findMany` with the same `where`, run together in one read transaction so `total` and `data` agree (same as leads). The `type` filter uses "array contains" (`types @> ARRAY[type]`).
- Create, update and archive: one write each, no transaction needed (not money). Update and archive put `deleted_at IS NULL` in the `where`, so a vendor archived at the same moment is not changed.
- Archive sets `deleted_at` on the vendor only. Hotel and vehicle links stay, so old records still show who the vendor was. M3-03 and M3-04 decide whether an archived vendor can be picked (suggested: no).
- No hard deletes. No document sequence numbers (`QT-`, `RC-`).

## Authorization behavior

| Route                               | Permission       | Allowed                                          | 403                             |
| ----------------------------------- | ---------------- | ------------------------------------------------ | ------------------------------- |
| `GET /admin/vendors`, `GET .../:id` | `vendors:read`   | `super_admin`, `sales`, `operations`, `accounts` | `customer`                      |
| `POST /admin/vendors`               | `vendors:create` | `super_admin`, `operations`                      | `sales`, `accounts`, `customer` |
| `PATCH /admin/vendors/:id`          | `vendors:update` | `super_admin`, `operations`                      | `sales`, `accounts`, `customer` |
| `DELETE /admin/vendors/:id`         | `vendors:delete` | `super_admin`, `operations`                      | `sales`, `accounts`, `customer` |

- Signed out: `401` on all five. A deactivated session gets `401 Your account is deactivated` (from M2-02).
- Every staff reader sees every vendor field, including `notes`. Notes are internal staff text, not cost or bank data. Bank accounts get their own stricter permission in M3-01b.
- The acting user for log lines comes from `@CurrentUser()`, never from the body.
- No public route reads the `vendor` table.
- The route audit test from M2-02 fails if any of the five routes loses its permission.

## Error behavior

| Status | Message                                                                    | When                                                                                        |
| ------ | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 400    | standard validation message with field errors                              | bad query values, non-UUID `:id`, missing `name`/`types`/phone, unknown type, too long text |
| 400    | field error: `Send both country code and phone number`                     | only half of a phone pair sent                                                              |
| 400    | field `phoneNumber` / `secondaryPhoneNumber`: the `normalizePhone` message | phone not valid                                                                             |
| 400    | `Send at least one field to change`                                        | empty `PATCH` body                                                                          |
| 401    | `Please sign in to continue` / `Your account is deactivated`               | no valid session (from M2-02)                                                               |
| 403    | `You do not have permission to do this`                                    | role without the permission                                                                 |
| 404    | `Vendor not found`                                                         | unknown or archived vendor id                                                               |
| 429    | `Too many requests`                                                        | default throttle (60 per minute per IP per route)                                           |

## Observability behavior

- The request log keeps its one line per request with the request id. Vendor ids in paths are fine to log.
- One `log` line per write, with ids, the code, enum values and field names only:
  - `Vendor created vendorId=<uuid> code=VN-0001 types=<hotel,guide> by=<uuid>`
  - `Vendor updated vendorId=<uuid> fields=<name,city,...> by=<uuid>`
  - `Vendor archived vendorId=<uuid> by=<uuid>`
- Never logged: contact names, phone numbers, address or notes (section 16.8).
- No audit log table entry yet. M7 adds `audit-log` entries, including "archive of business data".

## Migration notes

- Name: `m3_01_vendors`.
- Adds: enum `vendor_type`; table `vendor` with its indexes, the sequence and the unique index for `code_number`; nullable `hotel.vendor_id` and `vehicle.vendor_id` with foreign keys and indexes.
- Impact: no data change. Existing hotel and vehicle rows get `vendor_id = null`. Nothing is dropped or renamed. The public endpoints are unaffected. It is quick and safe on the Neon production database with `prisma migrate deploy`, because it only adds an empty table and empty nullable columns.
- Prisma: `Vendor` (with `hotels`, `vehicles`), `Hotel.vendor Vendor?`, `Vehicle.vendor Vendor?`. The comment on `Vehicle` ("The vendor link arrives with the vendor table in M3") is updated.

## Owner answers (November 15th, 2026)

1. Types: `hotel`, `transport`, `guide` and `restaurant`, plus the suggested `campsite`, `activity`, `porter`, `tour_operator` and `other`.
2. The primary phone is required; the other details are optional.
3. The primary phone is assumed to be on WhatsApp. Add a secondary contact and an address. Bank accounts (several per vendor, in their own table) moved to `M3-01b-vendor-bank-accounts`.
4. Restoring archived vendors is a later task.
5. One owner often runs a hotel, a restaurant, guiding and 4x4 vehicles. Both ways work: one vendor with several `types`, or (as in the owner's example) one vendor per business, such as "Karim Hotel Skardu", "Karim Guide Skardu" and "Karim Prado Skardu", sharing one phone. Hotels and vehicles link to whichever vendor staff choose (M3-03, M3-04).
6. A vendor is identified by a human-readable vendor code (`VN-0001`), not by its phone. The phone is only contact information, and two vendors may share one.
7. Search (`q`) covers the vendor name, the vendor code and the phone numbers. A phone search returns every vendor with that phone.
8. Smaller slices: bank accounts are a separate spec.

## Assumptions

- Sorting the list by name suits an address book better than newest first.
- Archived vendors are hidden by default, and staff can still look at them with `archived=true`. Reading an archived vendor by id answers `404`, the same as leads.

## Open questions

None.

## Test evidence

Plan and results (red then green, November 15th, 2026):

| AC    | Level | File                                   | Test name                                                                                                                                                                                    |
| ----- | ----- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-3  | unit  | `src/vendors/vendors.logic.spec.ts`    | `trims optional text and turns empty text into null`; `removes duplicate types and saves them in the fixed order`; `builds create data with E.164 phones, trimmed text and sorted types`     |
| AC-4  | unit  | `src/vendors/vendors.logic.spec.ts`    | `refuses a create without a name, types or primary phone`; `refuses only half of a phone pair`; `passes normalizePhone errors through for both phones`; `refuses text longer than its limit` |
| AC-5  | unit  | `src/vendors/vendors.logic.spec.ts`    | `formats VN-0007 and VN-10000 from the code number`; `parses vn-7, VN-0007 and vn7 as the same code; null for other text`                                                                    |
| AC-7  | unit  | `src/vendors/vendors.logic.spec.ts`    | `builds update data from a partial body and clears optional fields`; `refuses clearing name, types or the primary phone on update`; `refuses an update body with nothing to change`          |
| AC-11 | unit  | `src/vendors/vendors.logic.spec.ts`    | `lists changed field names only, never values`                                                                                                                                               |
| AC-2  | unit  | `src/common/phone/phone.logic.spec.ts` | `phoneSearchDigits (search over stored E.164 numbers) > strips spaces, plus and leading zeros; null below 4 digits` (moved from the leads spec)                                              |
| AC-1  | e2e   | `test/vendors-admin.e2e-spec.ts`       | `AC-1 lists active vendors by name A to Z with the pagination meta`                                                                                                                          |
| AC-2  | e2e   | `test/vendors-admin.e2e-spec.ts`       | `AC-2 filters by type, city and q over code, name and either phone, with AND`                                                                                                                |
| AC-3  | e2e   | `test/vendors-admin.e2e-spec.ts`       | `AC-3 creates a multi-type vendor with E.164 phones and ignored extra fields`                                                                                                                |
| AC-4  | e2e   | `test/vendors-admin.e2e-spec.ts`       | `AC-4 answers 400 with field errors for every invalid body`                                                                                                                                  |
| AC-5  | e2e   | `test/vendors-admin.e2e-spec.ts`       | `AC-5 gives each vendor the next code, keeps it after archiving and never reuses it`                                                                                                         |
| AC-6  | e2e   | `test/vendors-admin.e2e-spec.ts`       | `AC-6 shows only active linked hotels and vehicles, sorted by name`                                                                                                                          |
| AC-7  | e2e   | `test/vendors-admin.e2e-spec.ts`       | `AC-7 updates only the fields sent and clears optional ones`                                                                                                                                 |
| AC-8  | e2e   | `test/vendors-admin.e2e-spec.ts`       | `AC-8 archives a vendor, keeps the row and its links, then answers 404`                                                                                                                      |
| AC-9  | e2e   | `test/vendors-admin.e2e-spec.ts`       | `AC-9 lets each role do exactly what the matrix allows and refuses signed-out calls`                                                                                                         |
| AC-10 | e2e   | `test/vendors-admin.e2e-spec.ts`       | `AC-10 public hotel and vehicle responses carry no vendor fields`                                                                                                                            |
| AC-11 | e2e   | `test/vendors-admin.e2e-spec.ts`       | `AC-11 logs ids, the code, enum values and field names only`                                                                                                                                 |
| AC-9  | e2e   | `test/route-permissions.e2e-spec.ts`   | `AC-9 every admin and me route has a permission; public routes have none` (expectation list gained the five vendor routes)                                                                   |

### Red (November 15th, 2026)

- `npx vitest run src/vendors src/common/phone`: `Cannot find module './vendors.logic.js'` (the rules did not exist yet) and `phoneSearchDigits is not a function` for the moved phone-search test. 1 failed, 6 passed, 1 suite failed to load.
- `npx vitest run --config ./vitest.config.e2e.ts test/vendors-admin.e2e-spec.ts` with `VendorsModule` deliberately left out of `AppModule`: 10 failed, 1 passed. AC-1 to AC-9 and AC-11 failed with `expected 200 "OK", got 404 "Not Found"` (or `201`/`400` where the test expects a write or a refusal), because the five routes did not exist. AC-10 passed, which is correct: it guards the public hotel and vehicle endpoints, which must keep working without the vendor routes.

### Green (November 15th, 2026)

- `npm run test:unit`: 531 passing (13 new vendor tests plus the moved phone-search test).
- `npx vitest run --config ./vitest.config.e2e.ts test/vendors-admin.e2e-spec.ts`: 11 passing.
- `npm run test:e2e`: 268 passing in 22 files (11 new in `test/vendors-admin.e2e-spec.ts`; the route audit gained the five vendor routes). One run, about 28 minutes on the remote Neon test database.
- `npm run lint`, `npm run format:check`, `npm run typecheck`: clean.
- `npm run openapi:export`: `openapi.json` gains two paths, five operations (`listVendors`, `getVendor`, `createVendor`, `updateVendor`, `archiveVendor`), the `Admin Vendors` tag and six schemas. A key-by-key comparison with the committed document shows no other added, removed or changed leaf.
- Migration `20261115145328_m3_01_vendors` applies to the development and the test database. `SELECT` on `vendor` shows `name` with collation `en-US-x-icu`, so the A to Z ordering holds even though both databases default to `C.UTF-8`.

### Notes (implementation, November 15th, 2026)

- **Case-insensitive ordering needed a column collation.** Both databases default to `C.UTF-8`, which sorts `Bravo` before `alpha`, and Prisma's `orderBy` has no case-insensitive mode. The migration sets `COLLATE "en-US-x-icu"` on `vendor.name`; Prisma cannot express a collation, so the model comment and the migration comment both say where it lives. No application code changed.
- **The five vendor routes had to be added to the route-audit expectation list** in `test/route-permissions.e2e-spec.ts` (the audit finds the routes automatically but asserts the exact list).
- **`phoneSearchDigits` moved** to `src/common/phone/phone.logic.ts` with its test; the one leads caller (`lead-filters.ts`) imports it from there and leads search behaves as before.
