# M4-04 Quotation status and expiry

Status: implemented
Repo: api
Related spec: API `M4-03-quotation-crud-and-preview` (numbers, drafts, duplicate); web `M4-03-quotation-builder`
Drafted: December 1st, 2026
Approved: December 1st, 2026 (owner)
Implemented: December 1st, 2026
Notes: `docs/specs/M4/m4-04-quotation-numbering-and-status.notes.md` (owner Q&A)

## Goal

Staff mark a quotation as sent, then accepted or rejected, and a sent quotation shows as `expired` by itself once its validity date has passed. Numbers already exist since M4-03 (its Q1 A), so this slice adds no numbering.

## Non-goals

- No PDF, share link, public quote or WhatsApp text (M4-05 to M4-07); marking `sent` does not send anything.
- No withdraw or cancel status, no undo of a final status, no background job, no audit log entry (M7).

## Acceptance criteria

AC-1 Mark as sent
Given a `draft` quotation with a validity date of today or later
When staff mark it `sent`
Then the answer is `200` with the detail: status `sent` and `sentAt` set. Its lines can no longer be changed (M4-03 AC-5).

AC-2 Accept or reject
Given a `sent` quotation that has not expired
When staff mark it `accepted` or `rejected`
Then the status changes and `decidedAt` is set.

AC-3 Refused changes
Given any change not allowed by the table in Data and transaction behavior (for example draft to accepted)
When staff send it
Then the answer is `409` and nothing changes.

AC-4 Draft past its date cannot be sent
Given a `draft` whose validity date is before today (Pakistan date)
When staff mark it `sent`
Then the answer is `409`; staff change the date on the draft first.

AC-5 Expired by itself
Given a `sent` quotation whose validity date was yesterday or earlier (Pakistan date)
When staff list or read it
Then its status is `expired`; on its last valid day it is still `sent`.

AC-6 Filters follow the shown status
Given sent quotations inside and past their validity date
When staff filter by `status=expired`, or by `status=sent`
Then each list holds exactly the quotations showing that status, and the totals in `meta` match.

AC-7 Final statuses are final
Given an `accepted`, `rejected` or `expired` quotation
When staff try any status change
Then the answer is `409`; duplicating it (M4-03 AC-6) still works (Q2 A).

AC-8 Lead history note
Given a quotation on a lead
When its status changes
Then the lead gets the note `Quotation QT-2026-0001 marked as sent` (or `accepted`, `rejected`); the lead status is not changed (Q4 A).

AC-9 Two changes at once
Given two staff members change the same quotation at the same moment
When both requests arrive
Then one succeeds and the other answers `409`; only one lead note is written.

AC-10 Dashboard open quotations
Given sent quotations inside and past their validity date
When staff read `GET /admin/dashboard`
Then `openQuotations` counts only the sent ones not yet expired (Q5 A), scoped like the quotation list (`sales`: their leads only).

## Affected modules

- `src/quotations/`: new status route, status rules in `quotations.logic.ts`, shown status in the mapper and list filters.
- `src/dashboard/`: `openQuotations` count (Q5 A). Leads: history note only.
- Prisma: `quotation.sent_at` and `quotation.decided_at`, migration `m4_04_quotation_status_dates`.

## API contract

| Method and path (operation)                                           | Request                                          | Responses                  |
| --------------------------------------------------------------------- | ------------------------------------------------ | -------------------------- |
| `PATCH /api/v1/admin/quotations/:id/status` (`changeQuotationStatus`) | `{ status: 'sent' \| 'accepted' \| 'rejected' }` | `200` detail, `409`, `404` |

- Detail and list rows: `status` is the shown status (AC-5); detail gains `sentAt` and `decidedAt` (UTC ISO or `null`).
- `GET /admin/quotations?status=` keeps its several values and exclude form; it matches the shown status (AC-6).
- `openapi.json` gains one operation and two fields; `PATCH /:id` is unchanged (still draft only).

## Data and transaction behavior

| From                              | Allowed to             | Sets         |
| --------------------------------- | ---------------------- | ------------ |
| `draft`                           | `sent` (AC-4)          | `sent_at`    |
| `sent` (not expired)              | `accepted`, `rejected` | `decided_at` |
| `accepted`, `rejected`, `expired` | nothing (AC-7)         | none         |

