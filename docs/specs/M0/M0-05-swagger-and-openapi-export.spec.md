# M0-05 Swagger and OpenAPI export

Status: implemented
Approved: October 20th, 2026
Repo: api
Related spec: none
Tests: first (HTTP e2e + focused config/unit + command checks)

## Goal

Add public API documentation endpoints (`/api/docs`, `/api/docs-json`) and make `npm run openapi:export` produce a stable, committed `openapi.json` so the frontend can safely sync and regenerate its client.

## Non-goals

- No health endpoint or database health checks (M0-06).
- No auth/role permissions work (M2).
- No new business feature endpoints.
- No full deployment pipeline work (Docker + full CI matrix in M0-07), except the OpenAPI drift check required by this slice.

## Acceptance criteria

- AC-1 Given the API boots, when a browser opens `GET /api/docs`, then Swagger UI loads with HTTP 200 and shows the API title/version from `src/common/swagger.ts`.
- AC-2 Given the API boots, when `GET /api/docs-json` is called, then it returns HTTP 200 with a valid OpenAPI document (`openapi: 3.0.0`) whose paths include the global API prefix (`/api/v1/...`).
- AC-3 Given this repo uses `npm run openapi:export`, when the command runs, then it writes `openapi.json` in the repo root and exits 0.
- AC-4 Given OpenAPI export is a non-runtime operation, when config validation runs for export, then it uses an explicit OpenAPI-export mode (not the `npm_lifecycle_event` heuristic) and still allows missing runtime database variables.
- AC-5 Given `openapi.json` drift was previously caused by formatting mismatch, when `npm run openapi:export` runs twice in a row on unchanged code, then the second run produces no file diff.
- AC-6 Given helmet runs globally with its default CSP, when `/api/docs` is served, then the page loads (Swagger UI serves its scripts as files, so no CSP relaxation is needed) and normal API routes keep the same security headers.
- AC-7 Given OpenAPI is a committed contract file, when the drift check command/workflow runs, then it fails if `openapi.json` is stale and passes when the file is up to date.
- AC-8 Given docs endpoints are part of public platform behavior, when they are requested, then request-id and request logging still apply and no secrets are exposed.
- AC-9 Given this slice is documentation/export infrastructure, when implementation completes, then existing functional routes keep their current behavior (no business contract changes).

## Affected modules

- `src/main.ts` (register Swagger UI and docs JSON route during bootstrap).
- `src/common/swagger.ts` (document builder metadata and shared OpenAPI construction).
- `src/tools/export-openapi.ts` (export command wiring and stable output behavior).
- `src/common/setup-app.ts` (helmet/CSP handling required for Swagger UI).
- `src/config/config.module.ts` and/or `src/config/config.logic.ts` (explicit export mode handoff for config validation).
- `package.json` scripts (export and drift-check command wiring).
- `openapi.json` (committed generated artifact; formatting strategy finalized here).
- `test/*.e2e-spec.ts` and focused unit/config specs for this slice's behavior.
- CI workflow file for drift check (new in this slice, or a dedicated check command consumed by CI).
- `docs/PROGRESS.md` (updated after implementation).

## API contract

New public documentation endpoints:

- `GET /api/docs`
  - Purpose: Swagger UI page for manual endpoint inspection.
  - Auth: public.
  - Response: `200 text/html`.

- `GET /api/docs-json`
  - Purpose: raw OpenAPI JSON for tooling and checks.
  - Auth: public.
  - Response: `200 application/json` (OpenAPI 3 document).

Contract/tooling behavior:

- `npm run openapi:export` writes `openapi.json` in the repository root.
- The exported document reflects current controllers/DTO Swagger decorators and global API prefix.
- Drift check behavior is part of the API contract workflow: stale committed `openapi.json` causes failure.

## Data and transaction behavior

Not applicable: this slice does not add or modify Prisma models, migrations, seed data, or transaction logic.

## Authorization behavior

- `GET /api/docs` and `GET /api/docs-json` are public (no login, no role guard).
- No `/me` ownership rules are introduced.
- Existing guarded endpoints remain unchanged.

## Error behavior

- Docs routes follow normal Nest behavior for unexpected failures (HTTP 500 handled by the global filter with the standard safe error shape).
- Missing docs routes/assets still return framework 404 behavior under the global app setup.
- OpenAPI export/drift-check command failures must be actionable and never print secrets or connection strings.

## Observability behavior

- Requests to `/api/docs` and `/api/docs-json` are logged with method, path, status, request id, and latency (same standard as M0-04).
- `x-request-id` continues to be echoed/generated for docs requests.
- Export and drift-check command output is concise and safe (no database credentials or personal data).

## Assumptions

- Swagger UI and docs JSON are intentionally reachable in production for this project (per M0 acceptance criteria).
- The committed `openapi.json` is the single artifact the frontend syncs.

## Dependencies

