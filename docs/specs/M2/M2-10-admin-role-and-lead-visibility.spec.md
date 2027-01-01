# M2-10 Admin role and lead visibility

Status: implemented
Repo: api
Related spec: API `M2-09-admin-role-requirements-alignment` (the decision and the matrix this slice builds); API `M2-02-roles-guard-and-permissions`, `M2-03-staff-invites-and-deactivation`, `M2-04-leads-inbox-endpoints`, `M2-07-admin-dashboard-counts`, `M2-08-lead-assignee-required` (the code this slice changes); web `M2-03` (guards and menus), web `M2-08` mockup round 3 and web `M2-05` (leads inbox) wait for this slice
Drafted: November 17th, 2026
Approved: November 18th, 2026 (owner)
Implemented: November 18th, 2026
Notes: `docs/specs/M2/m2-10-admin-role-and-lead-visibility.notes.md` (owner Q&A)
Revision 1 (owner, November 18th, 2026, review fixes): `admin` reads expenses only (`expenses:update` and `expenses:delete` had wrongly included `admin`); the AC-11 unassign is one statement that only touches leads still assigned to the person; the role in the AC-11 note is a label (`Operations`, `Accounts`); the request id decorator moves to `src/common/http/`; the dashboard reuses the lead scope helper; `docs/reference/database.md` records `admin` as built. See "Revision 1 evidence" under Test evidence.
Tests: first (unit + HTTP e2e), see Test evidence

## Goal

Build decision 32 (owner, November 16th, 2026). Add a sixth role, `admin`: an office manager who sees and assigns every lead but cannot manage staff. Limit `sales` to the leads assigned to them, stop `sales` from changing an assignee, and remove lead access from `operations` and `accounts`. The dashboard's lead count follows the same rule, so a sales user sees only their own new leads.

## Non-goals

- No `POST /admin/leads` (staff "add lead", with Q4 auto-assignment to the sales creator): M4-01.
- No `GET /admin/staff/options` (the assignee picker): M4-01.
- No quotation scoping in code. Quotations do not exist yet. This slice only adds `admin` to the `quotations:*` keys; M4 applies "quotations follow their lead" for `sales`.
- No new endpoints for the other features `admin` can read (booking requests, trip runs, expenses, payments, reports, audit log). This slice only adds `admin` to their permission keys, so those routes allow `admin` when they are built.
- No automatic re-assignment to someone else when a person leaves (AC-11 only unassigns; an admin picks the new assignee). Reactivating a person or changing their role back does not give their old leads back.
- No change to the rules for `customer`, or to the content and vendor rights of `operations` and `accounts`.

## Acceptance criteria

AC-1 The admin role exists and only the super admin grants it
Given the migration has run
When a `super_admin` invites someone with `role: "admin"` (`POST /admin/staff/invites`), or changes a staff member's role to `admin` (`PATCH /admin/staff/:id`)
Then the answer is `201` / `200` with `role: "admin"`, the accepted invite creates an `admin` user, `GET /admin/staff?role=admin` lists them, and `GET /me` for that user returns `role: "admin"`.

AC-2 An admin cannot manage staff
Given a signed-in `admin`
When they call `GET /admin/staff`, `POST /admin/staff/invites`, `GET /admin/staff/invites`, `DELETE /admin/staff/invites/:id` or `PATCH /admin/staff/:id`
Then each answers `403` with `You do not have permission to do this`, and nothing changes.

AC-3 The permission matrix has the admin column
Given `src/auth/permissions.ts`
When the unit test checks every (role, key) cell against the section 7 table in this spec's Authorization behavior
Then every cell matches. In particular `admin` holds the lead keys, `leads:assign`, `leads:read:all`, the `quotations:*` keys and `audit-log:read`. It does not hold `staff:*`, `rates:cost-price`, `vendor-bank-accounts:*` or any `content:`/`vendors:` write key. `operations` and `accounts` hold no `leads:*` key.

AC-4 Super admin and admin see and manage every lead
Given leads assigned to a sales user, to another sales user and to nobody
When a `super_admin` or an `admin` lists leads, opens any of them, changes a status or assignee, or adds a note
Then the list returns all of them (with the same filters as today), the detail is `200`, the change is `200` with its history notes, and the note is `201`.

