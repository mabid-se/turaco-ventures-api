# M2-13 Leads inbox support

Status: implemented
Repo: api
Related spec: API `M2-04-leads-inbox-endpoints`, `M2-10-admin-role-and-lead-visibility` (the code this slice extends); web `M2-08` round 3 review (where the needs come from) and web `M2-05-website-leads-inbox` (waits for this slice)
Drafted: November 27th, 2026
Approved: November 27th, 2026 (owner)
Implemented: November 28th, 2026
Notes: `docs/specs/M2/m2-13-leads-inbox-support.notes.md` (owner Q&A)
Tests: first (unit + HTTP e2e), see Test evidence

## Goal

Give the web's leads inbox what the owner's round 3 review asked for (decision 35): a lead number on every lead, sorting, include and exclude filters, search by lead number, the travel end date on list rows, and a staff list for the assignee picker.

## Non-goals

- No lead number on the public quote or contact form answer, emails or WhatsApp text (staff only for now).
- No sort by status, assignee or source (see Q4), and no export.
- No multi-value or exclude filters on `GET /admin/staff` (that is `M2-14`), and no photo on staff options (`image` comes with `M2-14`).
- No change to lead scope (M2-10): `sales` still sees only their own leads, whatever the filters.
- No change to quotation numbers (`QT-YYYY-####`, M4).

## Acceptance criteria

AC-1 Every new lead gets a lead number
Given a visitor sends the quote or contact form
When the lead is saved
Then it gets `leadNumber` `TV` + year and month received in Pakistan time (`YYMM`) + `.` + a serial, for example `TV 2611.58`. The serial restarts at 1 each month (Q1): a lead received 12:30 AM on December 1st (Pakistan), the month's first, is `TV 2612.1`.

AC-2 Lead numbers are unique and never reused
Given two forms are sent at the same moment, or a lead is later archived (soft-deleted)
When numbers are given out
Then the two leads get different numbers, and an archived lead keeps its number; no later lead gets it.

AC-3 Existing leads get a number
Given leads saved before this slice, archived ones included
When the migration runs
Then each gets a number by its received time (oldest first, by `createdAt` then `id`), with the same rule as AC-1.

AC-4 The number and end date are shown
Given a lead with a travel start and end date
When staff call `GET /admin/leads` or `GET /admin/leads/:id`
Then list rows and the detail carry `leadNumber`, and list rows also carry `travelEndDate` (`2026-12-08` or `null`).

AC-5 Search by lead number
Given the lead `TV 2611.58`
When staff search `q=TV 2611.58`, `q=tv2611.58` or `q=2611.58` (any case, with or without the space)
Then the lead is found. `q=2611` finds the November 2026 leads. Name, email and phone search work as today.

AC-6 Several values per filter
Given leads from `website`, `whatsapp` and `call`
When staff send `source=website&source=whatsapp` (likewise `requestType`, `status`, `assignee` with `me`, `none` and user ids mixed)
Then leads matching any of the values are returned, combined with the other filters (AND) and the caller's scope.

AC-7 Exclude form for every filter
Given the same leads
When staff add `sourceMode=exclude` (likewise `statusMode`, `requestTypeMode`, `assigneeMode`)
Then leads matching none of the values are returned. `assignee=<A>&assigneeMode=exclude` keeps unassigned leads; `assignee=none&assigneeMode=exclude` returns only assigned leads.

AC-8 Sorting
Given several leads
When staff send `sort` (`received_on`, `name`, `travel_dates`) with `order` (`asc` or `desc`)
Then rows come in that order; leads without travel dates come last in either order; ties go newest received first. No `sort` keeps today's order (newest received first).

AC-9 Bad query values are refused
Given a list request
When a filter value, `sort`, `order` or a `…Mode` value is not one of the allowed words (or `assignee` is not `me`, `none` or a user id)
Then the answer is `400` naming the field, as Error behavior.

AC-10 Staff options for the assignee picker
Given active and deactivated users of every role
When a `super_admin` or `admin` calls `GET /admin/staff/options`
Then they get every active `super_admin`, `admin` and `sales` user (`id`, `name`, `role`), A to Z by name, no paging. `sales`, `operations`, `accounts` and `customer` get `403`.

AC-11 Notes say whether they are history or staff notes
Given a lead with a typed note and an automatic one (status or assignee change, the M2-10 unassign on leaving, or the duplicate-request note)
When staff open `GET /admin/leads/:id`, or add a note
Then each note has `kind`: `history` for the automatic ones, `staff` for typed ones. Existing notes get it in the migration, by their fixed opening words.

