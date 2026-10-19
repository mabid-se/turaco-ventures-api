# M0-03 Prisma and test database

Status: implemented
Approved: October 19th, 2026
Repo: api
Related spec: none
Tests: first (unit + database integration), see Test evidence

## Goal

Set up Prisma runtime integration for NestJS with PostgreSQL, create the first database migration and seed file, and add a protected test-database workflow so automated tests can only run against a database whose name ends in `_test`.

## Non-goals

- No global ValidationPipe, exception filter, request logging, helmet, CORS, or throttling (M0-04).
- No Swagger/OpenAPI route changes or export drift checks (M0-05).
- No health endpoint (M0-06).
- No authentication, roles, staff, or super-admin bootstrap logic (M2).
- No business feature tables (destinations, trips, hotels, leads, quotations, bookings, expenses, payments).

## Acceptance criteria

- AC-1 Given the app module is bootstrapped, when Nest resolves Prisma dependencies, then a dedicated `PrismaModule` and `PrismaService` exist under `src/prisma/` and are wired in `AppModule`.
- AC-2 Given `PrismaService` initializes the client, when it connects to PostgreSQL, then it uses Prisma 7 with the `@prisma/adapter-pg` adapter and the runtime app connection string (`DATABASE_URL`).
- AC-3 Given the schema currently has no models, when this slice is implemented, then one small initial model named `SystemSetting` is added to `prisma/schema.prisma` using project conventions (UUID id, timestamps, snake_case table mapping) and Prisma client generation still targets `src/generated/prisma`.
- AC-4 Given the model is added, when `npx prisma migrate dev --name <name>` runs on the dev database, then a migration folder is created in `prisma/migrations/` and can be applied from zero with `prisma migrate deploy`.
- AC-5 Given a seed file is required, when `prisma/seed.ts` runs, then it is idempotent (safe to run multiple times) and inserts/updates only deterministic bootstrap data for `SystemSetting`.
- AC-6 Given package scripts are reviewed, when test-database migration is needed, then a `db:migrate:test` script exists and runs `prisma migrate deploy` against `TEST_DATABASE_URL` (not `DATABASE_URL`).
- AC-7 Given e2e tests start, when test setup validates the database target, then it throws before any write/reset unless the selected database name ends with `_test`.
- AC-8 Given test helpers are used by HTTP tests, when tests need DB setup/cleanup, then reusable helpers exist in `test/helpers/` for Prisma client access and table reset/cleanup against the test database.
- AC-9 Given this is a database foundation slice, when implementation is complete, then no new API endpoint is introduced and existing routes keep their current behavior.

## Affected modules

- `src/prisma/prisma.logic.ts` + `prisma.logic.spec.ts` (pure: which URL to use, `_test` rule).
- `src/prisma/prisma.service.ts` (Prisma client lifecycle + `@prisma/adapter-pg` wiring).
- `src/prisma/prisma.module.ts` (`@Global()`, imports `AppConfigModule`, exports the service).
- `src/prisma/system-setting-seed.ts` (seed rows + idempotent upsert function).
- `src/prisma/seed.ts` (runnable entry for `npm run db:seed`, compiled into `dist/`).
- `src/app.module.ts` (imports `PrismaModule`).
- `prisma/schema.prisma` (`SystemSetting` as the first small model).
- `prisma/migrations/20261018221157_m0_03_init_system_setting/migration.sql`.
- `prisma.config.ts` (`migrations.seed` command), `prisma.test.config.ts` (new, test-DB datasource).
- `test/helpers/test-db-guard.ts` + `.spec.ts`, `test/helpers/test-database.ts` (client + reset helpers).
- `test/setup/e2e.setup.ts`, `test/prisma-database.e2e-spec.ts`, `test/prisma-seed.e2e-spec.ts`.
- `vitest.config.e2e.ts` (`NODE_ENV=test`, guard setup file, sequential files).
- `package.json` scripts (`db:migrate:test`, `db:seed`).
- `docs/PROGRESS.md` (updated at the end).

## API contract

Not applicable: this slice adds infrastructure only and does not add or change HTTP endpoints.

## Data and transaction behavior