AC-5 Sales lists only the leads assigned to them
Given leads assigned to sales user A, to sales user B, and unassigned leads
When A calls `GET /admin/leads`, with or without filters
Then `data` and `meta.total` contain only A's leads. `assignee=none` and `assignee=<B's id>` return an empty page (`total: 0`), not an error. `assignee=me` returns A's leads.

AC-6 Sales gets 404 for a lead outside their scope
Given a lead assigned to sales user B, and an unassigned lead
When sales user A calls `GET /admin/leads/:id`, `PATCH /admin/leads/:id` with a status, or `POST /admin/leads/:id/notes` on either lead
Then each answers `404` with `Lead not found` (the same answer as for an id that does not exist), and nothing changes: no status change and no note.

AC-7 Sales cannot change an assignee
Given a lead assigned to sales user A
When A sends `PATCH /admin/leads/:id` with an `assignedToId` field (another user's id, their own id, or `null`), with or without `status`
Then the answer is `403` with `You do not have permission to change who a lead is assigned to`, and neither the status nor the assignee changes and no history note is written. A status-only change on the same lead answers `200` as today, and the M2-08 rule still applies.

AC-8 Operations and accounts have no lead access
Given a signed-in `operations` or `accounts` user
When they call any of the four lead routes
Then each answers `403` with `You do not have permission to do this`.

AC-9 Admins can be assignees
Given an active `admin` user
When a `super_admin` or an `admin` sets `assignedToId` to that user
Then the answer is `200`, and the history note names them. Assigning an `operations`, `accounts`, `customer`, inactive or unknown user is still `400` on `assignedToId`, now with the message `Choose an active sales, admin or super admin user`.

AC-10 Dashboard lead count per person
Given new leads assigned to sales user A, to sales user B, and unassigned
When each staff role calls `GET /admin/dashboard`
Then `newLeads` is the count of every `new` lead for `super_admin` and `admin`, only the `new` leads assigned to the caller for `sales`, and `0` for `operations` and `accounts` (they have no lead access). `openQuotations` and `upcomingTripRuns` stay `0` for everyone until M4 and M6.

AC-11 Leads are unassigned when their assignee can no longer hold them (owner, November 18th, 2026)
Given sales user A has assigned leads, some open (`new`, `in_discussion`, `quoted`, `postponed`, `no_response`) and some closed (`confirmed`, `not_interested`, `cancelled`, `invalid`)
When a `super_admin` deactivates A (`PATCH /admin/staff/:id` with `isActive: false`), or changes A's role to one that cannot be assigned leads (`operations` or `accounts`)
Then in the same transaction as the staff change, each open lead (not soft-deleted) gets `assignedToId = null` and one history note `Unassigned from <A's name> (deactivated)` or `Unassigned from <A's name> (role changed to <Role label>)` (`Operations` or `Accounts`), written by the super admin. Archived (soft-deleted) leads are left alone. The leads then show under `assignee=none` for admins. Closed leads keep A as assignee and get no note. An unassigned lead past `new` cannot change status until someone is assigned (the M2-08 check, unchanged). A role change that keeps A assignable (`sales` to `admin`, `admin` to `sales`) unassigns nothing. If the staff change is refused (`409`, for example a self-change), no lead changes.

## Affected modules

Plan, because this slice touches more than one module:

1. `prisma/`: one migration adding `admin` to the `user_role` enum.
2. `src/auth/permissions.ts` (+ `permissions.spec.ts`): `admin` in `ROLES` and `STAFF_ROLES`, the matrix changes, two new keys.
3. `src/leads/`: list where-clause scope, detail/update/note scope, assignee-change refusal, assignee message.
4. `src/dashboard/`: the per-person new-leads count.
5. `src/staff/`: `staff.service.ts` unassigns the person's leads inside the existing staff-change transaction (AC-11), with a pure helper in `staff.logic.ts` that answers "does this change remove lead eligibility?" (deactivated, or the new role lacks `leads:update`). Its DTOs already use `STAFF_ROLES`, so `admin` appears in their enums and lists automatically.
6. Revision 1: `src/common/http/request-id.decorator.ts` (moved from `src/profile/`, which now imports it from there, as does the leads controller); `docs/reference/database.md` (`admin` built, not planned).
7. `openapi.json`: exported again.

Details:

- Prisma: enum `UserRole` gains `admin`. Migration name `m2_10_admin_role`. No table, column, index or data change.
- `src/auth/permissions.ts`: `ROLES = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer']`; `STAFF_ROLES` adds `admin` after `super_admin`. Every key changes as in the Authorization behavior table. New keys:
  - `leads:read:all`: whoever holds it sees every lead. Whoever has `leads:read` without it sees only the leads assigned to them. This keeps role names out of the leads service (the rule "permissions live only in `permissions.ts`").
  - `leads:assign`: may send `assignedToId`.
