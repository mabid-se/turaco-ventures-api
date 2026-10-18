# Progress (turaco-api)

## Done

- M0-01 scaffold and tooling: project, tooling, hooks and Neon dev database connection verified. Spec `docs/specs/M0-01-scaffold-and-tooling.spec.md`, branch `app-setup`.
- M0-02 config and env validation: startup validates `NODE_ENV`, `PORT` and the database/CORS variables with Zod (pure logic in `src/config`), the app refuses to start on a bad value without printing secrets, `main.ts` listens on the validated port, and `.env.example` documents every variable. Unit tests: 19 passing; e2e: 1 passing. Spec `docs/specs/M0-02-config-and-env-validation.spec.md`, branch `app-setup`.
- M0-03 Prisma and test database: `PrismaModule`/`PrismaService` use Prisma 7 with the `@prisma/adapter-pg` adapter, the first model `SystemSetting` shipped as migration `m0_03_init_system_setting`, the seed is idempotent, and a test setup guard plus `test/helpers` keep every automated test on `turaco_test` (a name that does not end in `_test` stops the run before a single query). Unit tests: 29 passing; e2e: 9 passing. Spec `docs/specs/M0-03-prisma-and-test-database.spec.md`, branch `m0-03-prisma-test-db`.

## Next

- Start M0-04 global validation, errors and logging with Prompt A in `docs/prompts/README.md`.
- Then M0-05 Swagger and OpenAPI export (it must also settle the `openapi.json` formatting drift).

## Decisions and known issues

- Neon project `turaco-ventures` is in `us-east-2` (far from Pakistan); consider recreating it in Singapore while it is empty.
- Node 24.13.1 is slightly older than the Nest CLI wants (`^24.15.0`); everything works, update when convenient.
- `npm audit` shows 5 dev-only findings from `@nestjs/mau` (Nest scaffold); runtime dependencies have none.
- Env validation (M0-02) requires `NODE_ENV`, and in development/production also `DATABASE_URL`, `DIRECT_URL` and `CORS_ORIGINS`; the app refuses to start if any is missing or invalid. `.env` was updated by the owner and `.env.example` now documents all six variables.
- `openapi:export` still runs without a database: the config module treats the `openapi:export` npm script as a relaxed "openapi-export" mode, detected through `npm_lifecycle_event`. This is a temporary heuristic; M0-05 replaces it with an explicit flag. `PrismaService` also skips `$connect()` when no URL is configured, so the export still needs no database.
- `openapi.json` drifts from the export command's output: `npm run openapi:export` writes expanded JSON while the committed file is Prettier-collapsed. Left untouched here; M0-05's CI drift check must settle the formatting (run Prettier after exporting, or commit the raw export output).
- The M0-03 seed entry lives in `src/prisma/seed.ts` (not `prisma/seed.ts`) and is compiled by `nest build`, because Prisma 7 cannot run a TypeScript seed directly in this ESM project and the alternative was a new dependency. `npm run db:seed` and `npx prisma db seed` both work.
- `db:migrate:test` uses `prisma.test.config.ts` so `prisma migrate deploy` reads `TEST_DATABASE_URL`. Run it after every new migration before `npm run test:e2e`; the e2e tests do not migrate by themselves.
- e2e files run one after another (`fileParallelism: false` in `vitest.config.e2e.ts`) because they share one test database and truncate whole tables. Do not turn this back on without another isolation strategy.
- The `pg` driver prints a deprecation warning: `sslmode=require` will mean `verify-full` in a future release (Neon uses `sslmode=require`). Harmless today; revisit when Neon or `pg` changes the default.
- Test code must not call `expect(prismaService).toBeInstanceOf(...)`: `PrismaClient` is a Proxy and the comparison overflows the stack. Assert on primitives or on identity instead.
