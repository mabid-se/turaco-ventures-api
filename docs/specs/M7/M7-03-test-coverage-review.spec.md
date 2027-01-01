# M7-03 Test coverage review

Status: implemented
Repo: api
Related spec: none (no web counterpart); baseline numbers in `docs/specs/M7/m7-03-test-coverage-review.notes.md`
Drafted: December 6th, 2026
Approved: December 6th, 2026 (owner)
Implemented: December 6th, 2026

## Goal

Prove the test suite guards what matters before launch: coverage floors are measured and enforced, every guarded endpoint is tested for every role, and the critical flows each have a named HTTP test.

## Non-goals

- No new endpoint, no migration, no behavior change (except a bug fix that a new test exposes, Q4).
- No load or performance testing.
- No web tests; the web repo reviews its own.
- No chasing 100%: the floors are 90% on `*.logic.ts` files and 80% overall (STANDARDS rule 11).

## Acceptance criteria

AC-1 One coverage number
Given the unit and HTTP tests
When the owner runs `npm run test:coverage`
Then one combined report covers both kinds of tests and prints the overall and per-file numbers.

AC-2 Floors enforced (Q1)
Given a `*.logic.ts` file drops below 90% (lines or branches), or the whole of `src` drops below 80%
When the coverage run finishes
Then it fails and names the file or total that is too low.

AC-3 Logic files meet the floor
Given the 14 logic files under 90% today (notes file), for example `booking-status.logic.ts` at 25% of branches
When the review is done
Then every `*.logic.ts` file is at 90% or more, through co-located unit tests.

AC-4 Every logic file has its own unit test file
Given 4 logic files have no `x.logic.spec.ts` next to them (for example `profile-fields.logic.ts`)
When the review is done
Then each has one.

AC-5 Role matrix (Q2)
Given every `/admin` and `/me` route and the six roles in `src/auth/permissions.ts`
When each role (and a guest) calls each route
Then roles without the permission get `403`, a guest gets `401`, and roles with it are let through (any answer except `401` or `403`).

AC-6 New routes cannot skip the matrix
Given a developer adds an admin route later
When the HTTP tests run
Then the route is in the matrix automatically, with no list to update by hand.

AC-7 Critical flows
Given the flows quote request, login, quotation creation, expense add and payment record
When the review is done
Then each has at least one named HTTP test, listed in the notes file; a missing one is added.

AC-8 Money, ownership and concurrency gaps
Given the checklist in the notes file (server totals, snapshots, soft delete, `/me` ownership, unpublished data, sequence numbers)
When each item is checked against the tests
Then every item points to a test; a missing one is added.

## Affected modules

- Test setup: `vitest.config.ts`, `vitest.config.e2e.ts`, shared `vitest.coverage.ts`, `package.json` scripts `test:coverage` and `coverage:check`, `.gitignore`.
- New `src/tools/coverage/`: a small checker that reads the coverage summary and names every file or total under its floor (Vitest's own thresholds cannot check 90% per logic file and 80% overall in one run).
- CI: `.github/workflows/ci.yml` (Q1).
- New `test/role-matrix.e2e-spec.ts`; gap tests in existing `test/*.e2e-spec.ts` files.
- New and extended `*.logic.spec.ts` files across `src/` (test files only).
- Exception to "one module per task": this slice only adds tests across modules.

## API contract

Not applicable: no endpoint changes; `openapi.json` stays the same.

## Data and transaction behavior

Not applicable: no schema or data change. New HTTP tests use the local test database like the others.

## Authorization behavior

No rule changes. AC-5 checks every role in `src/auth/permissions.ts`: `super_admin`, `admin`, `sales`, `operations`, `accounts`, `customer`, plus a guest. Ownership on `/me` routes (customer A cannot read customer B's data) is part of AC-8.

## Error behavior

Not applicable: no new errors. The matrix only checks the existing `401` and `403` answers in the standard error shape.

## Observability behavior

Not applicable: nothing logged. The coverage report is a local and CI file (`coverage/`, git-ignored).

## Assumptions

- `@vitest/coverage-v8` is already installed: no new dependency.
- The overall number leaves out the generated Prisma client and the app start file (`main.ts`).
- The full run is measured on the local test database (`docs/SETUP-LOCAL-TEST-DB.md`).

## Decisions (owner, December 6th, 2026)

- Q1 A: CI fails when coverage is below the floors (AC-2).
- Q2 A: one table test checks every role on every guarded route (AC-5, AC-6).
- Q3 A: "let through" means any answer except `401` or `403`; feature files test the real success.
- Q4 A: a bug a new test finds is fixed here with its reproducing test if small; otherwise a new slice is logged.

## Test evidence

| AC   | Level  | File                                     | Test name                                    |
| ---- | ------ | ---------------------------------------- | -------------------------------------------- |
| AC-1 | config | `npm run test:coverage`                  | combined report printed (run output)         |
| AC-2 | unit   | `src/tools/coverage/*.logic.spec.ts`     | names a logic file / the total under floor   |
| AC-3 | unit   | `src/**/*.logic.spec.ts`                 | per-file cases for the 14 low files          |
| AC-4 | unit   | 4 new `*.logic.spec.ts` files            | one describe per exported function           |
| AC-5 | HTTP   | `test/role-matrix.e2e-spec.ts`           | `<role> on <method> <path>: allowed/403/401` |
| AC-6 | HTTP   | `test/role-matrix.e2e-spec.ts`           | probe route appears in the matrix            |
| AC-7 | HTTP   | existing files, mapped in the notes file | one row per flow                             |
| AC-8 | HTTP   | existing or new files, notes checklist   | one row per checklist item                   |

Red (December 6th, 2026):

- Floor checker: 2 of 4 new unit tests failed on purpose (`expected [] to deeply equal [...]`) before the rule existed.
- `npm run coverage:check` on the baseline report (old unit tests plus HTTP) failed: 5 logic files under 90%, for example `format-date.logic.ts` at 78.26% of branches.
- Role matrix: passed at once (the guards were right). To prove it bites, the guard was broken for `sales` on purpose: `sales` failed with lines like `GET /api/v1/admin/staff: expected 403, got 200`; the guard was then restored.

Green (December 6th, 2026, `npm run test:coverage`, local test database):

- Unit 1085 of 1085 (82 files); HTTP 621 of 621 (65 files).
- Merged coverage: lines 97.33%, branches 89.84%; every logic file at 90% or more; "Coverage floors met".
- Lint, format check and typecheck clean; `openapi.json` unchanged.

## Implementation notes

- Vitest cannot hold each logic file to 90% and the total to 80% in one setting, so `src/tools/coverage/` checks the merged summary (pure rule plus a 30-line script).
- Unit and HTTP runs each save a partial report (`.vitest-reports/`, git-ignored); `vitest --merge-reports` joins them into `coverage/`.
- The matrix turns off the rate limit in its own app only: about 600 calls from one address would hit it before the permission guard.
- Two date helpers now read `YYYY-MM-DD` straight from the en-CA format instead of fallbacks that could never run; same output, their tests unchanged.
- No bug was found (Q4 not needed); every critical flow and checklist item already had a test (notes file).