- One initial Prisma model (`SystemSetting`) is introduced in this slice as the first migrated table: `system_setting`, with a UUID primary key, unique `key`, `created_at`/`updated_at`/`deleted_at` as `timestamptz(3)`.
- Migration `20261018221157_m0_03_init_system_setting` is additive only: one `CREATE TABLE` and one `CREATE UNIQUE INDEX`, no dropped column and no new `NOT NULL` without a default.
- Applied to `turaco_dev` with `npx prisma migrate dev`, then to `turaco_test` from empty with `npm run db:migrate:test`.
- Seed writes are idempotent (`upsert` on `key`): running the seed again restores the seeded value and revives a soft-deleted row, without creating a duplicate.
- Seed scope in this slice is only the three `SystemSetting` bootstrap values (no auth/super-admin bootstrap yet).
- This slice does not introduce money calculations, sequence numbers, or money-changing transactions.

## Authorization behavior

Not applicable: no guarded endpoints or role checks are introduced in this slice.

## Error behavior

- If `TEST_DATABASE_URL` is missing or malformed in test context, test setup fails fast with a clear startup error.
- If the parsed test database name does not end with `_test`, setup throws a blocking error before any reset/migration/write operation.
- `db:migrate:test` must fail with Prisma's migration error output if migrations cannot be applied, without exposing secrets in logs.

## Observability behavior

- Logs in this slice are limited to migration/seed/test-setup operational messages.
- No full connection strings, passwords, or personal data are logged.
- Guard failures log only a sanitized reason (for example, wrong database suffix), not raw URLs.

## Assumptions

- Existing environment validation from M0-02 remains the source of truth for required DB env variables.
- Prisma 7 stays in use (no Prisma major-version upgrade in this slice).
- Test database isolation uses the existing dedicated `TEST_DATABASE_URL` that already points to a `_test` database in Neon.

## Decisions (owner confirmed October 19th, 2026)

- Initial model for M0-03: `SystemSetting`.
- Seeding scope for M0-03: only deterministic `SystemSetting` data (three bootstrap rows).
- Migration naming for this slice: `m0_03_init_system_setting`.

## Decisions made while implementing (October 19th, 2026)

- **The seed entry lives in `src/prisma/seed.ts`, not `prisma/seed.ts`.** Prisma 7 in this ESM + TypeScript project cannot run a `.ts` seed directly on Node: the generated client imports with `.js` specifiers, so plain `node prisma/seed.ts` cannot resolve them, and the fix would be a new dependency (`tsx`), which the task forbids. Living under `src/` means `nest build` compiles it, exactly like the existing `openapi:export` script. `npm run db:seed` and `npx prisma db seed` both work.
- `db:migrate:test` uses a second Prisma config file (`prisma.test.config.ts`) whose datasource is `TEST_DATABASE_URL`. Prisma 7 reads the migration URL from the config file, and `--config` is the supported way to switch it, so migrations can never fall back to the development database.
- `PrismaService` skips `$connect()` when no URL is configured and does not connect at boot at all (the pg pool connects on first query). That keeps `npm run openapi:export` working without a database, as M0-01 requires.
- e2e files run sequentially (`fileParallelism: false`): they share one test database and truncate whole tables, so two files at once would delete each other's rows.
- `vitest.config.e2e.ts` sets `NODE_ENV=test`, so the app uses `TEST_DATABASE_URL` and can never reach `turaco_dev`. If `TEST_DATABASE_URL` is missing or lacks the `_test` suffix, the run stops before any test starts.
- Test files must assert on primitives only: `expect(prismaService).toBeInstanceOf(...)` overflows the stack, because `PrismaClient` is a Proxy.

## Dependencies

- Depends on M0-02 (implemented) for env validation and typed config.
- Enables M0-06 (health endpoint DB check), which depends on a working Prisma service.

## Open questions

None.

## Test evidence

Tests were written first and seen failing (`Cannot find module './prisma.logic.js'`, then `Cannot find module './../src/prisma/prisma.service.js'`), then the minimum code was added. Final results, October 19th, 2026.

