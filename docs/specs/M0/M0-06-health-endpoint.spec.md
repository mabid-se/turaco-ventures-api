# M0-06 Health endpoint

Status: implemented
Approved: October 21st, 2026
Repo: api
Related spec: none
Tests: first (HTTP e2e + focused unit), see Test evidence plan

## Goal

Add a production-ready health endpoint at `GET /api/v1/health` that confirms the API is up and can reach PostgreSQL, so uptime checks and deployment verification have one reliable URL.

## Non-goals

- No authentication/role work (M2).
- No business feature endpoints or DTOs beyond this health check.
- No Prisma schema or migration changes.
- No deployment pipeline or host-level monitoring setup (M0-07).

## Acceptance criteria

- AC-1 Given the Nest app is running, when `GET /api/v1/health` is called, then it returns HTTP 200 when the database check succeeds.
- AC-2 Given `GET /api/v1/health` returns 200, when the response body is read, then it includes a small JSON payload with API status and database status (`status: "ok"`, `database: "up"`) plus a UTC ISO timestamp.
- AC-3 Given the endpoint runs, when it checks database health, then it executes a lightweight read-only Prisma query (no writes, no schema mutation) per request.
- AC-4 Given the database check fails, when `GET /api/v1/health` is called, then it returns HTTP 503 in the standard API error shape (`{ statusCode, message, errors }`) with a safe message and no connection/SQL internals.
- AC-5 Given Swagger/OpenAPI generation is enabled, when `npm run openapi:export` runs, then `openapi.json` includes `GET /api/v1/health` with documented 200 and 503 responses.
- AC-6 Given global middleware is already configured, when `/api/v1/health` is requested, then request-id, request logging, helmet headers and default throttling still apply.
- AC-7 Given this route is for platform checks, when it is called without authentication, then it remains public (no guard, no role requirement).
- AC-8 Given HTTP tests run in the test database workflow, when this slice is implemented, then tests include both the healthy case and a database-down case.

## Affected modules

- `src/health/health.module.ts` (new feature module wiring).
- `src/health/health.controller.ts` (public `GET /health` route under global `api/v1` prefix).
- `src/health/health.service.ts` (database probe and response mapping).
- `src/health/health.logic.ts` + `health.logic.spec.ts` (pure response builder, unit tested first).
- `src/health/health.service.spec.ts` (probe orchestration with a fake database for the down case).
- `src/health/dto/health-response.dto.ts` (Swagger response schema for health payload).
- `src/common/errors/error-response.ts` + `.spec.ts` (add the safe `503` message; today `503` falls back to "Internal server error").
- `src/app.module.ts` (imports `HealthModule`; removes the scaffold controller/service).
- `src/app.controller.ts`, `src/app.service.ts`, `src/app.controller.spec.ts` (deleted with the scaffold route).
- `test/health.e2e-spec.ts` (new endpoint tests, including DB-down case).
- `test/app.e2e-spec.ts` (retired: it only asserted the scaffold `Hello World!` route).
- `test/global-platform.e2e-spec.ts` (baseline `/api/v1` probes move to `/api/v1/health`; the removed route is asserted as 404).
- `test/swagger-openapi.e2e-spec.ts` (the OpenAPI prefix assertions move from the removed root route to `/api/v1/health`).
- `openapi.json` (regenerated artifact after endpoint addition).
- `docs/PROGRESS.md` (updated after implementation).

## API contract

- Method/path: `GET /api/v1/health`
- Auth: public
- Request body: none
- Query params: none
- Response `200 application/json`:
  - `status`: `'ok'`
  - `database`: `'up'`
  - `timestamp`: UTC ISO string (for example `2026-10-21T09:30:00.000Z`)
- Response `503 application/json` (standard error shape):
  - `statusCode`: `503`
  - `message`: safe, client-readable service-unavailable message
  - `errors`: `[]`
- Swagger:
  - Add operation summary/description for health checks.
  - Document both 200 and 503 responses in decorators so frontend client generation stays accurate.

## Data and transaction behavior

- No Prisma schema, migration, seed or table changes.
- Health check uses one lightweight read-only database probe; no writes and no transaction are needed.
- No money, numbering sequence, or soft-delete behavior is introduced.

## Authorization behavior

- Endpoint is public by design (no login, no `@Roles`).
- No ownership (`/me`) rules apply.
- Existing guarded routes remain unchanged.

## Error behavior

- Database unavailable/unreachable during probe: return `503` in the standard error shape (`{ statusCode, message, errors }`) with no internals.
- Unexpected unhandled errors outside the controlled DB-down path still follow the global standard error shape from M0-04.
- Validation errors are not applicable (no request DTO/body/query inputs).
- Throttling overflow remains `429` in the standard error shape.

## Observability behavior

