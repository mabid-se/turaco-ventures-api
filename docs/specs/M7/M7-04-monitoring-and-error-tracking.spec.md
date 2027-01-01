# M7-04 Monitoring and error tracking

Status: implemented
Approved: December 12th, 2026 (owner, in chat: "approved"). Notes: `m7-04-monitoring-and-error-tracking.notes.md`.
Repo: api
Related spec: web `M7-03-error-tracking-and-analytics` (its AC-5 waits for AC-6 here)
Drafted: December 12th, 2026. Owner's answers the same day: Q1 A, Q2 A.
Implemented: December 12th, 2026 (branch `M7-04-Monitoring-ErrorTracking`)

## Goal

When the API fails (a 5xx answer or a crash), the owner gets an error report in Sentry with no personal data.
The owner also gets an email when the API or its database stops answering.

## Non-goals

- No performance tracing, profiling or source map upload (stack traces show the built `dist` files).
- No reports for 4xx answers: they are expected (bad input, not signed in, not found, throttled).
- No dashboard, metrics endpoint or log shipping; Render's own log stays the full log.
- No alert rules in code: Sentry's email on a new issue and the uptime monitor's email are enough.
- No change to the web; the web reports its own errors (web M7-03).

## Acceptance criteria

- AC-1 Given no `SENTRY_DSN` is set (local, tests, CI), when an error happens, then nothing is sent and the
  API answers exactly as today.
- AC-2 Given a DSN is set, when a request ends in 500 or higher (an unexpected error or a thrown 5xx), then one
  report is sent and the client still gets the usual safe error shape.
- AC-3 Given a DSN is set, when a request ends in 400 to 499, then nothing is reported.
- AC-4 Given a report, then it is tagged with the environment (`production`, `development`), the release (the git
  commit), the method, the route pattern (`/api/v1/admin/trips/:id`), the status and `request_id`.
- AC-5 Given a report, then it holds no query string, cookies, headers, body, IP address or user id, name, email or
  phone. A connection string or an email address inside an error message shows as `[redacted]`.
- AC-6 Given a browser on an origin in `CORS_ORIGINS`, when it calls the API, then it can read the `x-request-id`
  response header (CORS `exposedHeaders`).
- AC-7 Given a DSN is set, when an error happens outside a request (an unhandled promise rejection, for example a
  failed email after the answer was sent), then one report is sent, scrubbed as AC-5.
- AC-8 Given the database hangs, when `GET /api/v1/health` waits 10 seconds without an answer, then it answers
  `503 Service unavailable` instead of waiting longer (the M0-06 known issue).