- Depends on M0-04 global setup (helmet, logging, request id, error shape).
- Unblocks M0-06 health endpoint documentation and the web repo's API client sync/generation flow.

## Decisions (owner-confirmed October 20th, 2026)

- CI means **Continuous Integration**.
- For AC-7 in M0-05, add a **small dedicated GitHub Actions workflow** now that checks OpenAPI drift (`npm ci` → `npm run openapi:export` → fail on `openapi.json` diff).

## Decisions made while implementing (October 20th, 2026)

- **The config mode is an explicit flag, not a script name.** `resolveConfigMode(env)` in `src/config/config.logic.ts` reads `OPENAPI_EXPORT === 'true'`; the export tool sets it before loading `AppModule` (a dynamic import), so config validation no longer depends on `npm_lifecycle_event`.
- **`configureApp()` now sets the global prefix and mounts Swagger.** Tests boot the same pipeline as production, so the e2e tests route through `/api/v1` exactly like the real app; the existing global-platform tests were updated to the prefixed URLs.
- **Helmet's default CSP is kept (AC-6).** Swagger UI ships its scripts as same-origin files, so no per-path CSP relaxation is needed; the page loads with `x-content-type-options` and `content-security-policy` intact.
- **`openapi.json` is excluded from Prettier** (`.prettierignore`). The export writes `JSON.stringify(doc, null, 2)`, so committing that verbatim makes the file byte-stable, which is exactly what the drift check compares. This settles the formatting drift recorded in M0-04.
- **Swagger routes bypass Nest interceptors**, because `SwaggerModule` registers plain Express handlers. A small `docsRequestLoggingMiddleware` keeps the "one log line per request" rule for `/api/docs` and `/api/docs-json` (assets skipped) and reuses the same pure log formatter.
- **The docs paths stay outside the `/api/v1` prefix** (`/api/docs`, `/api/docs-json`) as the requirements say, while the generated document includes the prefix in every controller path.
- **CI provides a placeholder `DIRECT_URL` for `prisma generate`.** Prisma 7 loads `prisma.config.ts`, which resolves `env('DIRECT_URL')` even for `generate`, and `generate` never opens a connection. Without the placeholder the workflow fails before the drift check ever runs (`PrismaConfigEnvError`).

## Open questions

None.

## Test evidence

RED (October 20th, 2026): tests were written first and seen failing for the right reason.

```text
npx vitest run src/config/config.logic.spec.ts
  Tests 2 failed | 16 passed (18)   -> TypeError: resolveConfigMode is not a function
npx vitest run --config ./vitest.config.e2e.ts test/swagger-openapi.e2e-spec.ts
  Tests 4 failed (4)                -> expected 200 "OK", got 404 "Not Found" (/api/docs, /api/docs-json, /api/v1)
```

GREEN (October 20th, 2026):

| AC   | Level       | File                                                            | Test name / check                                                                                    | Result |
| ---- | ----------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------ |
| AC-1 | HTTP (e2e)  | `test/swagger-openapi.e2e-spec.ts`                              | `serves Swagger UI at /api/docs with the baseline security headers`                                  | pass   |
| AC-2 | HTTP (e2e)  | `test/swagger-openapi.e2e-spec.ts`                              | `serves the OpenAPI document at /api/docs-json with the /api/v1 prefix`                              | pass   |
| AC-3 | Command     | `npm run openapi:export`                                        | exit 0 and `openapi.json` written in the repo root                                                   | pass   |
| AC-4 | Unit (pure) | `src/config/config.logic.spec.ts`                               | `selects openapi-export only when the explicit flag is true`, `ignores npm_lifecycle_event ...`      | pass   |
| AC-5 | Command     | `npm run openapi:export` twice                                  | identical SHA256 across two runs (`STABLE`)                                                          | pass   |
| AC-6 | HTTP (e2e)  | `test/swagger-openapi.e2e-spec.ts`                              | `serves Swagger UI ... baseline security headers`, `keeps the regular API routes on the /api/v1 ...` | pass   |
| AC-7 | CI/script   | `npm run openapi:check` + `.github/workflows/openapi-drift.yml` | fails on a stale `openapi.json` (exit 1); exit 0 once the regenerated file is committed              | pass   |
| AC-8 | HTTP (e2e)  | `test/swagger-openapi.e2e-spec.ts`                              | `echoes a request id and logs docs requests`                                                         | pass   |
| AC-9 | HTTP (e2e)  | `test/global-platform.e2e-spec.ts` + `test/app.e2e-spec.ts`     | existing wiring and baseline route still pass after the prefix move                                  | pass   |

Full commands, all on October 20th, 2026:

```text
npm run lint                    exit 0
npm run typecheck               exit 0
npm run format:check            All matched files use Prettier code style!
npm test                        unit: 9 files, 53 passed; e2e: 5 files, 24 passed
npm run openapi:check           exit 1 while openapi.json was uncommitted (proves AC-7), exit 0 after staging
```