## Affected modules

- `prisma/`: one migration (lead number, counter table, note kind, backfills).
- `src/leads/`: list query DTO, filters, sort, `q`, list row, detail and note DTOs, history notes marked `history`.
- `src/public/leads/`: the number is given out when a lead is created.
- `src/staff/`: the new options route; the M2-10 unassign notes marked `history`.
- `test/factories/public-content.factory.ts`: leads made in tests get a number.
- `openapi.json`: exported again.

## API contract

| Method and path                      | Request                                                                                                                                                                         | Responses                                                                |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| GET `/api/v1/admin/leads`            | today's query, plus repeated `source`, `requestType`, `assignee`; `statusMode`, `sourceMode`, `requestTypeMode`, `assigneeMode` (`include` default, `exclude`); `sort`, `order` | 200 page as today; rows add `leadNumber`, `travelEndDate`; 400, 401, 403 |
| GET `/api/v1/admin/leads/:id`        | unchanged                                                                                                                                                                       | 200 adds `leadNumber`, notes add `kind`; 401, 403, 404                   |
| POST `/api/v1/admin/leads/:id/notes` | unchanged                                                                                                                                                                       | 201 note adds `kind: "staff"`                                            |
| GET `/api/v1/admin/staff/options`    | none (operationId `listStaffOptions`)                                                                                                                                           | 200 `{ data: [{ id, name, role }] }`; 401, 403                           |

A `…Mode` with no values for its filter is ignored. Repeated parameters (`?source=a&source=b`) are the multi-value style for every staff list from now on (decision 35).

## Data and transaction behavior

- Migration `m2_13_lead_number_and_note_kind`: adds `lead.lead_number` (text, unique, required) and a small counter table (one row per serial period, holding the last serial used). Existing leads are numbered inside the migration (AC-3), then the column becomes required. It also adds `lead_note.kind` (`history` or `staff`, default `staff`); notes starting `Status changed from`, `Assigned to`, `Reassigned from` or `Unassigned from` or `The customer sent the same request again on` become `history`.
- Giving out a number and saving the lead are one transaction. The counter is raised in one database statement, so two forms at once can never get the same serial (AC-2). In plain words: the database queues the two requests on the counter row.
- The list sort and filters run in the same `count` and page query as today, so `meta.total` matches the rows.

## Authorization behavior

| Route                      | super_admin | admin | sales                  | operations, accounts, customer |
| -------------------------- | ----------- | ----- | ---------------------- | ------------------------------ |
| `GET /admin/leads`, `/:id` | all leads   | all   | own leads only (M2-10) | 403                            |
| `GET /admin/staff/options` | yes         | yes   | 403                    | 403                            |

Staff options uses the existing `leads:assign` key (the people who assign). No new key; `GET /admin/staff` stays `super_admin` only.

## Error behavior

| Case                                                                        | Status | Message                                              |
| --------------------------------------------------------------------------- | ------ | ---------------------------------------------------- |
| Unknown `source`, `requestType`, `status`, `sort`, `order` or `…Mode` value | 400    | `Validation failed`, `errors` names the field        |
| `assignee` not `me`, `none` or a user id                                    | 400    | `assignee must be me, none or a user id` (unchanged) |
| Role not allowed (AC-10, M2-10)                                             | 403    | `You do not have permission to do this`              |

## Observability behavior

- New info line when a website lead is saved: `Lead created leadId=<id> leadNumber=TV 2611.58` (no personal data).
- No new log lines for lists or staff options; the request log already records them with the request id.

## Assumptions

- The month in the number is the Pakistan month (UTC+5), like the existing "received on" date filters.
- The serial has no leading zeros (`TV 2611.7`, not `TV 2611.0007`), as in the owner's example.

## Migration notes

- Name `m2_13_lead_number_and_note_kind`. Additive: two columns and one table; every lead gets a number and every note a kind; nothing is deleted. Safe with `prisma migrate deploy`.

## Implementation notes

- Migration `20261126200000_m2_13_lead_number_and_note_kind` was written from `prisma migrate diff`, because `migrate dev` stops to ask about the new required column; the backfill runs before the column becomes required.
- A duplicate request uses no number: the counter is only raised when a lead is saved (AC-11 test).
- `order` defaults to `desc` for `received_on` and `asc` for `name` and `travel_dates`.
- Staff options and the assignee check read the same rule: active users whose role holds `leads:update`.