- `/api/v1/health` requests are logged through the existing request logging interceptor with method, path, status, request id and latency.
- Health response and logs must not include secrets (database URLs, credentials, SQL error detail).
- `x-request-id` is echoed/generated the same way as other routes.
- This endpoint is the monitoring hook for uptime checks in later milestones.

## Decisions (owner confirmed October 21st, 2026)

- Remove the scaffold baseline route `GET /api/v1` (`Hello World!`) in this slice.
- For database-down health checks, return HTTP 503 in the standard API error shape (`{ statusCode, message, errors }`) instead of a custom health payload.

## Open questions

None.

## Dependencies

- Depends on M0-03 (Prisma service and protected test database flow).
- Depends on M0-05 (Swagger/OpenAPI export and drift checks).
- Unblocks web repo M0-03 API-client sync against a stable health endpoint.

## Assumptions

- The healthy HTTP test uses the real test database. The database-down test replaces only the database provider with a rejecting fake, because the shared test database cannot be taken offline inside a test run.
- The probe has no application-level timeout in this slice. A connection that hangs rather than fails is bounded by the uptime monitor's own timeout; adding an explicit probe timeout is deferred to M7 hardening.

## Test evidence

RED (October 21st, 2026): tests were written first and seen failing for the right reason.

```text
npx vitest run src/health src/common/errors/error-response.spec.ts
  Test Files 3 failed (3), Tests 1 failed | 7 passed (8)
  -> Cannot find module './health.logic.js'
  -> Cannot find module './health.service.js'
  -> 503 body: expected "Service unavailable", received "Internal server error"
npx vitest run --config ./vitest.config.e2e.ts test/health.e2e-spec.ts
  Test Files 1 failed (1), Tests 8 failed (8)
  -> GET /api/v1/health 404 "Not Found" (route missing)
  -> GET /api/v1 still 200 "OK" (old scaffold route still present)
```

GREEN (October 21st, 2026):

| AC   | Level       | File                                       | Test name / check                                                        | Result |
| ---- | ----------- | ------------------------------------------ | ------------------------------------------------------------------------ | ------ |
| AC-2 | Unit (pure) | `src/health/health.logic.spec.ts`          | `builds the ok body with the database up and a UTC ISO timestamp`        | pass   |
| AC-3 | Unit (fake) | `src/health/health.service.spec.ts`        | `runs exactly one read-only database probe per check`                    | pass   |
| AC-4 | Unit (fake) | `src/health/health.service.spec.ts`        | `turns a failed probe into a 503 service unavailable exception`          | pass   |
| AC-4 | Unit (pure) | `src/common/errors/error-response.spec.ts` | `uses the safe service-unavailable message for a 503`                    | pass   |
| AC-1 | HTTP (e2e)  | `test/health.e2e-spec.ts`                  | `is public and returns 200 when the database probe succeeds`             | pass   |
| AC-2 | HTTP (e2e)  | `test/health.e2e-spec.ts`                  | `returns only status, database and a UTC ISO timestamp`                  | pass   |
| AC-3 | HTTP (e2e)  | `test/health.e2e-spec.ts`                  | `leaves the database unchanged (read-only probe)`                        | pass   |
| AC-4 | HTTP (e2e)  | `test/health.e2e-spec.ts`                  | `returns the standard 503 shape when the database probe fails`           | pass   |
| AC-4 | HTTP (e2e)  | `test/health.e2e-spec.ts`                  | `never leaks connection details in the 503 body`                         | pass   |
| AC-5 | HTTP (e2e)  | `test/health.e2e-spec.ts`                  | `documents the health endpoint with 200 and 503 in the OpenAPI document` | pass   |
| AC-5 | Command     | `npm run openapi:export`                   | `openapi.json` contains `GET /api/v1/health` with 200 and 503            | pass   |
| AC-6 | HTTP (e2e)  | `test/health.e2e-spec.ts`                  | `keeps request id, helmet headers, throttling headers and one log line`  | pass   |
| AC-7 | HTTP (e2e)  | `test/health.e2e-spec.ts`                  | public 200 test sends no auth header                                     | pass   |
| AC-8 | HTTP (e2e)  | `test/health.e2e-spec.ts`                  | healthy and database-down cases in one file                              | pass   |
| n/a  | HTTP (e2e)  | `test/health.e2e-spec.ts`                  | `no longer serves the scaffold root route` (404)                         | pass   |

Full commands, all on October 21st, 2026:

```text
npm run lint            exit 0
npm run typecheck       exit 0
npm run format:check    All matched files use Prettier code style!
npm test                unit: 10 files, 56 passed; e2e: 5 files, 31 passed
npm run openapi:export  exit 0; openapi.json has GET /api/v1/health (200 + 503)
```