- `src/auth/auth.ts`: no change. Better Auth's `role` field already reads `ROLES`.
- `src/leads/`: `leads.service.ts`, `lead-filters.ts`, `leads.logic.ts` (`ASSIGNEE_INELIGIBLE_MESSAGE`, a new `ASSIGN_NOT_ALLOWED_MESSAGE`, and a pure `leadScope(user)` helper returning "all" or "assigned to <id>"), `admin-leads.controller.ts` (`findOne` now receives the session user; Swagger 403 descriptions). `checkAssignee` already asks `hasPermission(role, 'leads:update')`, so `admin` becomes eligible and `operations`/`accounts` stay ineligible with no extra code.
- `src/dashboard/`: `dashboard.service.ts` (`getCounts(user)`) and `admin-dashboard.controller.ts` (passes `@CurrentUser()`). The controller comment "the same numbers for every staff role" is updated.
- `src/profile/`, `src/staff/` DTOs: no edit; their Swagger enums come from `ROLES`/`STAFF_ROLES`.
- Tests: `src/auth/permissions.spec.ts`, `src/leads/leads.logic.spec.ts`, `test/leads-admin.e2e-spec.ts`, `test/leads-assignee.e2e-spec.ts`, `test/admin-dashboard.e2e-spec.ts`, `test/staff-admin.e2e-spec.ts`, `test/staff-invites.e2e-spec.ts`. The shared helper `signInAs(app, 'admin')` works unchanged because it takes any `Role`.

## API contract

No new routes, no new request fields. Changed behavior and schema:

| Method | Path                                   | operationId         | Change                                                                                                                                                                               |
| ------ | -------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/api/v1/admin/leads`                  | `listLeads`         | `super_admin`, `admin`: every lead. `sales`: only leads assigned to them; the scope is combined with every filter (AND). `operations`, `accounts`: `403`. Same query and page shape. |
| GET    | `/api/v1/admin/leads/:id`              | `getLead`           | `sales`: `404` unless the lead is assigned to them. `operations`, `accounts`: `403`.                                                                                                 |
| PATCH  | `/api/v1/admin/leads/:id`              | `updateLead`        | `sales`: `404` outside their scope; `403` when the body has `assignedToId`. Assignees may now be `admin`. `operations`, `accounts`: `403` (already true).                            |
| POST   | `/api/v1/admin/leads/:id/notes`        | `createLeadNote`    | `sales`: `404` outside their scope. `operations`, `accounts`: `403` (already true).                                                                                                  |
| GET    | `/api/v1/admin/dashboard`              | `getAdminDashboard` | `newLeads` per person (AC-10). `admin` allowed. Same response shape.                                                                                                                 |
| GET    | `/api/v1/me`                           | `getMe`             | `role` enum gains `admin`.                                                                                                                                                           |
| all    | `/api/v1/admin/staff*`, staff invites  | (unchanged ids)     | `role` enums in request and response DTOs and the `role` list filter gain `admin`. Still `super_admin` only.                                                                         |
| GET    | `/api/v1/public/staff-invites/:token*` | (unchanged ids)     | `role` enum in the responses gains `admin`.                                                                                                                                          |

Swagger: every lead route already documents `403` through `@RequirePermission`. `updateLead`'s `403` description adds "or a sales user sending `assignedToId`". `npm run openapi:export` then shows `admin` in each role enum. The web regenerates its client from it.

## Data and transaction behavior

- Migration `m2_10_admin_role`: `ALTER TYPE "user_role" ADD VALUE 'admin';`. In plain words: the database's list of allowed role names gets one more name. No existing row changes, nothing is deleted, and the migration cannot fail on existing data. Postgres cannot remove an enum value later without recreating the type, so dropping `admin` again would need a bigger migration.
- Prisma regenerates the client, so `UserRole` in TypeScript gains `'admin'`.
- Scope is applied inside the queries, not after them. The list adds `assignedToId = <caller>` to the same `where` used for `count` and `findMany` (one read transaction as today), so `meta.total` never counts leads a sales user cannot see. Detail, update and note look up the lead with `{ id, deletedAt: null, assignedToId: <caller> }` for sales. A lead outside scope is simply "not found".
- The update stays one transaction (change and history notes together, M2-08 check inside). The assignee-change refusal happens before the transaction, so a refused request writes nothing.
- Dashboard: one `count` with `{ status: 'new', deletedAt: null }` plus `assignedToId = <caller>` for sales. No count at all for roles without `leads:read`.
- Staff change (AC-11): inside the existing `PATCH /admin/staff/:id` transaction, after the staff checks pass, the service unassigns the person's open, not soft-deleted leads in one `updateManyAndReturn` whose `where` is "still assigned to this person, open, not archived", and writes one history note per returned lead with `createMany`. In plain words: finding and changing the leads is one database statement, so a lead that an admin reassigns at the same moment is never wiped, and notes are written only for leads that really changed (Revision 1; it was a find followed by an update by id). Deactivation, sessions removed, leads unassigned and notes are all saved together or not at all. Uses the existing index on `lead.assigned_to_id`; no new index.

## Authorization behavior

All routes stay behind the session guard and `@RequirePermission`. Roles appear only in `permissions.ts`. Keys after this slice (changes in bold):

| Key                                       | super_admin | admin   | sales                | operations | accounts | customer |
| ----------------------------------------- | ----------- | ------- | -------------------- | ---------- | -------- | -------- |
| `staff:*`                                 | yes         | -       | -                    | -          | -        | -        |
| `content:read`, `vendors:read`            | yes         | **yes** | yes                  | yes        | yes      | -        |
| `content:*`, `vendors:*` writes           | yes         | -       | -                    | yes        | -        | -        |
| `vendor-bank-accounts:read`               | yes         | -       | -                    | yes        | yes      | -        |
| `vendor-bank-accounts:update`             | yes         | -       | -                    | -          | yes      | -        |
| `rates:cost-price`                        | yes         | -       | -                    | -          | -        | -        |
| `leads:read`                              | yes         | **yes** | yes (own, see below) | **-**      | **-**    | -        |
| `leads:create`, `:update`, `:delete`      | yes         | **yes** | yes (own)            | -          | -        | -        |
| **`leads:read:all`** (new)                | **yes**     | **yes** | -                    | -          | -        | -        |
| **`leads:assign`** (new)                  | **yes**     | **yes** | -                    | -          | -        | -        |
| `quotations:read`                         | yes         | **yes** | yes                  | yes        | yes      | -        |
| `quotations:create`, `:update`, `:delete` | yes         | **yes** | yes                  | -          | -        | -        |
| `quotations:read:own`                     | -           | -       | -                    | -          | -        | yes      |
| `booking-requests:read`                   | yes         | **yes** | yes                  | yes        | yes      | -        |
| `booking-requests:create`, `:update`      | yes         | **yes** | yes                  | yes        | -        | -        |
| `booking-requests:delete`                 | yes         | -       | -                    | -          | -        | -        |
| `reviews:read`, `reviews:update`          | yes         | **yes** | yes                  | read only  | -        | -        |
| `reviews:create`, `reviews:delete`        | yes         | -       | -                    | -          | -        | -        |
| `trip-runs:read`                          | yes         | **yes** | yes                  | yes        | yes      | -        |
| `trip-runs:*` writes                      | yes         | -       | -                    | yes        | -        | -        |
| `expenses:read`                           | yes         | **yes** | -                    | own only   | yes      | -        |
| `expenses:create`                         | yes         | -       | -                    | yes        | yes      | -        |
| `expenses:update`, `:delete`              | yes         | -       | -                    | own update | yes      | -        |
| `payments:read`                           | yes         | **yes** | yes                  | -          | yes      | own      |
| `payments:*` writes                       | yes         | -       | -                    | -          | yes      | -        |
| `reports:read`                            | yes         | **yes** | -                    | -          | yes      | -        |
| `reports:read:trip`                       | yes         | **yes** | -                    | yes        | yes      | -        |
| `audit-log:read`                          | yes         | **yes** | -                    | -          | -        | -        |
| `profile:*:own`                           | yes         | **yes** | yes                  | yes        | yes      | yes      |
| `dashboard:read`                          | yes         | **yes** | yes                  | yes        | yes      | -        |

The `:own` keys for customers and operations are unchanged; the table shows them in words.

Rules:

- **Who grants `admin`:** only `super_admin`, through an invite or a role change (`staff:*` stays `super_admin` only). An admin cannot invite, promote or deactivate anyone, including themselves. The existing rules stay: nobody changes their own role, and there is always one active super admin.
- **Lead scope:** a caller with `leads:read:all` sees every lead. A caller with `leads:read` but not `leads:read:all` (today only `sales`) sees a lead only while `assignedToId` is their own id. The id comes from the session, never from the request.
- **Assigning:** only a caller with `leads:assign` may send `assignedToId`. Eligible assignees are active users holding `leads:update`: `super_admin`, `admin`, `sales`.
- **Allowed and forbidden test per role:** every lead route and the dashboard get one case for each of the six roles (AC-4 to AC-8, AC-10). The staff routes get the `admin` forbidden case (AC-2). `customer` stays `403` on every `/admin/*` route.

## Error behavior

All errors use the standard error shape from section 8.

| Case                                                        | Status | Message                                                                                                                  |
| ----------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------ |
| Not signed in                                               | 401    | unchanged                                                                                                                |
| `operations`, `accounts`, `customer` on a lead route        | 403    | `You do not have permission to do this` (guard)                                                                          |
| `admin` (or any non-`super_admin`) on a staff route         | 403    | `You do not have permission to do this` (guard)                                                                          |
| `sales` sends `assignedToId` (any value, including `null`)  | 403    | `You do not have permission to change who a lead is assigned to`                                                         |
| `sales` opens, changes or notes a lead not assigned to them | 404    | `Lead not found`                                                                                                         |
| Assignee is not an active `sales`, `admin` or `super_admin` | 400    | `Validation failed`, `errors: [{ field: "assignedToId", message: "Choose an active sales, admin or super admin user" }]` |
| M2-08 rules (assignee required past `new`)                  | 400    | unchanged                                                                                                                |

Order of checks on `PATCH /admin/leads/:id` for `sales`: the `assignedToId` refusal (`403`) comes first and reads no lead, so it reveals nothing about whether the lead exists. Then the scope check (`404`), then validation and M2-08 (`400`). In plain words: why `404` and not `403` for someone else's lead? A `403` would tell the sales user "this lead exists, you just can't see it". A `404` gives the same answer as a lead that does not exist.

## Observability behavior

- The existing info lines stay (`Lead updated leadId=... by=...`, `Lead note added ...`, `Staff updated userId=... role=a->b ...`). A promotion to `admin` shows up as `role=sales->admin` in the staff line, which also gains `leadsUnassigned=<count>` (AC-11).
- New warn line when `sales` is refused an assignee change: `Lead assign refused leadId=<id> by=<userId>` plus the request id. No names, phones or emails.
- `404`s from scope are not logged as warnings. They are normal "not found" answers and already appear in the request log with the request id.
- No audit table yet (M7).

## Assumptions

- `admin` sits second in `ROLES` and `STAFF_ROLES` (after `super_admin`), so enums and lists read from most to least powerful. Order has no effect on behavior.
- A sales user who is unassigned from a lead loses access to it on their next request, including its notes. This is the intended "only while assigned" rule.
- The web hides the leads menu and the new-leads tile for `operations` and `accounts`; the API answers `403` and `0` regardless.
- `leads:delete` and `leads:create` get `admin` now for the matrix test, though no route uses them until M4.

## Dependencies

- No new npm dependencies.
- The test database needs the new migration (`npm run db:migrate:test`, already part of the e2e setup).
- After merge the web syncs `openapi.json`; its M2-03 guards and menus need `admin` in the `role` enum of `GET /me`.

## Migration notes

- Name: `m2_10_admin_role`, created with `npx prisma migrate dev --name m2_10_admin_role`.
- Impact: additive only. One enum value is added; no table, column or row changes. Safe on Neon production with `prisma migrate deploy`. Rolling back would need a new migration that recreates the enum (Postgres cannot drop an enum value), so treat it as permanent.

## Open questions

None. All answered on November 18th, 2026 (see Decisions).

## Decisions (owner, November 18th, 2026)

- Q1 Dashboard for `operations` and `accounts`: `newLeads` is `0` (AC-10). Same response shape; the web hides the tile.
- Q2 Sales and `assignedToId`: any `assignedToId` field from `sales` is `403`, even their own id (AC-7). One simple rule, checked before any database read.
- Q3 Leads of a deactivated person, or of a person moved to a role that cannot hold leads, are unassigned automatically in the same request (AC-11). Built in this slice.
- Q4 Only open leads are unassigned (`new`, `in_discussion`, `quoted`, `postponed`, `no_response`). Closed leads (`confirmed`, `not_interested`, `cancelled`, `invalid`) keep the person who handled them, for later sales reports. This is a deliberate exception to M2-08: an unassigned lead past `new` waits under "Unassigned" until an admin assigns it. The open and closed lists live as constants in `leads.logic.ts`.

## Test evidence

Red (before the code, real output):

- Unit, the three pure files: `Test Files 3 failed (3)`, `Tests 12 failed | 318 passed (330)`. Failures were the missing matrix keys (`leads:read:all`, `leads:assign`), the missing `leadScope` / `OPEN_LEAD_STATUSES` / `CLOSED_LEAD_STATUSES` / `losesLeadEligibility` / `unassignNoteText` exports, and the old assignee message.
- e2e `test/leads-assignee.e2e-spec.ts`: `1 failed | 6 passed`, `AC-7 ... expected 403 "Forbidden", got 200 "OK"` (the assignee refusal did not exist yet).

Green (after the code):

- Unit: 34 files, 656 tests passing.
- e2e: 25 files, 299 tests. The full run reported `295 passed | 4 failed`, and all four were timeouts in two untouched files (`global-platform`, `public-hotels-vehicles`) against the remote Neon test database; both files passed in isolation (`27 passed`). Every M2-10 test passed.
- `npm run lint`, `npm run typecheck`, `npm run format:check` clean; `npm run openapi:export` regenerated `openapi.json` with `admin` in every role enum and the new `updateLead` 403 description.

| AC    | Level | File                                               | Test name                                                                                    |
| ----- | ----- | -------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| AC-1  | e2e   | `test/staff-invites.e2e-spec.ts`                   | `AC-1 super admin invites an admin and the accepted invite creates an admin user`            |
| AC-1  | e2e   | `test/staff-admin.e2e-spec.ts`                     | `AC-1 super admin changes a role to admin; the staff list filters by admin; /me shows admin` |
| AC-2  | e2e   | `test/staff-admin.e2e-spec.ts`                     | `AC-2 an admin gets 403 on every staff and invite route`                                     |
| AC-3  | unit  | `src/auth/permissions.spec.ts`                     | `every role and key matches the section 7 matrix` (expected table gains `admin`)             |
| AC-3  | unit  | `src/leads/leads.logic.spec.ts`                    | `leadScope returns all for leads:read:all and assigned-to-self otherwise`                    |
| AC-4  | e2e   | `test/leads-admin.e2e-spec.ts`                     | `AC-4 super admin and admin list, open, change, assign and note any lead`                    |
| AC-5  | e2e   | `test/leads-admin.e2e-spec.ts`                     | `AC-5 sales lists only their assigned leads, combined with filters and total`                |
| AC-6  | e2e   | `test/leads-admin.e2e-spec.ts`                     | `AC-6 sales gets 404 on detail, status change and note for a lead not assigned to them`      |
| AC-7  | e2e   | `test/leads-assignee.e2e-spec.ts`                  | `AC-7 sales gets 403 for any assignedToId and nothing changes; status-only still works`      |
| AC-8  | e2e   | `test/leads-admin.e2e-spec.ts`                     | `AC-8 each of the six roles is allowed or forbidden on the four lead routes`                 |
| AC-9  | unit  | `src/leads/leads.logic.spec.ts`                    | `checkAssignee accepts an active admin and refuses operations and accounts`                  |
| AC-9  | e2e   | `test/leads-admin.e2e-spec.ts`                     | `AC-9 an admin can be assigned; ineligible users get the new message`                        |
| AC-10 | e2e   | `test/admin-dashboard.e2e-spec.ts`                 | `AC-10 newLeads per role: all for super admin and admin, own for sales, 0 for ops/accounts`  |
| AC-11 | unit  | `src/staff/staff.logic.spec.ts`                    | `losesLeadEligibility is true for deactivation and for a move to operations or accounts`     |
| AC-11 | e2e   | `test/staff-admin.e2e-spec.ts`                     | `AC-11 deactivating or re-roling a sales user unassigns their leads with a history note`     |
| all   | e2e   | `test/swagger-openapi.e2e-spec.ts` (existing test) | `openapi.json` matches the code after `npm run openapi:export` (`admin` in each role enum)   |

Revision 1 evidence (November 18th, 2026, review fixes):

| Gap                                                     | Test first                                                                                                                                 | Red (real output)                                                                                     | Fix                                                                                                                          |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `admin` could update and delete expenses (spec: R only) | `src/auth/permissions.spec.ts`: expected `expenses:update` and `expenses:delete` back to `super_admin`, `accounts`                         | `× ... 'admin' / 'expenses:update'`, `× ... 'admin' / 'expenses:delete'`: `expected true to be false` | `src/auth/permissions.ts`: both keys use `FINANCE_WRITE`                                                                     |
| Role in the AC-11 note was the raw value                | `src/staff/staff.logic.spec.ts` (`Operations`, `Accounts`); `test/staff-admin.e2e-spec.ts` AC-11 (`Accounts`)                              | unit: `Received: "... (role changed to operations)"`; e2e: `+ "... (role changed to accounts)"`       | `src/staff/staff.logic.ts`: `ROLE_LABELS` used by `unassignNoteText`                                                         |
| Archived open lead not covered by AC-11                 | `test/staff-admin.e2e-spec.ts` AC-11: an archived `quoted` lead keeps its assignee and gets no note                                        | Not red: the code already filtered `deletedAt: null`; this is a coverage test                         | None                                                                                                                         |
| Find-then-update race in the AC-11 unassign             | No deterministic test: the race needs a second request between two statements of one transaction; the AC-11 e2e keeps the behavior covered | n/a                                                                                                   | `src/staff/staff.service.ts`: one `updateManyAndReturn` filtered by "still assigned to this person", notes per returned lead |
| Request id decorator lived in `src/profile/`            | Existing tests (`profile`, `leads-assignee` log lines)                                                                                     | n/a (move only)                                                                                       | Moved to `src/common/http/request-id.decorator.ts`; both controllers import it from there                                    |
| Dashboard repeated the scope condition                  | Existing `test/admin-dashboard.e2e-spec.ts`                                                                                                | n/a (refactor)                                                                                        | `src/dashboard/dashboard.service.ts` uses `leadScopeWhere(leadScope(user))`                                                  |
| `docs/reference/database.md` said "planned"             | n/a (docs)                                                                                                                                 | n/a                                                                                                   | Now "built" with the migration name and the six values                                                                       |

Green after the fixes: unit 34 files, 656 tests passing; e2e for the 9 affected files (`staff-admin`, `staff-invites`, `leads-admin`, `leads-assignee`, `admin-dashboard`, `profile`, `roles-guard`, `route-permissions`, `swagger-openapi`) 99 of 99 passing; `npm run lint`, `npm run typecheck`, `npm run format:check` clean; `npm run openapi:export` produces no change to `openapi.json` (no contract change). The full e2e suite was not rerun.