- AC-9 Given the runbook, then it lists the Sentry setup (project, `SENTRY_DSN` on Render, "do not store IP
  addresses" setting, email alert) and the uptime monitors with their URLs and intervals (Q2).

## Affected modules

- New `src/monitoring/`: Sentry start-up when a DSN is set, and pure rules for what is reported and scrubbed.
- `src/main.ts`: starts monitoring first. `src/common/errors/http-exception.filter.ts`: reports AC-2.
- `src/common/setup-app.ts`: CORS `exposedHeaders: ["x-request-id"]`.
- `src/health/`: the 10-second limit (AC-8).
- `src/config/`, `.env.example`, `render.yaml` (`SENTRY_DSN`, `sync: false`).
- `package.json`: one new dependency (Q1). Docs: `docs/reference/deployment-runbook.md`, `docs/PROGRESS.md`.

## API contract

No endpoint is added or changed; `openapi.json` stays the same.

| Change                                        | Where                | Seen by                                   |
| --------------------------------------------- | -------------------- | ----------------------------------------- |
| `Access-Control-Expose-Headers: x-request-id` | every CORS answer    | web public browser calls (web M7-03 AC-5) |
| `503` after 10 seconds                        | `GET /api/v1/health` | uptime monitor (Q2)                       |

## Data and transaction behavior

Not applicable: no table, migration or transaction changes. Reporting never delays or changes an answer.

## Authorization behavior

Not applicable: reporting works the same for guests and every role (`super_admin`, `admin`, `sales`,
`operations`, `accounts`, `customer`). Both health routes stay public.

## Error behavior

- Status codes and messages stay as they are; 5xx answers keep the safe message from M0-04.
- If Sentry is down, slow or rejects the report, the request is not affected and nothing extra is logged per request.

## Observability behavior

- Reports as AC-2 to AC-7. The request id links a Sentry report (and a web report) to the Render log line.
- The Render log keeps its current 5xx stack line; the user id stays in the log only, never in Sentry.
- One start-up log line: "Error reporting on" or "Error reporting off (no SENTRY_DSN)". Never the DSN itself.
- No audit entries.

## Decisions (owner, December 12th, 2026)

- Q1 A: reports go through `@sentry/node` (new dependency, approved), called from our one error filter.
- Q2 A: a second free monitor checks `/health` every 60 minutes and emails on failure; the `/health/live` ping
  every 10 minutes stays as it is.

## Assumptions

- One Sentry organization for both repos; the API gets its own project on the free plan (5,000 errors a month).
- Render sets `RENDER_GIT_COMMIT`, used as the release; locally the release is left empty.
- The owner creates the Sentry project and sets `SENTRY_DSN` on Render after the merge (runbook, AC-9).

## Test evidence

Plan (Sentry itself is mocked; no test sends anything):

| AC               | Level  | File                                      | Test                                                     |
| ---------------- | ------ | ----------------------------------------- | -------------------------------------------------------- |
| AC-1             | Unit   | `src/monitoring/monitoring.logic.spec.ts` | no DSN means reporting off                               |
| AC-2, AC-3       | Unit   | `src/monitoring/monitoring.logic.spec.ts` | reports 5xx only                                         |
| AC-4             | Unit   | `src/monitoring/monitoring.logic.spec.ts` | tags: environment, release, route, status, id            |
| AC-5             | Unit   | `src/monitoring/monitoring.logic.spec.ts` | strips request data; redacts URLs and emails             |
| AC-2, AC-3, AC-4 | HTTP   | `test/monitoring.e2e-spec.ts`             | a 500 reports once with tags; a 404 does not             |
| AC-6             | HTTP   | `test/monitoring.e2e-spec.ts`             | allowed origin can read `x-request-id`                   |
| AC-7             | Unit   | `src/monitoring/monitoring.logic.spec.ts` | outside-request error is scrubbed the same way           |
| AC-8             | Unit   | `src/health/health.service.spec.ts`       | a hung database gives 503 after 10 seconds (fake timers) |
| AC-9             | Manual | `docs/reference/deployment-runbook.md`    | owner follows the steps after the merge                  |

Red (December 12th, 2026):

- `monitoring.logic.spec.ts` and `test/monitoring.e2e-spec.ts` failed to load: the monitoring files did not exist yet.
- Config: 3 new tests failed (`SENTRY_DSN` and the release were not read). Health: the hung-database test timed out
  (no limit yet).
- Later: `includeLocalVariables: false` added to the options test first; it failed, then passed.

Green (December 12th, 2026, `npm run test:coverage`, local test database):

- New: unit 26 (monitoring) + 3 (config) + 2 (health); HTTP 5. Full run: unit 1151 of 1151 (86 files); HTTP 705
  of 705 (71 files).
- Merged coverage: lines 97.21%, branches 89.89%; "Coverage floors met".
- Lint, format check and typecheck clean; `openapi.json` unchanged (`npm run openapi:check`).
- By hand: one report sent to a fake local Sentry server held only the four tags, the environment and the release;
  the database URL and email in the message showed as `[redacted]`; the 404 sent nothing.

## Implementation notes

- `src/monitoring/error-reporting.ts` is the only file that imports Sentry; it does nothing until `main.ts` starts
  it, so the HTTP tests and the OpenAPI export never send anything.
- Breadcrumbs (Sentry's copy of recent log lines) and local variables are switched off: both could hold personal data.
- An unhandled promise rejection is now reported and logged as a warning; the process keeps running (Sentry's
  default) instead of crashing.
- `SENTRY_DSN` must start with `https://`, or the API refuses to start, naming the variable but not its value.
