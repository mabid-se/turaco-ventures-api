# M7-10 End-to-end test seed

Status: implemented
Approved: December 12th, 2026 (owner, in chat: "approved"). Notes: `m7-10-e2e-test-seed.notes.md`.
Repo: api
Related spec: web `M7-05-maestro-critical-flows` (Q1 A, Q2 A)
Drafted: December 12th, 2026. Owner's answers the same day: Q1 A, Q2 A, Q3 A.
Implemented: December 12th, 2026 (branch `M7-10-E2ETestSeed`)

## Goal

One command fills an empty test database with the starter content, one account per staff role and a verified
customer, so the web's nightly Maestro run can sign in as each of them.

## Non-goals

- Running against the dev or production database: the seed refuses them (AC-2).
- The web workflow itself, the Turnstile test secret and the Maestro flows (web M7-05).
- Leads, quotations, trip runs or payments: the critical flows make and archive their own (web M7-05 AC-6).
- Any change to `npm run db:seed` or the first super admin seed (M2).

## Acceptance criteria

- AC-1 Given an empty database whose name ends in `_test` and `E2E_SEED_PASSWORD` set, when
  `npm run db:seed:e2e` runs, then it holds the system settings, the starter content and the six accounts below.
- AC-2 Given a database whose name does not end in `_test`, when the seed runs, then it stops before any write with
  "The e2e seed runs only on a database whose name ends in _test".
- AC-3 Given `E2E_SEED_PASSWORD` is missing, or not 8 to 128 characters, then the seed stops before any write
  with "Set E2E_SEED_PASSWORD (8 to 128 characters)".
- AC-4 Given the seeded database, when each of the six accounts signs in by email and password, then sign-in
  succeeds and the session carries the account's role.
- AC-5 Given each account, then it is active, its email is verified and it has a password login (no invite needed).
- AC-6 Given the seed already ran, when it runs again, then it finishes without error, adds no duplicate and
  leaves existing accounts as they are (a changed password stays changed).
- AC-7 Given an email from the table already belongs to a different role, then the seed stops with
  "<email> already exists with the role <role>; the e2e seed never changes a role" and changes nothing for it.

**The six accounts**

| Role          | Name                               | Email                          |
| ------------- | ---------------------------------- | ------------------------------ |
| `super_admin` | Test Super Admin                   | `test-super-admin@example.com` |
| `admin`       | Test Admin                         | `test-admin@example.com`       |
| `sales`       | Bilal Ahmed (phone `0333 4445566`) | `test-sales@example.com`       |
| `operations`  | Usman Tariq                        | `test-operations@example.com`  |
| `accounts`    | Test Accounts                      | `test-accounts@example.com`    |
| `customer`    | Test Customer                      | `test-customer@example.com`    |

The sales and operations names match the web's `.maestro/env/env.example`, so its `full` flows AD-02 and AD-14
also work on this database.

## Affected modules

- `src/prisma/`: new e2e seed entry and its pure rules (database name, password, account list).
- Reuses the system settings and starter content seeds as they are.
- `package.json`: script `db:seed:e2e`. `.env.example`: `E2E_SEED_PASSWORD`.
- Docs: `docs/SETUP-LOCAL-TEST-DB.md` (how to run it), `docs/PROGRESS.md`.

## API contract

Not applicable: no endpoint is added or changed; `openapi.json` stays the same.

## Data and transaction behavior

- Tables written: `system_setting`, the starter content tables, `user` and `account`.
- No migration. The ten default expense categories already come from the M6-02 migration.
- Each account's user row and its password login are inserted in one transaction, as the super admin seed does.
- The database URL is the one the existing seed uses (`DIRECT_URL`, else `DATABASE_URL`).
- The name check (AC-2) and the password check (AC-3) run before the first query.

## Authorization behavior

- No route changes. Each account gets exactly its role from the table; the role matrix (M7-03) still guards routes.
- The seed never promotes or demotes an existing user (AC-7).
- Production cannot be reached: its database name does not end in `_test` (AC-2).

## Error behavior

- Every failure stops the seed with exit code 1 and the message from AC-2, AC-3 or AC-7.
- No message contains a password or a connection string.

## Observability behavior

- One log line per account: role, `created` or `unchanged`, and the user id. Never the password.
- One summary line for the starter content, as `npm run db:seed` prints today.
- No audit entries: the seed is not a staff action.

## Assumptions

- The web workflow sets its Maestro env from the table: `ADMIN_EMAIL` is the super admin, `ROLE_*_EMAIL` the
  other staff, `CUSTOMER_EMAIL` the customer, every password `E2E_SEED_PASSWORD`.

## Decisions (owner, December 12th, 2026)

- Q1 A: the emails are fixed in the table above; the web workflow copies them.
- Q2 A: one `E2E_SEED_PASSWORD` for all six accounts; the database is thrown away after each CI run.
- Q3 A: no sample data beyond the starter content; the critical flows make their own.

## Test evidence

Plan:

| AC         | Level | File                                | Test                                                  |
| ---------- | ----- | ----------------------------------- | ----------------------------------------------------- |
| AC-2       | Unit  | `src/prisma/e2e-seed.logic.spec.ts` | refuses a name without `_test`                        |
| AC-3       | Unit  | `src/prisma/e2e-seed.logic.spec.ts` | refuses a missing, short or long password             |
| AC-7       | Unit  | `src/prisma/e2e-seed.logic.spec.ts` | an existing user with another role is refused         |
| AC-1, AC-5 | HTTP  | `test/e2e-seed.e2e-spec.ts`         | fills an empty database; accounts active and verified |
| AC-4       | HTTP  | `test/e2e-seed.e2e-spec.ts`         | each account signs in with its role                   |
| AC-6       | HTTP  | `test/e2e-seed.e2e-spec.ts`         | a second run changes nothing                          |
| AC-7       | HTTP  | `test/e2e-seed.e2e-spec.ts`         | an email with another role stops the seed             |

Red (December 12th, 2026):

- `src/prisma/e2e-seed.logic.spec.ts` and `test/e2e-seed.e2e-spec.ts` failed to load: the seed modules did not exist yet.

Green (December 12th, 2026, `npm run test:coverage`, local test database):

- New: unit 15 of 15; HTTP 7 of 7. Full run: unit 1120 of 1120 (85 files); HTTP 700 of 700 (70 files).
- Merged coverage: lines 97.24%, branches 89.98%; "Coverage floors met".
- Lint, format check and typecheck clean; `openapi.json` unchanged (`npm run openapi:check`).
- By hand: `npm run db:seed:e2e` against the Neon dev database stopped with the AC-2 message (exit code 1), and
  ran twice against the local `turaco_test` (second run: six `unchanged`).

## Implementation notes

- The database name is checked before the seed opens a connection, and again inside the seed itself.
- `resolveSeedUrl` in `src/prisma/seed.ts` is now exported, so both seeds read the same URL.
