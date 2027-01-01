# M2-06 First super admin seed

Status: implemented
Approved: November 13th, 2026
Repo: api
Related spec: none (the web needs no change; the seeded super admin signs in on the existing web login page)
Drafted: November 13th, 2026
Tests: first (unit + database e2e), see Test evidence
Notes: `docs/specs/M2/m2-06-first-super-admin-seed.notes.md` (owner Q&A and the exact run steps)

## Goal

Create the very first `super_admin` account with the existing seed command (`npm run db:seed`), using environment variables for the email, name and password, so a fresh database (local or production) gets one person who can sign in at `POST /api/auth/sign-in/email` and then invite every other staff member through M2-03. The public sign-up can never create a super admin; only this seed and an accepted staff invite can grant a staff role.

## Non-goals

- No new HTTP endpoint and no change to `openapi.json`. The seed is a command run from the owner's machine, not a route.
- No database migration: `user`, `account`, `role` and `is_active` already exist (M2-01).
- No change to Better Auth's configuration, sign-up rules or session hook.
- No seeding of other staff roles (`sales`, `operations`, `accounts`); they come from staff invites (M2-03).
- No "forgot password" or reset path in the seed; a super admin who forgets their password uses Better Auth's reset email (`/api/auth/request-password-reset`).
- No automatic run during deploy. Seeding stays manual (`docs/reference/deployment-runbook.md`, "Seed data (manual)").
- No promotion of an existing non-super-admin account (see AC-6 and Open question Q3).
- No audit log table entry (M7); the seed writes log lines instead.
- No change to `src/config/config.logic.ts`: the app itself never reads these variables, so a missing value never stops the server from starting (see Open question Q2).

## Acceptance criteria

