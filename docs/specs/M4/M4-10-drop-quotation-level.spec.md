# M4-10 Drop the quotation level from the API

Status: implemented
Repo: api
Related spec: API `M4-03-quotation-crud-and-preview` (where `level` was added), `M4-11-quick-quote-required-fields` (built on the same branch); web `M4-09-m4-mockups` Q8 and Q9 A, web `M4-03-quotation-builder` (waits for this slice)
Drafted: December 7th, 2026
Approved: December 7th, 2026 (owner)
Implemented: December 7th, 2026 (merged in PR #82)
Notes: `docs/specs/M4/m4-10-drop-quotation-level.notes.md` (owner Q&A)
Decisions: Q2 B (owner, December 7th, 2026): never delete data for good; the column stays, unused
Tests: first (HTTP e2e), see Test evidence

## Goal

Staff quotations no longer have a level (`quick` or `detailed`): a quick quote is now the guest's website request, which is a lead. The API stops asking for, writing, returning and filtering by `level`; values already saved stay in the database.

## Non-goals

- No change to quote `type` (`trip`, `hotel`, `transport`, `custom`), pricing, numbers, status, PDF, share link or WhatsApp text (none of them use the level).
- No change to website quote requests (that is `M4-11`).

## Acceptance criteria

AC-1 Create without a level
Given sales or the super admin and a lead
When they `POST /admin/quotations` with no `level`
Then the answer is `201` and the quotation has no `level` field.

AC-2 An old body still works
Given a client that still sends `level` (for example `quick` or `huge`) on create or update
When the request is made
Then `level` is ignored (no `400`), it is not saved, and the answer has no `level`.

AC-3 Update without a level
Given a saved quotation
When staff `PATCH /admin/quotations/:id` with other changes
Then the answer is `200` and has no `level` field.

AC-4 Reads have no level
Given a saved quotation
When it is read through the admin list, admin detail, `/me/quotes` list or detail
Then no answer contains `level`.

AC-5 List filters removed
Given quotations of different types
When staff call `GET /admin/quotations?level=quick&levelMode=exclude`
Then the two parameters are ignored and the list is the same as without them.

AC-6 Duplicate
Given a saved quotation
When staff `POST /admin/quotations/:id/duplicate`
Then the copy is made as before (`201`), with no `level`.

AC-7 Saved levels are kept, new ones are empty
Given a quotation saved with level `quick` before this slice
When staff update or duplicate it, or create a new one
Then the old row still holds `quick` in the database; the new and copied rows hold no level.

AC-8 OpenAPI
Given the exported `openapi.json`
When it is read
Then it has no `level` or `levelMode` on quotations and no `QuotationLevel` enum.

## Affected modules

- `src/quotations/`: create and update body, list query, list and detail answers, the list filter, create, update and duplicate.
- `prisma/schema.prisma` (`level` becomes optional) and one new migration. Test factory and the e2e tests that set `level: 'quick'`.
- `openapi.json`.

## API contract

| Method and path                               | Request change                     | Responses                |
| --------------------------------------------- | ---------------------------------- | ------------------------ |
| `POST /api/v1/admin/quotations`               | `level` removed (was required)     | unchanged, minus `level` |
| `PATCH /api/v1/admin/quotations/:id`          | `level` removed (was optional)     | unchanged, minus `level` |
| `GET /api/v1/admin/quotations`                | query `level`, `levelMode` removed | unchanged, minus `level` |
| `GET /api/v1/admin/quotations/:id`, duplicate | none                               | unchanged, minus `level` |

- Unknown fields are already stripped by the global validation (`whitelist: true`), which is why AC-2 and AC-5 do not fail.

## Data and transaction behavior

- Migration `m4_10_quotation_level_optional`: makes `quotation.level` optional (allows empty). The column and its `quotation_level` type stay.
- Impact: no data is deleted or changed. Old rows keep `quick` or `detailed`; new and copied rows store nothing (AC-7). No seed change.
- The column is kept only as history: the API never reads or writes it again. Staff can still see old values in Prisma Studio.
- No new transaction; create, update and duplicate keep their existing ones.

## Authorization behavior

Unchanged: the same roles as `M4-03` for every route. The existing role tests stay.

## Error behavior

- No new errors. `level` is no longer a reason for `400` (AC-2).
- Every other validation error stays as it is.

## Observability behavior

Unchanged. The audit log entries for create, update and duplicate stay; they never held the level.

## Migration and rollout notes

- Deploy the API first. The web today still sends `level`; it is ignored (AC-2), so nothing breaks.
- Then the web runs `npm run api:sync` and `npm run api:generate`, and builds `M4-03-quotation-builder` without a level.

## Test evidence

| AC   | Level | File                                 | Test                                         |
| ---- | ----- | ------------------------------------ | -------------------------------------------- |
| AC-1 | HTTP  | `test/quotations-create.e2e-spec.ts` | AC-1 M4-10 creates a quotation with no level |
| AC-2 | HTTP  | `test/quotations-create.e2e-spec.ts` | AC-2 M4-10 ignores a level sent on create    |
| AC-2 | HTTP  | `test/quotations-edit.e2e-spec.ts`   | AC-2 M4-10 ignores a level sent on update    |
| AC-3 | HTTP  | `test/quotations-edit.e2e-spec.ts`   | AC-3 M4-10 update answer has no level        |
| AC-4 | HTTP  | `test/quotations-admin.e2e-spec.ts`  | AC-4 M4-10 list and detail have no level     |
| AC-4 | HTTP  | `test/me-quotes.e2e-spec.ts`         | existing AC-3 and AC-4 (exact field lists)   |
| AC-5 | HTTP  | `test/quotations-admin.e2e-spec.ts`  | AC-5 M4-10 level filters are ignored         |
| AC-6 | HTTP  | `test/quotations-admin.e2e-spec.ts`  | AC-6 M4-10 duplicate has no level            |
| AC-7 | HTTP  | `test/quotations-edit.e2e-spec.ts`   | AC-7 M4-10 keeps a saved level, writes none  |
| AC-8 | HTTP  | `test/quotations-admin.e2e-spec.ts`  | AC-8 M4-10 OpenAPI has no level              |

Red (December 7th, 2026, the three quotation files): 27 failed. Creates answered `400` because `level` was still required; the OpenAPI test found `level` in the list parameters.

The three quotation files: 34 of 34 with `me-quotes`.

Green (December 7th, 2026, full local run): unit 1085 of 1085 (82 files), HTTP 637 of 637 (65 files). Lint, format check and typecheck clean; `openapi.json` exported.

## Implementation notes

- `quotation.level` is now optional (migration `20261207120000_m4_10_quotation_level_optional`, one `ALTER COLUMN ... DROP NOT NULL`); no row changed.
- The migration SQL was written by hand (the one line Prisma would make) and checked against the schema with `prisma migrate diff` on the test database: no difference.
- `/me/quotes` never returned `level`; its existing exact-field tests cover AC-4.
