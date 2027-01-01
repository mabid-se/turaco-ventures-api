# M7-01 Audit log

Status: implemented
Repo: api
Related spec: API `M2-03`, `M2-10` (staff role changes), `M4-04` (quotation status), `M6-02` (expenses), `M6-03` (payments); web M7 audit log page
Drafted: December 6th, 2026
Approved: December 6th, 2026 (owner)
Implemented: December 6th, 2026

## Goal

The API keeps a permanent record of who changed roles, money and quotation status, and when. `super_admin` and `admin` read it through `GET /admin/audit-log`.

## Non-goals

- No edit or delete of audit entries, by anyone, through any route.
- No audit of content, leads, trip runs or logins (later, if asked).
- No alerts, emails or export of the log; no backfill of changes made before this slice.

## Acceptance criteria

AC-1 Role change
Given Sana is `sales`
When the super admin changes her to `admin`, or deactivates or reactivates her
Then one entry is saved: actor, entity `user`, Sana's id, action `role_changed` (or `deactivated`, `reactivated`), before and after.

AC-2 Payment
Given the Hunza trip run
When accounts records, edits or archives a payment
Then one entry is saved per action (`created`, `updated`, `archived`) with the receipt number in the summary.

AC-3 Expense
Given an expense on the Hunza run
When accounts adds, edits or archives it (Q1)
Then one entry is saved per action, as AC-2.

AC-4 Quotation status
Given quotation `QT-2026-0012` is `sent`
When sales marks it `accepted`
Then one entry is saved: action `status_changed`, before `{ status: sent }`, after `{ status: accepted }`.

AC-5 Only changed fields
Given a payment edit that changes only the amount
When the entry is saved
Then before and after hold only `amount`; a changed `reference` or `note` shows as `"changed"`, never its words (Q2).

AC-6 All or nothing
Given an audited change
When saving the entry fails
Then the change is not saved either, and the request fails as a `500`.

AC-7 Read the log
Given entries exist
When the admin lists the log
Then rows come newest first, paged, with the actor's name and role.

AC-8 Filters
Given entries for payments and quotations by two people over two weeks
When the admin filters by `entity`, `entityId`, `actorId`, `from` and `to`
Then only matching rows come back; filters combine.

AC-9 Who reads it
Given each role
When they call `GET /admin/audit-log`
Then `super_admin` and `admin` get `200`; others `403`; a guest `401`.

## Affected modules

- New `src/audit/`: module, controller, service, DTOs, `audit.logic.ts` (changed fields and summary text).
- `src/staff/`, `src/payments/`, `src/expenses/`, `src/quotations/`: each audited write also saves an entry.
- Prisma: new `AuditLog` model and `AuditEntity` enum (migration below). `audit-log:read` already exists in `permissions.ts`.

## API contract

| Method and path (operation)                    | Request                                                           | Responses                                   |
| ---------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------- |
| `GET /api/v1/admin/audit-log` (`listAuditLog`) | `page`, `pageSize`, `entity`, `entityId`, `actorId`, `from`, `to` | `200` `{ data, meta }`, `400`, `401`, `403` |

Entry: `id`, `createdAt`, `actor` (`id`, `name`, `role`), `entity` (`user`, `payment`, `expense`, `quotation`), `entityId`, `action`, `summary`, `before`, `after` (the changed fields; `before` is `null` on create, `after` is `null` on archive).

- `pageSize` default 20, max 50. `from` and `to` are optional `YYYY-MM-DD` Pakistan days, both ends included.
- `summary` is one short sentence, for example "Payment RC-2026-0008 updated: amount". No customer names.

## Data and transaction behavior

- Migration `m7_01_audit_log`: new enum `audit_entity` and table `audit_log` (id, `actor_id` linked to `user`, entity, `entity_id`, action, summary, `before` and `after` as JSON, `created_at`). Indexes on `(entity, entity_id)`, `actor_id` and `created_at`. Additive only; no existing table changes.
- The entry is saved inside the same database transaction as the change (AC-6), so a change never exists without its entry.
- Insert only: the code has no update or delete path for `audit_log`. Entries are kept permanently.
- An edit that changes nothing writes no entry.