- AC-1 Given `SEED_SUPER_ADMIN_EMAIL`, `SEED_SUPER_ADMIN_PASSWORD` and `SEED_SUPER_ADMIN_NAME` are set and no user has that email, when the super admin seed runs, then exactly one `user` row is created with `role = super_admin`, `is_active = true`, `email_verified = true`, the email trimmed and lower-cased, the name trimmed, plus exactly one `account` row with `provider_id = credential` holding a Better Auth password hash (never the plain password).
- AC-2 Given the seed has created the super admin, when that person signs in through `POST /api/auth/sign-in/email` with the same email and password, then the answer is `200` with a session cookie, `GET /api/v1/me` returns `role: "super_admin"`, and `GET /api/v1/admin/staff` returns `200` (proves the milestone criterion "The first super admin can log in after seeding").
- AC-3 Given the super admin already exists (same email, `role = super_admin`), when the seed runs again, then no row is added or changed: the user id, name, `created_at`, active flag and password hash stay the same, so a password changed after first sign-in is never overwritten. The seed reports "unchanged".
- AC-4 Given none of the three variables is set, when `npm run db:seed` runs, then the super admin step is skipped with one log line ("SEED_SUPER_ADMIN_EMAIL is not set; skipping the super admin"), no user is created, and the rest of the seed (system settings, starter content) still runs and the command exits `0`.
- AC-5 Given the variables are set but invalid, when the seed runs, then it stops with exit code `1` and a clear message before writing anything (no system settings, no starter content, no user): only one of email and password set; an email without the `name@domain` shape; a password shorter than 8 or longer than 128 characters (Better Auth's limits, the same as staff invite accept); a name that is empty after trimming or longer than 100 characters. The message names the variable and never contains the password.
- AC-6 Given a user with that email already exists with another role (for example a `customer` who signed up with Google or email), when the seed runs, then it stops with exit code `1` and the message "A user with SEED_SUPER_ADMIN_EMAIL already exists with the role <role>; the seed never promotes an existing account", and that user's role, password and active flag are unchanged.
- AC-7 Given a user with that email exists as `super_admin` but `is_active = false`, when the seed runs, then the user stays deactivated and the seed reports "exists but is deactivated" as a warning (see Open question Q4).
- AC-8 Given the seed runs, then the `user` row and its `account` row are created in one database transaction, so a failure part way leaves neither row behind.
- AC-9 Given any run of the super admin seed, then the log lines contain the outcome (`created`, `unchanged`, `skipped`, `deactivated`) and the user id when there is one, and never the email, name or password.

## Affected modules

- `src/prisma/super-admin-seed.logic.ts` (new, pure): reads the three variables from a plain object, trims and normalizes them, and returns either "skip", a validated `{ email, name, password }` input, or an error message. Also decides the outcome for an existing user (`unchanged`, `deactivated`, `refuse` with the role). Unit tested first. Reuses `normalizeEmail` from `src/staff/staff.logic.ts` so the seed and staff invites store emails the same way.
- `src/prisma/super-admin-seed.ts` (new): `seedSuperAdmin(client, input, hash)` looks up the user by email, applies the logic decision, and creates `user` + `account` in one `$transaction`, the same rows `StaffInvitesService.createAcceptedUser` writes. It takes the Prisma client as an argument, like `seedSystemSettings`, so tests call it directly with the test client.
- `src/prisma/seed.ts`: validates the super admin variables first (before any write), runs the existing steps, then runs `seedSuperAdmin` and logs the outcome. File stays under 250 lines.
- Password hashing: `hashPassword` from `better-auth/crypto`, the same function `AuthService.hashPassword` wraps, so Better Auth accepts the seeded password. No new dependency.
- `.env.example`: three new commented, seed-only entries (no real values).
- `docs/reference/deployment-runbook.md`: the "Seed data (manual)" PowerShell block sets and then removes the three variables, plus a line "sign in and change the password after the first production seed".
- `docs/PROGRESS.md`: M2-06 marked done at the end of the slice.
- Prisma models: `User`, `Account` (create and read). No migration.
- Tests: `src/prisma/super-admin-seed.logic.spec.ts` (unit), `test/super-admin-seed.e2e-spec.ts` (test database, plus the real Nest app for the sign-in check).

## API contract

Not applicable: this slice adds no endpoint. It only proves that two existing routes work for the seeded account: Better Auth's `POST /api/auth/sign-in/email` and the app's `GET /api/v1/me` and `GET /api/v1/admin/staff`. `openapi.json` must not change (the drift check in `npm run ci:local` proves it).

### Command contract (the seed's "interface")

| Variable                    | Required                        | Rule                                               |
| --------------------------- | ------------------------------- | -------------------------------------------------- |
| `SEED_SUPER_ADMIN_EMAIL`    | to create the super admin       | trimmed, lower-cased, must look like `name@domain` |
| `SEED_SUPER_ADMIN_PASSWORD` | when the email is set           | 8 to 128 characters, used as typed (not trimmed)   |
| `SEED_SUPER_ADMIN_NAME`     | optional, default `Super Admin` | trimmed, 1 to 100 characters                       |

Command: `npm run db:seed` (or `npx prisma db seed`). Exit code `0` on created, unchanged, skipped and deactivated; `1` on invalid variables or a refused existing account.

## Data and transaction behavior

- Tables touched: `user` (insert, or read only), `account` (insert). No other table.
- Created values: `user.id` and `account.id` are new UUIDs (`randomUUID()`), `account.account_id = user.id`, `account.provider_id = 'credential'`, `account.password` = Better Auth hash. `email_verified = true` because the owner controls the address; `is_active = true`; `role = super_admin`; `phone` and `image` stay `null`.
- Transaction: the `user` and `account` inserts run in one `prisma.$transaction`. The password is hashed before the transaction starts so no lock is held while hashing (same as M2-03 accept).
- Uniqueness: `user.email` is already unique. If a user with that email appears between the lookup and the insert, the unique clash is reported like AC-6 (refused, exit `1`), not as a crash.
- Idempotent: running twice never duplicates or changes a row (AC-3), as `docs/STANDARDS.md` 16.6 requires for seeds.
- Order inside `npm run db:seed`: validate variables, then system settings, then starter content, then super admin. An invalid variable stops everything before the first write (AC-5).
- Soft delete: not applicable; `user` has no `deletedAt`.

## Authorization behavior

- The seed is not a route, so no guard applies. It is protected by needing the database connection string, which only the owner has (`DIRECT_URL` set for one command, as the runbook says).
- Roles: only `super_admin` is ever created by the seed. `sales`, `operations` and `accounts` are never created by it; `customer` accounts are never changed by it (AC-6). The public sign-up still creates only `customer` (M2-01, `input: false` on `role`), unchanged here.
- After seeding, the super admin has exactly the permissions `src/auth/permissions.ts` gives `super_admin`; AC-2 checks one super-admin-only route (`GET /admin/staff`).

## Error behavior

Not an HTTP slice, so there is no `4xx` response. Errors are the seed's exit code and one log line in the existing `Seed` logger:

| Case                                       | Exit | Message                                                                                                               |
| ------------------------------------------ | ---- | --------------------------------------------------------------------------------------------------------------------- |
| Email set, password missing (or reverse)   | 1    | `Set both SEED_SUPER_ADMIN_EMAIL and SEED_SUPER_ADMIN_PASSWORD, or neither`                                           |
| Email shape wrong                          | 1    | `SEED_SUPER_ADMIN_EMAIL must be a valid email address`                                                                |
| Password length                            | 1    | `SEED_SUPER_ADMIN_PASSWORD must be 8 to 128 characters`                                                               |
| Name empty or too long                     | 1    | `SEED_SUPER_ADMIN_NAME must be 1 to 100 characters`                                                                   |
| Email belongs to a non-super-admin account | 1    | `A user with SEED_SUPER_ADMIN_EMAIL already exists with the role <role>; the seed never promotes an existing account` |
| Database error                             | 1    | The existing `Seed` error line (message only, as today)                                                               |

No message contains the password or the email value.

## Observability behavior

- One log line per run from the `Seed` logger: `Super admin: created userId=<id>`, `Super admin: unchanged userId=<id>`, `Super admin: skipped (SEED_SUPER_ADMIN_EMAIL is not set)`, or a warning `Super admin: exists but is deactivated userId=<id>`.
- Never logged: email, name, password, password hash, connection string (AC-9). The e2e test captures the logger output and checks this.
- No request id: the seed runs outside HTTP. No audit table entry (M7).

## Assumptions

- The requirement "using an environment variable" means the password comes from an environment variable too, set only in the PowerShell session that runs the seed and removed right after (runbook), and changed by the owner after the first production sign-in.
- The seeded email is treated as verified, because Better Auth refuses to sign in an unverified email-and-password user (`requireEmailVerification: true`) and the owner controls the address.
- Seed-only variables are read straight from `process.env` in `src/prisma/seed.ts`, the way `DIRECT_URL` already is there, and stay out of the app's startup validation.

## Decisions (November 13th, 2026)

All five recommendations were confirmed by the owner; details, reasons and the run steps are in the notes file.

- Q1 Password source: `SEED_SUPER_ADMIN_PASSWORD` from the environment, typed at a hidden `Read-Host -AsSecureString` prompt in the PowerShell window that runs the seed and removed right after. The owner changes the password after the first sign-in. The runbook gets the local and production blocks from the notes file.
- Q2 The three `SEED_SUPER_ADMIN_*` variables are seed-only: read from `process.env` in `src/prisma/seed.ts`, not added to `src/config/config.logic.ts`, documented in `.env.example` as a commented block.
- Q3 An existing account with another role is refused (exit `1`, nothing changed); the seed never promotes (AC-6).
- Q4 An existing deactivated super admin stays deactivated, with a warning and exit `0` (AC-7).
- Q5 One super admin per email: a new email creates another super admin, the same email again changes nothing.

## Test evidence

Results (November 13th, 2026):

| AC                    | Level | File                                        | Test name                                                                                                       |
| --------------------- | ----- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| AC-4                  | Unit  | `src/prisma/super-admin-seed.logic.spec.ts` | `readSuperAdminSeedInput returns skip when no variable is set`                                                  |
| AC-1                  | Unit  | `src/prisma/super-admin-seed.logic.spec.ts` | `readSuperAdminSeedInput trims and lower-cases the email, trims the name and defaults it to Super Admin`        |
| AC-5                  | Unit  | `src/prisma/super-admin-seed.logic.spec.ts` | `readSuperAdminSeedInput refuses half a pair, a bad email, a bad password length and a bad name` (table-driven) |
| AC-5                  | Unit  | `src/prisma/super-admin-seed.logic.spec.ts` | `error messages never contain the password`                                                                     |
| AC-3, AC-6, AC-7      | Unit  | `src/prisma/super-admin-seed.logic.spec.ts` | `decideExistingUser returns unchanged, deactivated or refuse with the role`                                     |
| AC-1                  | e2e   | `test/super-admin-seed.e2e-spec.ts`         | `AC-1 creates one super_admin user and one credential account with a hashed password`                           |
| AC-2                  | e2e   | `test/super-admin-seed.e2e-spec.ts`         | `AC-2 the seeded super admin signs in, GET /me says super_admin and GET /admin/staff is 200`                    |
| AC-3                  | e2e   | `test/super-admin-seed.e2e-spec.ts`         | `AC-3 a second run changes nothing and keeps a changed password hash`                                           |
| AC-6                  | e2e   | `test/super-admin-seed.e2e-spec.ts`         | `AC-6 an existing customer with that email is refused and left unchanged`                                       |
| AC-7                  | e2e   | `test/super-admin-seed.e2e-spec.ts`         | `AC-7 an existing deactivated super admin stays deactivated`                                                    |
| AC-8                  | e2e   | `test/super-admin-seed.e2e-spec.ts`         | `AC-8 a failing account insert leaves no user row behind`                                                       |
| AC-9                  | e2e   | `test/super-admin-seed.e2e-spec.ts`         | `AC-9 log lines carry the outcome and user id, never the email, name or password`                               |
| AC-4, AC-5 (ordering) | e2e   | `test/super-admin-seed.e2e-spec.ts`         | `invalid variables stop the seed before system settings are written`                                            |

The e2e file resets the database in `beforeEach` (`resetDatabase`), calls `seedSuperAdmin` with the test Prisma client, and boots the real Nest app only for AC-2. AC-8 forces the `account` insert to fail without mocking Prisma: the seed takes an optional id generator (default `randomUUID`), and the test passes one that returns an id an existing `account` row already uses, then checks that no `user` row with the seed email exists. The ordering test runs the seed's top-level `runSeed(env, client)` function (extracted from `seed.ts` so it can be called from a test) instead of spawning a process.

### Red (November 13th, 2026)

- `npx vitest run src/prisma/super-admin-seed.logic.spec.ts`: `Cannot find module './super-admin-seed.logic.js'` (5 tests, the rules did not exist yet).
- `npx vitest run --config ./vitest.config.e2e.ts test/super-admin-seed.e2e-spec.ts`: `Cannot find module '../src/prisma/super-admin-seed.js'` (8 tests, the seed did not exist yet). Both runs came before any `src/prisma/super-admin-seed*` code was written.

### Green (November 13th, 2026)

- `npm run test:unit`: 26 files, 511 tests passing (5 new in `super-admin-seed.logic.spec.ts`).
- `npm test`: 18 e2e files, 227 tests passing, including the 8 new super admin seed tests.
- `npm run lint`, `npm run format:check`, `npm run typecheck`: clean.
- `npm run openapi:export`: `openapi.json` unchanged (no endpoint).
- The compiled CLI was run directly against the test database: with no `SEED_SUPER_ADMIN_*` variables it logged `Super admin: skipped (SEED_SUPER_ADMIN_EMAIL is not set)` and exited `0`; with `SEED_SUPER_ADMIN_EMAIL=not-an-email` it logged `SEED_SUPER_ADMIN_EMAIL must be a valid email address` and exited `1`, before any write.
- Status set to implemented.