| AC   | Level              | File                                      | Test name / check                                                                                                                                                                      | Result |
| ---- | ------------------ | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| AC-2 | Unit (pure)        | `src/prisma/prisma.logic.spec.ts`         | `uses TEST_DATABASE_URL when NODE_ENV is test`                                                                                                                                         | pass   |
| AC-2 | Unit (pure)        | `src/prisma/prisma.logic.spec.ts`         | `returns undefined when no database URL is configured (openapi export)`                                                                                                                | pass   |
| AC-2 | Unit (pure)        | `src/prisma/prisma.logic.spec.ts`         | `refuses test mode without TEST_DATABASE_URL and never prints the value`                                                                                                               | pass   |
| AC-7 | Unit (pure)        | `test/helpers/test-db-guard.spec.ts`      | `throws when the database name does not end with _test`                                                                                                                                | pass   |
| AC-7 | Unit (pure)        | `test/helpers/test-db-guard.spec.ts`      | `throws when the value is not a postgres connection string`                                                                                                                            | pass   |
| AC-7 | e2e setup (live)   | `test/setup/e2e.setup.ts`                 | run with `TEST_DATABASE_URL` pointing at `turaco_dev`: `PrismaConfigError: TEST_DATABASE_URL must point at a database whose name ends with "_test"`, `Tests no tests`, nothing written | pass   |
| AC-1 | HTTP (e2e)         | `test/prisma-database.e2e-spec.ts`        | `resolves PrismaService from the application container as one provider`                                                                                                                | pass   |
| AC-2 | HTTP (e2e)         | `test/prisma-database.e2e-spec.ts`        | `talks to the test database, never the development database` (`current_database()` ends `_test`)                                                                                       | pass   |
| AC-3 | HTTP (e2e)         | `test/prisma-database.e2e-spec.ts`        | `writes and reads a SystemSetting row through the pg adapter`                                                                                                                          | pass   |
| AC-3 | HTTP (e2e)         | `test/prisma-database.e2e-spec.ts`        | `stores timestamps as UTC and hides nothing behind an unmapped name` (`system_setting`)                                                                                                | pass   |
| AC-5 | Integration        | `test/prisma-seed.e2e-spec.ts`            | `inserts every seed row`                                                                                                                                                               | pass   |
| AC-5 | Integration        | `test/prisma-seed.e2e-spec.ts`            | `is idempotent: a second run changes no row and creates no duplicate`                                                                                                                  | pass   |
| AC-5 | Integration        | `test/prisma-seed.e2e-spec.ts`            | `restores a value that was changed by hand`                                                                                                                                            | pass   |
| AC-5 | Integration        | `test/prisma-seed.e2e-spec.ts`            | `revives a row that was soft deleted`                                                                                                                                                  | pass   |
| AC-8 | Integration helper | `test/helpers/test-database.ts`           | used by both e2e files: `createTestPrismaClient` + `resetDatabase` truncate before each test                                                                                           | pass   |
| AC-9 | HTTP (e2e)         | `test/app.e2e-spec.ts`                    | `GET /` still returns `Hello World!` with PrismaModule wired in                                                                                                                        | pass   |
| AC-4 | CLI                | `npm run db:migrate:test`                 | `turaco_test` was empty; `1 migration found` → `Applying migration 20261018221157_m0_03_init_system_setting` → `All migrations have been successfully applied.`                        | pass   |
| AC-6 | Script check       | `package.json`                            | `db:migrate:test` = `prisma migrate deploy --config prisma.test.config.ts`, whose datasource is `env('TEST_DATABASE_URL')`                                                             | pass   |
| AC-5 | Manual             | `npm run db:seed`                         | `Seed finished: 3 system settings are up to date.` (twice, no duplicates)                                                                                                              | pass   |
| AC-5 | Manual             | `npx prisma db seed`                      | same result, through `migrations.seed` in `prisma.config.ts`                                                                                                                           | pass   |
| AC-9 | Manual             | `npm run openapi:export`                  | exit 0 and `openapi.json` byte-identical in content (only Prettier's JSON layout drifts, as recorded in M0-01)                                                                         | pass   |
| AC-9 | Manual             | export with an unreachable `DATABASE_URL` | exit 0, so the export still needs no database                                                                                                                                          | pass   |

Full commands, all on October 19th, 2026:

```text
npm run test:unit    Test Files 5 passed (5)   Tests 29 passed (29)
npm run test:e2e     Test Files 3 passed (3)   Tests  9 passed (9)
npm test             (both of the above, in one run)
npm run lint         exit 0
npm run typecheck    exit 0
npm run format:check All matched files use Prettier code style!
```

Known warning (not a failure): the `pg` driver prints a deprecation notice about `sslmode=require` meaning `verify-full` in a future release. Recorded in `docs/PROGRESS.md`.
