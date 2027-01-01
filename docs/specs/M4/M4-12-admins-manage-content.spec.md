# M4-12 Admins manage content

Status: implemented
Repo: api
Related spec: web `M4-02-add-lead-and-lead-detail` Q3 (the owner's request); web `M4-10-admins-manage-content` (follows this slice)
Drafted: December 7th, 2026
Approved: December 7th, 2026 (owner)
Implemented: December 7th, 2026 (branch `M4-12-13-AdminsContent-QuickQuoteRules`, with M4-13)
Notes: `docs/specs/M4/m4-12-admins-manage-content.notes.md`
Decisions (owner, December 7th, 2026): Q1 A: admins archive content like operations. Q2 C: vendors stay with the super admin and operations.
Tests: first (unit and HTTP e2e), see Test evidence

## Goal

The `admin` role can add and edit destinations, trips, hotels and vehicles, as operations can today. Adding a trip takes several saves (days, inclusions, departures, images), so admins get both "create" and "update".

## Non-goals

- Cost prices: still read and written only by the super admin.
- Vendors and vendor bank accounts: unchanged (Q2 C).
- No change for `sales`, `operations`, `accounts` or `customer`.
- No new route, no migration, no change to any response shape.

## Acceptance criteria

AC-1 Admin holds the content keys
Given the permission list
When `admin` is checked for `content:create` and `content:update`
Then all three of `content:create`, `content:update` and `content:delete` answer yes (Q1 A); no vendor key does (Q2 C).

AC-2 Admin adds content
Given a signed-in admin
When they create a destination, a trip, a hotel (with a room type and a rate) and a vehicle (with a rate)
Then each answers `201`.

AC-3 Admin edits a trip fully
Given a trip an admin created
When they change it, replace its days, inclusions, departures and images, and publish it
Then each answers `200`.

AC-4 Admin uploads images
Given a signed-in admin
When they ask for an upload link (`POST /admin/uploads/presign`)
Then the answer is `201` (this route uses `content:update`).

AC-5 Cost price stays owner-only
Given a signed-in admin
When they send `costPrice` on a hotel or vehicle rate, or read a hotel or vehicle
Then the write answers `403` and no read contains a `costPrice` key.

AC-6 Admin archives content (Q1 A)
Given a signed-in admin
When they archive a destination, trip, hotel, room type, rate or vehicle
Then each answers `200`, and the item is hidden, not deleted, as today.

AC-7 Vendors unchanged (Q2 C)
Given a signed-in admin
When they create, change or archive a vendor
Then the answer is `403`; reading vendors stays `200`.

AC-8 Other roles unchanged
Given a signed-in `sales` or `accounts` user
When they create a trip
Then the answer is still `403`.

## Affected modules

- `src/auth/permissions.ts`: `admin` added to `content:create`, `content:update` and `content:delete`.
- Tests: `src/auth/permissions.spec.ts`, `test/role-matrix.e2e-spec.ts`, and a new `test/admins-manage-content.e2e-spec.ts`.
- Docs: `docs/reference/roles-and-permissions.md` (the admin column for content: CRUD).

## API contract

No route, request or response changes. `openapi.json` stays the same.

| Routes                                                                                       | Before      | After               |
| -------------------------------------------------------------------------------------------- | ----------- | ------------------- |
| Create and edit routes under `/admin/destinations`, `trips`, `hotels`, `vehicles`, `uploads` | admin `403` | admin `201` / `200` |
| Archive routes (`DELETE`) for that content                                                   | admin `403` | admin `200` (Q1 A)  |
| `/admin/vendors` create, edit, archive                                                       | admin `403` | unchanged (Q2 C)    |

## Data and transaction behavior

Not applicable: only the permission list changes; no data, migration or transaction.

## Authorization behavior

| Key                                  | Before                  | After                                 |
| ------------------------------------ | ----------------------- | ------------------------------------- |
| `content:create`, `content:update`   | super admin, operations | super admin, admin, operations        |
| `content:delete`                     | super admin, operations | super admin, admin, operations (Q1 A) |
| `vendors:create`, `update`, `delete` | super admin, operations | unchanged (Q2 C)                      |
| `rates:cost-price`                   | super admin             | unchanged                             |

Every staff role keeps reading content (`content:read`), as today.

## Error behavior

Unchanged: a role without the key gets `403`; the content rules (overlapping rates, name conflicts) answer as today.

## Observability behavior

Unchanged: requests are logged as today, with no personal data.

## Test evidence

| AC   | Level | File                                                             | Test                                                                  |
| ---- | ----- | ---------------------------------------------------------------- | --------------------------------------------------------------------- |
| AC-1 | Unit  | `src/auth/permissions.spec.ts`                                   | matrix rows for `admin` / `content:create`, `update`, `delete`        |
| AC-2 | HTTP  | `test/admins-manage-content.e2e-spec.ts`                         | AC-2 M4-12 admin adds a trip, hotel (room type, rate), vehicle (rate) |
| AC-3 | HTTP  | `test/admins-manage-content.e2e-spec.ts`                         | AC-2 and AC-3 M4-12 admin builds, publishes and archives a trip       |
| AC-4 | HTTP  | `test/uploads-admin.e2e-spec.ts`                                 | AC-9 allows ops, super admin and admin (M4-12 AC-4)                   |
| AC-5 | HTTP  | `test/hotel-rates.e2e-spec.ts`, `test/vehicle-rates.e2e-spec.ts` | existing cost-price tests: admin never sees it, `403` on write        |
| AC-6 | HTTP  | `test/admins-manage-content.e2e-spec.ts`                         | admin archives a trip, hotel, room type, rate, vehicle, destination   |
| AC-7 | HTTP  | `test/admins-manage-content.e2e-spec.ts`                         | AC-7 M4-12 admin reads vendors but cannot add, change or archive one  |
| AC-8 | HTTP  | `test/admins-manage-content.e2e-spec.ts`, `role-matrix`          | AC-8 M4-12 sales and accounts still cannot add a trip                 |

The per-role loops in the seven content test files now count `admin` as a writer.

Red (December 7th, 2026): unit 3 failed (`admin` on the three content keys); HTTP 11 failed in 9 files, each an admin call answering `403`.

Green (December 7th, 2026, full local run with M4-13): unit 1090 of 1090 (82 files), HTTP 652 of 652 (66 files). Lint, format check and typecheck clean; `openapi.json` exported, unchanged.

## Implementation notes

- One change in `src/auth/permissions.ts`: a `CONTENT_WRITERS` list (super admin, admin, operations) for the three content keys.
- Admins also get hotel and vehicle rates (they use the content keys), but never the cost price.
- The role tables in `docs/reference/roles-and-permissions.md` and `docs/requirements-full.md` show admin as CRUD for content and rates.
