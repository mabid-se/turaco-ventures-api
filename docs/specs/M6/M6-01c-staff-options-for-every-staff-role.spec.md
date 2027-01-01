# M6-01c Staff options for every staff role

Status: implemented (built December 12th, 2026)
Repo: api
Related spec: API `M6-01b-trip-run-staff` (merged, pull request #90); web `M6-09-trip-run-staff` (Q2 B, built, waits for this slice)
Drafted: December 12th, 2026
Approved: December 12th, 2026 (owner, in chat: "m6-01c spec approved")

## Goal

Every staff role can read the list of operations people who can be put on a trip run. Admin, sales and accounts can then filter the runs list by staff name (web M6-09 Q2 B).

## Non-goals

- No change to who changes a run's staff: still `super_admin` (any run) and operations (runs they are on), M6-01b AC-4.
- No change to what the list returns (active operations people, id, name, picture, A to Z, not paged), M6-01b AC-7.
- No change to the runs list filter, expenses, the trip summary or payments. No migration.

## Acceptance criteria

AC-1 Every staff role reads the options
Given Hina (accounts), Ali (sales), an admin, Bilal (operations) and the super admin are signed in
When each asks for `GET /admin/trip-runs/staff-options`
Then each gets `200` with the same list.

AC-2 Same list as before
Given active operations users Bilal, Omar and Sana, and Zain (operations, deactivated)
When accounts asks for the options
Then only Bilal, Omar and Sana come back (id, name, picture), A to Z; Zain and non-operations staff do not.

AC-3 Customers and guests stay out
Given a signed-in customer, and a visitor who is not signed in
When either asks for the options
Then the customer gets `403` and the visitor `401`.

AC-4 Changing staff is unchanged
Given admin, sales and accounts
When any of them sends `PUT /admin/trip-runs/:id/staff`
Then each still gets `403`.

## Affected modules

- `src/trip-runs/trip-runs.controller.ts`: the staff-options route needs `trip-runs:read` instead of `trip-runs:update`; Swagger text updated.
- `openapi.json`: re-exported (description text only; no new path or schema).
- Docs: the endpoint tables in `docs/requirements-full.md` and the M6 milestone file, and the M6-01b spec's authorization table (a pointer to this slice).

## API contract

| Method and path (operation)                                             | Request | Responses                                                                  |
| ----------------------------------------------------------------------- | ------- | -------------------------------------------------------------------------- |
| `GET /api/v1/admin/trip-runs/staff-options` (`listTripRunStaffOptions`) | none    | `200` `{ data: [{ id, name, image }] }` for every staff role; `401`, `403` |

The response shape does not change, so the web client keeps the same types.

## Data and transaction behavior

Not applicable: a read with no data change. The query is the one from M6-01b.

## Authorization behavior

| Role                         | Staff options   | Replace staff (unchanged) |
| ---------------------------- | --------------- | ------------------------- |
| `super_admin`                | yes             | any run                   |
| `operations`                 | yes             | runs they are on          |
| `admin`, `sales`, `accounts` | yes (was `403`) | `403`                     |
| `customer`                   | `403`           | `403`                     |
| guest                        | `401`           | `401`                     |

Uses the existing `trip-runs:read` key (every staff role). No new permission key; `src/auth/permissions.ts` does not change.
Who sees names: these are the same names and pictures every staff role already sees in a run's `staff` field.

## Error behavior

| Case          | Status | Message                            |
| ------------- | ------ | ---------------------------------- |
| Not signed in | `401`  | the standard not-signed-in message |
| Customer      | `403`  | the standard forbidden message     |

## Observability behavior

No new logging. The read logs nothing beyond the standard request log; no names in logs.

## Decisions (owner, December 12th, 2026)

- Web M6-09 Q2 B: the options open to every staff role, so everyone can filter runs by staff. M6-01b merged without it, so it is its own slice.

## Open questions

None.

## Test evidence

Red: 2 of 8 failed in `test/admin-trip-run-staff.e2e-spec.ts`, admin got `403` on the options (route still needed `trip-runs:update`).
Green: lint, format and typecheck clean; unit 84 files, 1105 tests; HTTP 69 files, 693 tests; `openapi:export` changes only the route's summary text.

| AC         | Level | File                                    | Test name                                                               |
| ---------- | ----- | --------------------------------------- | ----------------------------------------------------------------------- |
| AC-1, AC-3 | e2e   | `test/admin-trip-run-staff.e2e-spec.ts` | `each role allowed or forbidden` (options split)                        |
| AC-2       | e2e   | `test/admin-trip-run-staff.e2e-spec.ts` | `AC-7 staff options list active operations` (asked by every staff role) |
| AC-4       | e2e   | `test/admin-trip-run-staff.e2e-spec.ts` | `each role allowed or forbidden` (replace part)                         |
| All        | e2e   | `test/route-permissions.e2e-spec.ts`    | route list unchanged (still guarded)                                    |
