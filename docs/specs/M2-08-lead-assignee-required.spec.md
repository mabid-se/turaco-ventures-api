# M2-08 Lead assignee required after new

Status: implemented
Approved: November 14th, 2026 (owner, in chat: "implement and push both M2-07 and M2-04 … with a new task name")
Repo: api
Related spec: API `M2-04-leads-inbox-endpoints` (changes its `PATCH /admin/leads/:id`), API `M2-07-admin-dashboard-counts` (asked there, decision Q1); web `M2-05-website-leads-inbox` (lead detail page)
Drafted: November 14th, 2026 (first as "Revision 1" of M2-04, then moved to its own task)
Tests: first (unit + HTTP e2e), see Test evidence

## Goal

Make sure every lead that staff have started working on has an owner. Only a `new` lead may be unassigned. `PATCH /admin/leads/:id` refuses any change that would leave a lead in a status after `new` (`in_discussion`, `quoted`, `postponed`, `confirmed`, `no_response`, `not_interested`, `cancelled`, `invalid`) without an assignee.

## Non-goals

- No automatic assignment. The API never assigns the person making the change (decision R1).
- No automatic move back to `new` when someone unassigns a lead (decision R2).
- No database constraint and no migration. Existing rows are not changed.
- No change to the website forms (M1-04): they keep creating unassigned `new` leads. The duplicate check is not affected.
- No change to `GET /admin/leads`, `GET /admin/leads/:id`, `POST /admin/leads/:id/notes`, the DTOs, `openapi.json` or `src/auth/permissions.ts`.
- No M4 work. M4 must follow this rule when it creates leads or moves them to `quoted` (see Assumptions).

## Acceptance criteria

- AC-1 Given an unassigned `new` lead, when a `sales` or `super_admin` user sends `PATCH /admin/leads/:id` with `{ "status": "<any status except new>" }`, then the response is `400` with a field error on `assignedToId` ("Assign this lead before moving it to <status label>", for example "Assign this lead before moving it to In discussion"), the lead is still `new` and unassigned, and no history note is added. This is checked for all eight statuses after `new`.
- AC-2 Given an unassigned `new` lead, when the PATCH sends `{ "status": "in_discussion", "assignedToId": <an active sales user> }`, then the response is `200` and both changes and both history notes are saved (as in M2-04 AC-7). Given a lead that already has an assignee, `{ "status": "quoted" }` alone is `200`.
- AC-3 Given an assigned lead in a status after `new` (for example `in_discussion`), when the PATCH sends `{ "assignedToId": null }`, then the response is `400` with a field error on `assignedToId` ("Only a lead in New can be unassigned") and the assignee stays. Sending `{ "status": "new", "assignedToId": null }` is `200`, because the lead goes back to `new` in the same change.
- AC-4 Given a `new` lead, when the PATCH changes only its assignee (assign, reassign or unassign), then the rules are the same as before (`200`, M2-04 AC-7). Moving an assigned lead back to `new` is `200` and keeps the assignee.
- AC-5 Given an unassigned lead that is already past `new` (for example a row converted from `contacted` by the M2-04 migration), when the PATCH leaves it past `new` and unassigned (for example `{ "status": "confirmed" }`), then it is `400` as in AC-1. Assigning someone in the same PATCH, or moving it back to `new`, is `200`. `GET /admin/leads/:id` still shows such rows unchanged.
- AC-6 Given a refused PATCH, then no `Lead updated` log line is written (nothing changed); the request log line still records the `400`.

## Affected modules

