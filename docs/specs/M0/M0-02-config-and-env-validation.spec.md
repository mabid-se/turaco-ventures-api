# M0-02 Config and env validation

Status: implemented
Approved: October 19th, 2026
Repo: api
Related spec: none

## Goal

Add a configuration module that validates environment variables with Zod at startup, exposes a typed config API to the rest of the app, and refuses startup when config is missing or invalid. Update `.env.example` so every supported variable is documented.

## Non-goals

- No Prisma models, migrations, seed, or test database helpers (M0-03).
- No global ValidationPipe, exception filter, request logging middleware, helmet, throttling, or CORS wiring in `main.ts` (M0-04).
- No Swagger UI or OpenAPI export implementation changes (M0-05). This slice only defines how config validation should behave for `openapi:export`.
- No new endpoints.

## Acceptance criteria

- AC-1 Given this slice is implemented, when config parsing runs, then parsing and validation live in a pure `*.logic.ts` file with no Nest imports and no direct `process.env` access.
- AC-2 Given app startup (`start`, `start:dev`, `start:prod`), when env validation runs, then `NODE_ENV` is required and must be one of `development`, `test`, or `production`.
- AC-3 Given app startup and `PORT` is missing, when validation runs, then `PORT` defaults to `4000`; and when `PORT` is present but not a valid integer in range `1..65535`, startup is rejected.
- AC-4 Given app startup with `NODE_ENV=development` or `NODE_ENV=production`, when validation runs, then `DATABASE_URL`, `DIRECT_URL`, and `CORS_ORIGINS` are required.
- AC-5 Given app startup with `NODE_ENV=test`, when validation runs, then `TEST_DATABASE_URL` is required; `DATABASE_URL`, `DIRECT_URL`, and `CORS_ORIGINS` are optional.
- AC-6 Given `TEST_DATABASE_URL` is provided in any mode, when validation runs, then it is rejected unless its database name ends with `_test`.
- AC-7 Given `CORS_ORIGINS` is provided, when validation runs, then it is parsed as a comma-separated list into trimmed origins, and empty entries are rejected.
- AC-8 Given one or more env values are invalid, when startup fails, then one error is shown that lists every invalid variable name and reason, excludes secret values (no passwords and no full connection strings), and exits without starting the server.
- AC-9 Given app startup succeeds, when `main.ts` binds the HTTP server, then it uses the validated `PORT` from typed config (not a hard-coded literal).
- AC-10 Given `.env.example`, when reviewed, then it documents `PORT`, `NODE_ENV`, `DATABASE_URL`, `DIRECT_URL`, `TEST_DATABASE_URL`, and `CORS_ORIGINS` with safe placeholder/example values and per-environment notes.
- AC-11 Given future `openapi:export` execution (M0-05), when config is validated in an OpenAPI-export mode, then `DATABASE_URL`, `DIRECT_URL`, `TEST_DATABASE_URL`, and `CORS_ORIGINS` may be omitted so export can run without a database.

## Affected modules

- `src/config/config.logic.ts` (pure parsing + validation + error formatting helpers).
- `src/config/config.types.ts` (typed config contracts).
- `src/config/config.module.ts` (Nest module wiring for validated config).
- `src/config/app-config.service.ts` (typed wrapper around `@nestjs/config` for controlled access).
- `src/app.module.ts` (imports config module).
- `src/main.ts` (uses validated port; startup logging uses validated env/port only).
- `.env.example` (documents all variables in this slice).
- No functional change to `src/tools/export-openapi.ts` in this slice; M0-05 will pass an explicit "OpenAPI export mode" into config bootstrap.

## API contract

Not applicable: no endpoints in this slice.

## Data and transaction behavior

Not applicable: no database writes, no migrations, and no transactions. Validation checks connection-string format and `_test` suffix rules only; it does not connect to the database.

## Authorization behavior

Not applicable: no routes.

## Error behavior

- Startup/config errors are process-start errors, not HTTP errors.
- On validation failure, startup throws a single configuration error with this shape (example):

  ```text
  Invalid environment configuration:
  - NODE_ENV: required (development | test | production)
  - TEST_DATABASE_URL: database name must end with "_test"
  - CORS_ORIGINS: must be a comma-separated list of non-empty origins
  ```

- The message must include only variable names and reasons. It must never include raw env values, passwords, or full database URLs.
- Multiple failures are reported together in one startup failure so issues can be fixed in one edit.

## Observability behavior

- On successful startup, log only:
  - environment name (`NODE_ENV`)
  - port (`PORT`)
- Do not log database URLs, CORS origin lists, or any secret-bearing env values.
- On validation failure, log only the sanitized validation summary (variable names + reasons).

## Assumptions

- This repo will keep `zod` and `@nestjs/config` as the validation/config stack (already installed).
- A dedicated typed wrapper service is preferred over scattered direct `ConfigService.get()` calls, to keep config access consistent and type-safe.
- In test runs, app code will read `TEST_DATABASE_URL` when needed; strict test-database connection safeguards beyond suffix validation are delivered in M0-03.

## Dependencies

- Depends on M0-01 scaffold and tooling (already done).
- Enables M0-03 (Prisma/test DB setup), M0-04 (CORS + security wiring), and M0-05 (OpenAPI export compatibility mode).

## Open questions

None at this time.

## Test evidence

Tests: n/a for test-first (configuration slice, per standards). Verification plan for implementation:

| AC         | Level                 | File                                  | Test name / check                                          |
| ---------- | --------------------- | ------------------------------------- | ---------------------------------------------------------- |
| AC-1       | Unit                  | `src/config/config.logic.spec.ts`     | `parseEnv is pure and has no Nest/process dependency`      |
| AC-2, AC-3 | Unit                  | `src/config/config.logic.spec.ts`     | `rejects invalid NODE_ENV and PORT; defaults PORT to 4000` |
| AC-4, AC-5 | Unit                  | `src/config/config.logic.spec.ts`     | `enforces per-environment required keys`                   |
| AC-6       | Unit                  | `src/config/config.logic.spec.ts`     | `rejects TEST_DATABASE_URL without _test database name`    |
| AC-7       | Unit                  | `src/config/config.logic.spec.ts`     | `parses and validates CORS_ORIGINS csv`                    |
| AC-8       | Unit                  | `src/config/config.logic.spec.ts`     | `aggregates sanitized errors without secret values`        |
| AC-9       | Integration (startup) | `src/main.ts` + bootstrap smoke check | `server listens on validated PORT from config`             |
| AC-10      | Manual check          | `.env.example`                        | `all six variables documented with env-specific notes`     |
| AC-11      | Unit                  | `src/config/config.logic.spec.ts`     | `openapi-export mode allows DB vars to be omitted`         |
