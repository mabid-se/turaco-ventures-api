# M6-01b Trip run staff

Status: implemented (approved by the owner and built December 12th, 2026)
Repo: api
Related spec: API `M6-01`, `M6-02` Q1, `M6-05` AC-7; web `M6-01`, `M6-02`, `M6-03`, and the picker web `M6-09-trip-run-staff`
Drafted: December 12th, 2026 (Q1 A to Q7 A answered the same day)
Notes: `docs/specs/M6/m6-01b-trip-run-staff.notes.md`

## Goal

Staff can assign operations people to a trip run. Operations then see and add expenses, and see the trip summary, only on runs they are assigned to, instead of runs they created.

## Non-goals

- No change to who reads payments, reports or the trip run list and detail (Q4 A); no notification when someone is assigned.
- No web screen (the picker is web `M6-09`); no change to the expense edit window or to what accounts, admin and `super_admin` see.

## Acceptance criteria

AC-1 Assign staff
Given Bilal (operations) is on the Hunza run, and Omar is an active operations user
When Bilal sends `[Bilal, Omar]` as the run's staff list
Then both are saved and the run shows `staff` (id, name, picture, `active`), A to Z.

AC-2 Replace the list
Given Bilal and Omar are on the Hunza run
When `[Omar, Sana]` is sent
Then Bilal is removed (kept in the database as removed), Omar stays, Sana is added. An empty list removes everyone.

AC-3 Only active operations staff can be added (Q2 A, Q5 A)
Given Hina is `accounts`, Zain is a deactivated operations user, and one id is unknown
When any of them is added to a run
Then the answer is `400` and the list does not change. A person already on the list who was later deactivated or moved out of operations may stay; `staff` shows them with `active: false`.

AC-4 Only people on the run change its list (Q6 A)
Given Omar (operations) is not on the Hunza run
When he sends any list for it
Then he gets `403`. `super_admin` can change the list of any run.

AC-5 Expenses and summary follow the assignment (Q7 A)
Given Bilal created the Hunza run but is no longer on its staff list, and Omar is
When each lists, adds, opens or edits expenses on it, or reads its summary
Then Omar can (summary without payment figures, M6-05 AC-7); Bilal gets `403`, also for his own expenses inside the edit window.

AC-6 Creator on the list, new and old runs (Q3 A)
Given an operations user creates a run, or runs created by operations users exist before this slice
When the run is saved, or the migration runs
Then the operations creator is on its staff list. A `super_admin` who creates a run is not added.

AC-7 Staff options
Given active operations users and one deactivated one
When operations asks for the people it can assign
Then only active operations users come back (id, name, picture), A to Z, not paged.

AC-8 Filter by staff (Q4 A)
Given runs assigned to Bilal, to Omar and to nobody
When staff list runs with `staff` (`me`, `none` or user ids; several values, include or exclude, as leads `assignee`)
Then only matching runs come back.

## Affected modules

- `src/trip-runs/`: `staff` on rows and detail, the replace route, staff options, the `staff` filter, creator added at create.
- `src/expenses/` and `src/reports/` (trip summary): "assigned" reads the staff list instead of the creator.
- Prisma: new `TripRunStaff` model (migration below). No new permission keys.

## API contract

| Method and path (operation)                                             | Request                                | Responses                                                   |
| ----------------------------------------------------------------------- | -------------------------------------- | ----------------------------------------------------------- |
| `PUT /api/v1/admin/trip-runs/:id/staff` (`replaceTripRunStaff`)         | `{ userIds }`: 0 to 20 unique user ids | `200` the run (as `getTripRun`), `400`, `401`, `403`, `404` |
| `GET /api/v1/admin/trip-runs/staff-options` (`listTripRunStaffOptions`) | none                                   | `200` `{ data: [{ id, name, image }] }`, `401`, `403`       |
| `GET /api/v1/admin/trip-runs` (`listTripRuns`)                          | adds `staff`, `staffMode` (AC-8)       | as today                                                    |