- `expired` is worked out on every read from `valid_until` and today's Pakistan date; the row keeps `sent` (Q3 A). Drafts never expire.
- One transaction: the status update and the lead note. The update only applies if the status is still the one just read (AC-9).
- Migration `20261201140517_m4_04_quotation_status_dates`: two nullable columns, additive; existing rows stay `null`. Index on `(status, valid_until)` for the filters.

## Authorization behavior

| Role                     | Change status                                      |
| ------------------------ | -------------------------------------------------- |
| `super_admin`, `admin`   | every quotation                                    |
| `sales`                  | quotations of leads assigned to them; others `404` |
| `operations`, `accounts` | `403` (they still read every quotation)            |
| `customer` / guest       | `403` / `401`                                      |

## Error behavior

All in the single error shape.

| Case                                          | Status | Message                                         |
| --------------------------------------------- | ------ | ----------------------------------------------- |
| `status` missing, `draft`, `expired` or other | `400`  | `status`: `Choose sent, accepted or rejected`   |
| Quotation missing or not the caller's         | `404`  | `Quotation not found`                           |
| Change not in the table (AC-3, AC-7)          | `409`  | `A (An) <from> quotation cannot be marked <to>` |
| Draft past its validity date (AC-4)           | `409`  | `Change the validity date before sending`       |
| Lost a race (AC-9)                            | `409`  | `This quotation was just changed; reload it`    |

## Observability behavior

Each status change logs the quotation id, number, old and new status and actor id at `log` level; no names, phones or prices.

## Assumptions

- A quotation is valid through the whole of its `valid_until` day, Pakistan time; tests set validity dates relative to today instead of faking the clock.
- A quotation on an archived lead can still change status (M4-03 Q4 A keeps it readable).

## Decisions (owner, December 1st, 2026)

- Q1 A: a separate `PATCH /admin/quotations/:id/status`; `PATCH /:id` stays draft only.
- Q2 A: an expired quotation cannot be accepted; staff duplicate it and send the copy.
- Q3 A: `expired` is worked out on read; no background job.
- Q4 A: accepting a quotation only adds a lead note; staff confirm the lead themselves.
- Q5 A: `openQuotations` counts sent quotations not yet expired, from this slice.

## Implementation notes

- The status route has its own `quotation-status.service.ts`; the change is one conditional update (status and date as read) plus the lead note in one transaction.

## Test evidence

Red (tests before the code): `quotations.logic.spec.ts` 7 failed (functions missing); e2e 12 failed: the status route answered `404`, `openQuotations` was `0`, `status=sent` ignored the date, the route audit missed the new path.

Green (after the code): unit 52 files, 838 tests passing. The six quotation, dashboard and route-audit e2e files 38 of 38. Full e2e 41 files, 431 of 431. Lint, format check and typecheck clean; `openapi:export` adds `changeQuotationStatus`, `sentAt` and `decidedAt`.

| AC    | Level | File                                      | Test name                                     |
| ----- | ----- | ----------------------------------------- | --------------------------------------------- |
| AC-1  | e2e   | `test/quotations-status.e2e-spec.ts`      | `draft marked sent; lines then locked`        |
| AC-2  | e2e   | `test/quotations-status.e2e-spec.ts`      | `sent marked accepted or rejected`            |
| AC-3  | e2e   | `test/quotations-status.e2e-spec.ts`      | `change not allowed answers 409`              |
| AC-4  | e2e   | `test/quotations-status.e2e-spec.ts`      | `draft past its date cannot be sent`          |
| AC-5  | e2e   | `test/quotations-status.e2e-spec.ts`      | `sent shows expired the day after validity`   |
| AC-6  | e2e   | `test/quotations-admin.e2e-spec.ts`       | `status filter matches the shown status`      |
| AC-7  | e2e   | `test/quotations-status.e2e-spec.ts`      | `final statuses refuse changes; duplicate ok` |
| AC-8  | e2e   | `test/quotations-status.e2e-spec.ts`      | `status change adds a lead note`              |
| AC-9  | e2e   | `test/quotations-status.e2e-spec.ts`      | `two changes at once: one 200, one 409`       |
| AC-10 | e2e   | `test/admin-dashboard.e2e-spec.ts`        | `openQuotations counts sent, not expired`     |
| all   | unit  | `src/quotations/quotations.logic.spec.ts` | `allowed changes and shown status`            |
| roles | e2e   | `test/quotations-status.e2e-spec.ts`      | `each role allowed or forbidden`              |