- New `src/leads/lead-assignee.logic.ts` (pure): `checkLeadAssignee({ status, assigneeId, unassignRequested })` returns a field issue or `null`, plus the two messages. A separate file because `leads.logic.ts` is close to the 250-line limit. Unit tested first in `src/leads/lead-assignee.logic.spec.ts`. It reuses `statusLabel` from `leads.logic.ts`.
- `src/leads/leads.service.ts`: `applyUpdate` works out the final status and assignee, then calls the check inside the existing update transaction, after the assignee eligibility check and before any write.
- `test/leads-assignee.e2e-spec.ts` (new file; `test/leads-admin.e2e-spec.ts` is already about 900 lines): tests for AC-1 to AC-6. In `test/leads-admin.e2e-spec.ts`, the existing tests that move an unassigned lead out of `new` (M2-04 AC-6 status changes, the AC-9 role checks and the AC-10 log line) now send an assignee too, or start from an assigned lead, so they keep testing what they tested before.
- Prisma models: `Lead` (read and update, as before). No migration.

## API contract

No new route and no new field. `PATCH /admin/leads/:id` (operationId `updateLead`, `leads:update`) keeps its body and `200` response from M2-04. It gains two `400` cases (see Error behavior). The `400` response is already documented in Swagger, so `openapi.json` does not change.

## Data and transaction behavior

- The rule looks at what the lead would be after the change: the new status (or the current one if no status is sent) and the new assignee (or the current one if `assignedToId` is not sent).
- The check runs inside the existing update transaction from M2-04, after the lead is read and the assignee is checked, and before the `UPDATE` and the history notes. A refused request throws before any write, so the transaction saves nothing.
- No migration and no `CHECK` constraint. A database `CHECK` is a rule the database itself enforces on every row. It would refuse to be added while old rows break it, and it would turn a clear field error into a database error. One pure function in the API is enough.

## Authorization behavior

Unchanged from M2-04. `PATCH /admin/leads/:id` needs `leads:update`: `super_admin` and `sales` are allowed; `operations`, `accounts` and `customer` are `403`; signed out is `401`; deactivated is `401`. The permission check runs before this rule, so a forbidden role always gets `403`, never this `400`.

## Error behavior

All errors use the single error shape `{ statusCode, message, errors }` with `message: "Validation failed"`.

| Status | Field          | Message                                               | When                                                                                                        |
| ------ | -------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| 400    | `assignedToId` | `Assign this lead before moving it to <status label>` | The lead would be past `new` with no assignee, and the PATCH did not send `assignedToId: null` (AC-1, AC-5) |
| 400    | `assignedToId` | `Only a lead in New can be unassigned`                | The PATCH sends `assignedToId: null` and the lead would stay past `new` (AC-3)                              |

If the assignee itself is not allowed (M2-04 AC-7, "Choose an active sales or super admin user"), that error comes first and is the only one returned. The status labels are the ones from M2-04 history notes (New, In discussion, Quoted, Postponed, Confirmed, No response, Not interested, Cancelled, Invalid).

## Observability behavior

- A refused PATCH writes no `Lead updated` line, because nothing changed (AC-6). The request log line (M0-04) still records the method, path, `400` and request id.
- No new log line, no personal data. Successful changes keep the M2-04 line with ids and enum values only.

## Assumptions

- Existing data is not changed. Production has only website leads, all `new` (see M2-04 Migration notes), so in practice no unassigned lead past `new` exists. Any that do are fixed by staff on their next change (AC-5).
- `invalid` needs an assignee too (decision R3), so marking spam means picking someone, usually yourself. The web lead detail page should preselect "me" in the assignee field whenever staff pick a status other than New, so the `400` is rare.
- Later milestones follow the same rule. M4's automatic move to `quoted` when a quotation is created must also assign the lead (for example to the staff member who made the quotation) if it has no assignee, and M4's `POST /admin/leads` must ask for an assignee when the status is not `new`. M4's specs decide the details.

## Decisions (November 14th, 2026)

- Q1 (from M2-07) The owner asked that a lead in `in_discussion` must have an assignee. It changes `PATCH /admin/leads/:id`, so it is its own task (this spec), not part of the dashboard.
- R1 Moving an unassigned lead past `new` is refused with `400`; the API never assigns the person making the change automatically (owner).
- R2 Unassigning a lead that is past `new` is refused with `400`; the lead is not moved back to `new` automatically (owner).
- R3 Every status after `new` needs an assignee: `in_discussion`, `quoted`, `postponed`, `confirmed`, `no_response`, `not_interested`, `cancelled` and `invalid` (owner).