- List rows and detail gain `staff`: `[{ id, name, image, active }]`, A to Z, empty when nobody is assigned. `createdBy` stays but no longer decides access.

## Data and transaction behavior

- Migration `m6_01b_trip_run_staff`: new table `trip_run_staff` (`id`, `trip_run_id`, `user_id`, `added_by_id`, `created_at`, `deleted_at`), one live row per run and person (unique where `deleted_at` is empty). Additive; no existing row changes. It adds a row for each live run whose creator is an `operations` user (AC-6).
- A replace runs in one transaction that locks the run: removed people get `deleted_at` (never hard deleted), new people get a new row. Two saves at the same moment run one after the other; none fails and the last one wins. Expenses added by a removed person stay on the run.

## Authorization behavior

| Role                         | Replace staff                 | Staff options | List filter and `staff` field |
| ---------------------------- | ----------------------------- | ------------- | ----------------------------- |
| `super_admin`                | any run                       | yes           | yes                           |
| `operations`                 | runs they are on (AC-4, Q1 A) | yes           | yes                           |
| `admin`, `sales`, `accounts` | `403`                         | `403`         | yes                           |
| `customer`                   | `403`                         | `403`         | `403`                         |
| guest                        | `401`                         | `401`         | `401`                         |

Uses the existing `trip-runs:update` and `trip-runs:read` keys. Expense and summary access: AC-5.
Changed by M6-01c (December 12th, 2026): staff options are open to every staff role (`trip-runs:read`).

## Error behavior

| Case                                              | Status | Message                                             |
| ------------------------------------------------- | ------ | --------------------------------------------------- |
| Bad id, more than 20 ids, or a repeated id        | `400`  | the standard validation message                     |
| Added person unknown, not operations, or inactive | `400`  | `Only active operations staff can be assigned`      |
| Run missing or archived                           | `404`  | `Trip run not found`                                |
| Operations not on the run (AC-4, AC-5)            | `403`  | `You are not assigned to this trip run` (unchanged) |

## Observability behavior

A replace logs the run id, the actor id and the added and removed user ids at `log` level; no names. No audit log entry (M7-01 covers users, payments, expenses and quotations).

## Decisions (owner, December 12th, 2026)

- Q1 A who assigns (operations, `super_admin`); Q2 A only active operations users; Q3 A creator added, new and old runs (AC-6); Q4 A every staff role still lists every run.
- Q5 A check only people being added (AC-3); Q6 A operations changes only runs it is on (AC-4); Q7 A removed people lose the run's expenses, their own included (AC-5).

## Test evidence

Red: unit 2 failed (`isAssignedToRun` read the creator; `trip-run-staff.logic.js` missing); HTTP 37 failed (no `tripRunStaff` table, no `staff` field, two routes missing from the route list).
Green: lint, format and typecheck clean; unit 84 files, 1105 tests; HTTP 69 files, 693 tests (Prompt C: the concurrent-save test failed first with two `500`s, then passed after the lock); `openapi:export` adds 2 paths and the staff schemas, nothing removed. AC-6 backfill on the local test database: 6 live runs with an operations creator before, 6 live staff rows after, each the run's creator.

| AC                        | Level     | File                                                                                                                | Test name                                                                                              |
| ------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| AC-1 to AC-4, AC-7, roles | e2e, unit | `test/admin-trip-run-staff.e2e-spec.ts`, `src/trip-runs/trip-run-staff.logic.spec.ts`                               | `AC-n ...` per criterion; `two saves at once both succeed`; `each role allowed or forbidden`           |
| AC-5                      | e2e, unit | `test/admin-expenses.e2e-spec.ts`, `test/admin-trip-run-summary.e2e-spec.ts`, `src/expenses/expenses.logic.spec.ts` | `expenses follow the staff list`; `summary follows the staff list`; `assigned means on the staff list` |
| AC-6, AC-8                | e2e       | `test/admin-trip-runs.e2e-spec.ts`                                                                                  | `operations creator is assigned`; `staff filter with me, none and ids`                                 |