## Authorization behavior

| Role                                          | `GET /admin/audit-log` |
| --------------------------------------------- | ---------------------- |
| `super_admin`, `admin`                        | `200`                  |
| `sales`, `operations`, `accounts`, `customer` | `403`                  |
| guest                                         | `401`                  |

Writes are unchanged: entries are saved by the existing routes with their existing roles.

## Error behavior

| Case                                            | Status | Message                          |
| ----------------------------------------------- | ------ | -------------------------------- |
| Bad `entity`, non-UUID id, bad date, bad paging | `400`  | the standard validation message  |
| `to` before `from`                              | `400`  | `to must be on or after from`    |
| Saving the entry fails                          | `500`  | the standard server error (AC-6) |

## Observability behavior

The audit log is itself the record; no new log lines. Existing write log lines stay as they are. Entries never hold passwords, tokens, phone numbers or receipt images.

## Assumptions

- `admin` reads the log, as decision 32 and `permissions.ts` say (the `audit-logging` skill says super admin only; the requirements win).
- Staff invites and their acceptance are not role changes; only `PATCH /admin/staff/:id` is.

## Decisions (owner, December 6th, 2026)

- Q1 B: adding an expense is audited too, like recording a payment (AC-3).
- Q2 B: free text (payment `reference` and `note`, expense `note`) is stored only as `"changed"`; amounts, methods, dates, categories, roles and statuses keep their values (AC-5).

## Implementation notes

- Migration `20261206120000_m7_01_audit_log`: SQL from the schema difference (as M6-03), applied to the test database only.
- A staff change that flips the active flag is `deactivated` or `reactivated` even if the role changed too; both fields show in before and after.
- Expense `receiptUrl` is stored as `"changed"` like the notes, so no receipt photo link enters the log.
- Expense archive now runs in a transaction (read, archive, entry); its `404` cases are unchanged.
- AC-6 is tested by making the entry save fail once; the payment edit answers `500` and keeps its old amount.

## Test evidence

Red (tests before the code): unit `audit.logic.spec.ts` failed (`audit.logic.js` missing); HTTP `audit-log.e2e-spec.ts` failed (`audit.service.js` missing), `route-permissions.e2e-spec.ts` failed (`/admin/audit-log` missing from the routes).

Green (after the code): full local run, unit 75 files, 1023 tests; HTTP 63 files, 612 of 612. Lint, format check and typecheck clean; `openapi:export` adds 1 path and its schemas, nothing existing changed.

| AC   | Level | File                            | Test name                                  |
| ---- | ----- | ------------------------------- | ------------------------------------------ |
| AC-1 | e2e   | `test/audit-log.e2e-spec.ts`    | `role change and deactivation are audited` |
| AC-2 | e2e   | `test/audit-log.e2e-spec.ts`    | `payment record, edit, archive audited`    |
| AC-3 | e2e   | `test/audit-log.e2e-spec.ts`    | `expense add, edit, archive audited`       |
| AC-4 | e2e   | `test/audit-log.e2e-spec.ts`    | `quotation status change audited`          |
| AC-5 | unit  | `src/audit/audit.logic.spec.ts` | `only changed fields, free text masked`    |
| AC-6 | e2e   | `test/audit-log.e2e-spec.ts`    | `failed entry rolls back the change`       |
| AC-7 | e2e   | `test/audit-log.e2e-spec.ts`    | `newest first, paged, actor shown`         |
| AC-8 | e2e   | `test/audit-log.e2e-spec.ts`    | `filters combine`                          |
| AC-9 | e2e   | `test/audit-log.e2e-spec.ts`    | `each role allowed or forbidden`           |