## Test evidence

Plan:

| AC   | Level      | File                                    | Test name                                                                                                        |
| ---- | ---------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| AC-1 | Unit       | `src/leads/lead-assignee.logic.spec.ts` | `checkLeadAssignee refuses every status after new without an assignee and passes new` (table-driven, 9 statuses) |
| AC-3 | Unit       | `src/leads/lead-assignee.logic.spec.ts` | `checkLeadAssignee uses the unassign message when unassigning a lead that stays past new`                        |
| AC-2 | Unit       | `src/leads/lead-assignee.logic.spec.ts` | `checkLeadAssignee passes every status when there is an assignee`                                                |
| AC-1 | HTTP (e2e) | `test/leads-assignee.e2e-spec.ts`       | `M2-08 AC-1 moving an unassigned new lead to any later status is 400 and changes nothing`                        |
| AC-2 | HTTP (e2e) | `test/leads-assignee.e2e-spec.ts`       | `M2-08 AC-2 a later status with an assignee in the same PATCH, or on an assigned lead, is 200`                   |
| AC-3 | HTTP (e2e) | `test/leads-assignee.e2e-spec.ts`       | `M2-08 AC-3 unassigning a lead past new is 400; unassigning while moving it back to new is 200`                  |
| AC-4 | HTTP (e2e) | `test/leads-assignee.e2e-spec.ts`       | `M2-08 AC-4 a new lead can still be assigned and unassigned; moving back to new keeps the assignee`              |
| AC-5 | HTTP (e2e) | `test/leads-assignee.e2e-spec.ts`       | `M2-08 AC-5 an old unassigned lead past new must get an assignee or go back to new`                              |
| AC-6 | HTTP (e2e) | `test/leads-assignee.e2e-spec.ts`       | `M2-08 AC-6 a refused PATCH writes no Lead updated log line`                                                     |

### Red (November 14th, 2026)

- `npx vitest run src/leads/lead-assignee.logic.spec.ts`: `Cannot find module './lead-assignee.logic.js'` (the rule did not exist yet).
- `npx vitest run --config ./vitest.config.e2e.ts test/leads-assignee.e2e-spec.ts`: 4 failed, 2 passed. AC-1, AC-3, AC-5 and AC-6 failed with `expected 400 "Bad Request", got 200 "OK"`; AC-2 and AC-4 passed because they guard behavior that must keep working.
- After the rule was added, 4 existing tests in `test/leads-admin.e2e-spec.ts` (AC-6 any direction, AC-6 same status, AC-9 matrix, AC-10 log line) failed with `expected 200, got 400`, as planned. They now start from an assigned lead (AC-10 assigns before it changes the status).

### Green (November 14th, 2026)

- `npx vitest run src/leads/lead-assignee.logic.spec.ts`: 3 passed.
- `test/leads-assignee.e2e-spec.ts` + `test/leads-admin.e2e-spec.ts` together: 24 passed. `test/leads-admin.e2e-spec.ts` alone on `main` after the merge: 18 passed.
- `npm run lint`, `npm run format:check`, `npm run typecheck`: clean. `openapi.json` unchanged.
- Full `npm run ci:local`: unit 27 files, 514 passed; e2e 231 passed, 2 failed. The 2 failures were M2-04 `AC-7` and `AC-9` in `test/leads-admin.e2e-spec.ts` answering `500` while every test was running about six times slower than usual (about 12 seconds each against the remote test database). Both pass when the file runs on its own. The suspected cause is the 5-second default limit on the `PATCH` database transaction (Prisma's interactive transaction timeout), which this slice does not change; see `docs/PROGRESS.md` (Decisions and known issues).
