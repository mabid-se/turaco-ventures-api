# Progress (turaco-api)

## Done

- M0-01 scaffold and tooling: project, tooling, hooks and Neon dev database connection verified. Spec `docs/specs/M0-01-scaffold-and-tooling.spec.md`, branch `app-setup`.
- M0-02 config and env validation: startup validates `NODE_ENV`, `PORT` and the database/CORS variables with Zod (pure logic in `src/config`), the app refuses to start on a bad value without printing secrets, `main.ts` listens on the validated port, and `.env.example` documents every variable. Unit tests: 19 passing; e2e: 1 passing. Spec `docs/specs/M0-02-config-and-env-validation.spec.md`, branch `app-setup`.
- M0-03 Prisma and test database: `PrismaModule`/`PrismaService` use Prisma 7 with the `@prisma/adapter-pg` adapter, the first model `SystemSetting` shipped as migration `m0_03_init_system_setting`, the seed is idempotent, and a test setup guard plus `test/helpers` keep every automated test on `turaco_test` (a name that does not end in `_test` stops the run before a single query). Unit tests: 29 passing; e2e: 9 passing. Spec `docs/specs/M0-03-prisma-and-test-database.spec.md`, branch `m0-03-prisma-test-db`.
- M0-04 Global validation, errors and logging: `configureApp()` (used by `main.ts` and the HTTP tests) turns on global validation with `whitelist: true`, one exception filter with the section-8 error shape and client-safe messages, helmet, CORS from `CORS_ORIGINS`, an `x-request-id` header, and one request log line per request. `ThrottlerGuard` is a global guard at 60 requests per minute per IP per route. Unit tests: 51 passing; e2e: 20 passing. Spec `docs/specs/M0-04-global-validation-errors-logging.spec.md`, notes in `docs/specs/m0-04-global-validation-errors-logging.notes.md`.
- M0-05 Swagger and OpenAPI export: Swagger UI at `/api/docs` and the JSON document at `/api/docs-json`, both served through `configureApp()` so production and the HTTP tests share one pipeline. `configureApp()` now also sets the `api/v1` global prefix. The explicit `OPENAPI_EXPORT=true` flag replaced the old `npm_lifecycle_event` heuristic, `openapi.json` is excluded from Prettier so the raw export is byte-stable, `npm run openapi:check` fails on drift, and `.github/workflows/openapi-drift.yml` runs it in CI. Unit tests: 53 passing; e2e: 24 passing. Spec `docs/specs/M0-05-swagger-and-openapi-export.spec.md`, notes in `docs/specs/m0-05-swagger-and-openapi-export.notes.md`.

## Next

- Start M0-06 health endpoint (`GET /api/v1/health`, database check, HTTP tests including a database-down case).

## Decisions and known issues

- Neon project `turaco-ventures` is in `us-east-2` (far from Pakistan); consider recreating it in Singapore while it is empty.
- Node 24.13.1 is slightly older than the Nest CLI wants (`^24.15.0`); everything works, update when convenient.
- `npm audit` shows 5 dev-only findings from `@nestjs/mau` (Nest scaffold); runtime dependencies have none.
- Env validation (M0-02) requires `NODE_ENV`, and in development/production also `DATABASE_URL`, `DIRECT_URL` and `CORS_ORIGINS`; the app refuses to start if any is missing or invalid. `.env` was updated by the owner and `.env.example` now documents all six variables.
- `openapi:export` runs without a database through an explicit flag: the tool sets `OPENAPI_EXPORT=true` before loading `AppModule`, and `resolveConfigMode()` turns that into the relaxed `openapi-export` config mode. `PrismaService` also skips `$connect()` when no URL is configured. The old `npm_lifecycle_event` heuristic is gone.
- `openapi.json` formatting drift is settled: `openapi.json` is listed in `.prettierignore` and committed exactly as the export writes it. `npm run openapi:check` regenerates and fails on any diff; `.github/workflows/openapi-drift.yml` runs that check on push and pull request.
- The drift workflow sets a placeholder `DIRECT_URL` because Prisma 7 loads `prisma.config.ts` for `prisma generate` and that file resolves `env('DIRECT_URL')`; generate never connects, so the placeholder is not a secret.
- The M0-03 seed entry lives in `src/prisma/seed.ts` (not `prisma/seed.ts`) and is compiled by `nest build`, because Prisma 7 cannot run a TypeScript seed directly in this ESM project and the alternative was a new dependency. `npm run db:seed` and `npx prisma db seed` both work.
- `db:migrate:test` uses `prisma.test.config.ts` so `prisma migrate deploy` reads `TEST_DATABASE_URL`. Run it after every new migration before `npm run test:e2e`; the e2e tests do not migrate by themselves.
- e2e files run one after another (`fileParallelism: false` in `vitest.config.e2e.ts`) because they share one test database and truncate whole tables. Do not turn this back on without another isolation strategy.
- The `pg` driver prints a deprecation warning: `sslmode=require` will mean `verify-full` in a future release (Neon uses `sslmode=require`). Harmless today; revisit when Neon or `pg` changes the default.
- Test code must not call `expect(prismaService).toBeInstanceOf(...)`: `PrismaClient` is a Proxy and the comparison overflows the stack. Assert on primitives or on identity instead.
- Cross-cutting HTTP setup lives in `src/common/setup-app.ts` (`configureApp`). `main.ts` and the HTTP tests both call it, so a test exercises the real pipe, filter and middleware instead of a bare Nest app.
- Helmet keeps its default content security policy; Swagger UI at `/api/docs` loads fine because it serves its scripts as same-origin files, so no CSP exception was needed.
- Swagger's routes are plain Express handlers, so Nest interceptors do not see them. `docsRequestLoggingMiddleware` logs only the two docs pages with the same format as the interceptor; asset files are skipped.
- Throttling is 60 requests per minute per IP **per route** (`ThrottlerGuard` keys the counter by controller+handler), configured once in `DEFAULT_THROTTLE` in `src/app.module.ts`. M1 tightens public forms with `@Throttle`.
- `x-request-id` is kept only when it is a short, safe token (letters, digits, `.`, `_`, `:`, `-`); anything else is replaced with a UUID. This prevents log injection and is returned as a response header, not inside the error body.
- `test/setup/e2e.setup.ts` sets `CORS_ORIGINS` for the HTTP tests because the config module validates the environment once, when `AppModule` is imported.