## Decisions (owner, November 27th, 2026)

- Q1 A: the serial restarts at 1 each month; `YYMM` keeps numbers unique (AC-1).
- Q2 A: `no_response` stays open (no API change). A lead is finished only when the customer says yes or no; sales follows up 4 to 5 times first. The web moves "No response" under Open.
- Q3 A: notes carry `kind` (`history` or `staff`) so the web shows them separately (AC-11).
- Q4 A: no sort by status; the status filter covers it.

## Test evidence

Red (before the code, real output):

- Unit `lead-number.logic.spec.ts`, `lead-list.logic.spec.ts` (empty stubs): `Tests 8 failed (8)`, assertion failures such as `expected '' to be 'TV 2611.58'`.
- e2e, the 5 changed files: `Tests 17 failed | 59 passed (76)`. Reasons: `Unknown argument leadNumber` (no column), missing `leadNumber`/`travelEndDate`/`kind` keys, the old sort order (`expected [Hamza, Sara, Bilal, Ayesha]`), `TV 2611.1` expected but `undefined`, options route missing.

Green (after the code):

- Unit: 45 files, 755 tests passing.
- e2e, the 5 changed files: `Tests 76 passed (76)`. Full run: 363 of 364; the one failure was the route audit list (`route-permissions`), which now names `/admin/staff/options` and passes. A `/health` failure in a rerun was the Neon connection; it passed on retry.
- `npm run lint`, `format:check`, `typecheck` clean; `openapi:export` regenerated `openapi.json`, and a second export changes nothing.
- AC-3 (manual, owner, November 28th, 2026): the order-and-month check query in the Neon SQL editor on `turaco_dev` returned `0` (every lead numbered in received order, in its Pakistan month).

Plan:

| AC         | Level  | File                                   | Test name                                                                           |
| ---------- | ------ | -------------------------------------- | ----------------------------------------------------------------------------------- |
| AC-1       | unit   | `src/leads/lead-number.logic.spec.ts`  | `formats TV YYMM.serial from the Pakistan month`                                    |
| AC-1       | e2e    | `test/public-lead-capture.e2e-spec.ts` | `AC-1 a new lead gets the next lead number`                                         |
| AC-2       | e2e    | `test/public-lead-capture.e2e-spec.ts` | `AC-2 two leads sent at once get different numbers`                                 |
| AC-3       | manual | dev database after `migrate dev`       | no lead without a number; numbers follow received order                             |
| AC-4       | e2e    | `test/leads-admin.e2e-spec.ts`         | `AC-4 rows and detail carry leadNumber; rows carry travelEndDate`                   |
| AC-5       | e2e    | `test/leads-filters.e2e-spec.ts`       | `AC-5 q finds a lead by its number in any written form`                             |
| AC-6       | e2e    | `test/leads-filters.e2e-spec.ts`       | `AC-6 several values per filter match any of them`                                  |
| AC-7       | e2e    | `test/leads-filters.e2e-spec.ts`       | `AC-7 exclude mode per filter, unassigned leads handled`                            |
| AC-8       | e2e    | `test/leads-filters.e2e-spec.ts`       | `AC-8 sort by received on, name and travel dates, both orders`                      |
| AC-9       | e2e    | `test/leads-filters.e2e-spec.ts`       | `AC-9 unknown filter, sort, order and mode values are 400`                          |
| AC-10      | e2e    | `test/staff-options.e2e-spec.ts`       | `AC-10 staff options lists active assignable staff; each role allowed or forbidden` |
| AC-11      | e2e    | `test/leads-admin.e2e-spec.ts`         | `AC-11 typed notes are staff, status and assignee notes are history`                |
| AC-11      | e2e    | `test/staff-admin.e2e-spec.ts`         | `AC-11 unassign notes on leaving are history` (inside the M2-10 AC-11 test)         |
| AC-11      | e2e    | `test/public-lead-capture.e2e-spec.ts` | `AC-11 the duplicate-request note is a history note and uses no number`             |
| AC-6, AC-8 | unit   | `src/leads/lead-list.logic.spec.ts`    | `resolveAssigneeSelection ...`, `resolveLeadSort ...` (4 tests)                     |
| AC-6       | e2e    | `test/leads-filters.e2e-spec.ts`       | `AC-6 sales still sees only their own leads with several values`                    |
