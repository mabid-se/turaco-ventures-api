# M2-07 Admin dashboard counts

Status: implemented
Approved: November 14th, 2026 (owner, in chat: "implement and push both M2-07 and M2-04")
Repo: api
Related spec: web `M2-04-admin-dashboard-v1` (admin dashboard cards); API `M2-08-lead-assignee-required` (decision Q1, merged November 14th, 2026)
Drafted: November 13th, 2026
Tests: first (HTTP e2e), see Test evidence

## Goal

Give every staff member one endpoint, `GET /admin/dashboard`, that returns the three numbers the admin dashboard shows: new leads, open quotations and upcoming trip runs. New leads is a real count from the `lead` table. Quotations (M4) and trip runs (M6) do not exist yet, so those two numbers are always `0` for now. The field names are fixed today so the web does not have to change when M4 and M6 fill them in.

## Non-goals

- No real count of open quotations. That needs the `quotation` table, which arrives in M4. M4 decides which statuses count as "open" and changes this endpoint.
- No real count of upcoming trip runs. That needs the `trip_run` table, which arrives in M6. M6 decides what "upcoming" means and changes this endpoint.
- No personal counts (for example "new leads assigned to me"), no charts, no trends over time, no money totals (revenue and profit are M6 reports).
- No lists of rows (latest leads and so on). The web links to `GET /admin/leads?status=new` for the list.
- No query parameters (no date range, no filters).
- No caching. Every call counts again from the database; with the expected number of leads this is one fast indexed query.
- No migration and no change to `src/auth/permissions.ts` (the key `dashboard:read` already exists from M2-02).

## Acceptance criteria

- AC-1 Given leads with status `new` (3), `in_discussion` (1), `quoted` (1) and `confirmed` (1), plus one soft-deleted lead with status `new` (`deletedAt` set), when a staff user calls `GET /api/v1/admin/dashboard`, then the response is `200` with `{ "newLeads": 3, "openQuotations": 0, "upcomingTripRuns": 0 }`.
- AC-2 Given no leads at all, when a staff user calls `GET /admin/dashboard`, then the response is `200` with all three counts `0`.
- AC-3 Given `new` leads from different sources (`website`, `whatsapp`), request types (`trip`, `general`) and assignees (none, the caller, another sales user), when a staff user calls `GET /admin/dashboard`, then every one of them is counted in `newLeads`. The count is the same for every staff user and does not depend on who is asking.
- AC-4 Given a dashboard showing `newLeads: 2`, when a `sales` user moves one of those leads to `in_discussion` and assigns it to themselves in the same `PATCH /admin/leads/:id`, then the next `GET /admin/dashboard` shows `newLeads: 1` (no cached value).
- AC-5 Given each staff role (`super_admin`, `sales`, `operations`, `accounts`), when they call `GET /admin/dashboard`, then the response is `200` with the same numbers. Given a `customer`, it is `403` "You do not have permission to do this". Signed out is `401` "Please sign in to continue". A deactivated staff user whose old cookie still exists is `401` "Your account is deactivated".
- AC-6 Given any successful call, then the body has exactly the three keys `newLeads`, `openQuotations` and `upcomingTripRuns`, each a whole number of `0` or more, with no wrapper and no lead data (no names, phones, emails or ids).
- AC-7 Given `npm run openapi:export`, then `openapi.json` contains `GET /api/v1/admin/dashboard` with operationId `getAdminDashboard`, tag `Admin dashboard`, the cookie security scheme, `200`/`401`/`403` responses, and an `AdminDashboardResponseDto` whose three fields are `integer` (not `number` or `object`) and required.

## Affected modules

- New module `src/dashboard/` (registered in `src/app.module.ts`):
  - `dashboard.module.ts`
  - `admin-dashboard.controller.ts`: `@Controller('admin/dashboard')`, one thin `GET` handler with `@RequirePermission('dashboard:read')`.
  - `dashboard.service.ts`: one `prisma.lead.count(...)` call, then builds the response with `0` for the other two counts.
  - `dto/admin-dashboard-response.dto.ts`: `AdminDashboardResponseDto` with Swagger `type: 'integer'` on each field.
- No `dashboard.logic.ts`: this slice has no rule or calculation beyond one database count. A logic file will be added in M4 or M6 if "open" or "upcoming" needs date or status rules (for example "upcoming" needs today's Pakistan date).
- Reused, not changed: `src/auth/permissions.ts` (`dashboard:read` is `ALL_STAFF`), `PermissionsGuard`, `@RequirePermission()`, `PrismaService`.
- `src/app.module.ts`: one import line for `DashboardModule`.
- Prisma models: `Lead` (read only, count). No migration.
- `openapi.json`: regenerated with `npm run openapi:export`.
- Tests: new `test/admin-dashboard.e2e-spec.ts`. `test/route-permissions.e2e-spec.ts` gets the new route in its expected list (every `/admin/*` route must carry a permission).

## API contract

### `GET /api/v1/admin/dashboard` (operationId `getAdminDashboard`, `dashboard:read`)

No request body, no query parameters. Swagger tag: `Admin dashboard`. The response is a plain object (no `data` wrapper), the same as `GET /me` and `GET /admin/leads/:id`.

Response `200` `AdminDashboardResponseDto`:

```json
{
  "newLeads": 12,
  "openQuotations": 0,
  "upcomingTripRuns": 0
}
```

| Field              | Type             | Meaning today                                                                   | Changes in |
| ------------------ | ---------------- | ------------------------------------------------------------------------------- | ---------- |
| `newLeads`         | integer, min `0` | Leads with status `new` that are not soft deleted, from every source and person | -          |
| `openQuotations`   | integer, min `0` | Always `0` (no quotations yet)                                                  | M4         |
| `upcomingTripRuns` | integer, min `0` | Always `0` (no trip runs yet)                                                   | M6         |

Status codes: `200`, `401`, `403`, `429`.

Swagger: `@ApiOperation({ operationId: 'getAdminDashboard' })`, `@ApiOkResponse({ type: AdminDashboardResponseDto })`; `@RequirePermission()` already adds the cookie scheme and the `401`/`403` responses (M2-02).

## Data and transaction behavior

- Table touched: `lead`, read only. One query: `count` where `status = 'new'` and `deletedAt IS NULL`. The existing `lead (status)` index (M2-04) serves it.
- No write, so no transaction. No money, no sequence numbers.
- Soft-deleted leads (`deletedAt` set) are never counted, the same as the leads inbox.
- The numbers are a snapshot at the moment of the request; two staff members opening the dashboard at the same time can see different numbers if a lead changed in between. That is expected.

## Authorization behavior

- Guarded by `PermissionsGuard` through `@RequirePermission('dashboard:read')`.
- Allowed: `super_admin`, `sales`, `operations`, `accounts` (all staff). All four get the same numbers. Every staff role can already read leads (`leads:read`), and will be able to read quotations and trip runs (`quotations:read`, `trip-runs:read`), so no count shows something a staff role cannot otherwise see.
- Forbidden: `customer` (`403`).
- Signed out: `401`. Deactivated: `401` (the guard checks `isActive` on every request, M2-02).
- Not a `/me` route and takes no user id; nothing depends on who the caller is.
- Throttled by the global default (60 requests per minute per IP per route); no stricter limit, because a session is required.

## Error behavior

All errors use the single error shape `{ statusCode, message, errors? }`.

| Status | When                         | `message`                                                                           |
| ------ | ---------------------------- | ----------------------------------------------------------------------------------- |
| 401    | No or expired session cookie | `Please sign in to continue`                                                        |
| 401    | The user is deactivated      | `Your account is deactivated`                                                       |
| 403    | The user is a `customer`     | `You do not have permission to do this`                                             |
| 429    | Global throttler limit       | (throttler default)                                                                 |
| 500    | The database query fails     | `Internal server error` (the project's client-safe message, never the driver error) |

There is no `400` (no input) and no `404` (no id in the path).

## Observability behavior

- No extra log line. The request logging interceptor (M0-04) already logs method, path, status, duration and the request id. The response holds only counts, so there is nothing personal to leak.
- A `403` from a customer produces the guard's existing warn line (permission key, role, user id, request id), as for every guarded route (M2-02).
- The request id from M0-04 is in the response header.

## Assumptions

- Notes for later milestones, not built here: M4 will probably count quotations in `draft` or `sent` whose `valid_until` has not passed; M6 will probably count trip runs in `planned` whose `start_date` is today or later (Pakistan calendar day). Those milestones decide and update this spec's table.

## Decisions (November 14th, 2026)

- Q1 "New leads" means every lead still in status `new` (nobody has started on it yet), of any age, source or assignee, not soft deleted. It matches `GET /admin/leads?status=new`, so the dashboard card links straight to that list (owner). The owner also asked that a lead must have an assignee once it leaves `new` (widened from `in_discussion` to every later status in R3). That rule changes `PATCH /admin/leads/:id`, not this endpoint, so it became its own task, `docs/specs/M2/M2-08-lead-assignee-required.spec.md` (merged first). AC-4 here sends an assignee with the status change, as M2-08 requires.
- Q2 `openQuotations` and `upcomingTripRuns` are `0` until M4 and M6, not `null`, as both milestone files say (owner). The web type stays `number`.
- Q3 All four staff roles see the same numbers (owner). A personal count, if wanted later, is a new field (for example `myNewLeads`), not a change to these three.

## Test evidence

Plan (filled before coding):

| AC   | Level      | File                                 | Test name                                                                                                               |
| ---- | ---------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| AC-1 | HTTP (e2e) | `test/admin-dashboard.e2e-spec.ts`   | `AC-1 counts only new, not deleted leads; quotations and trip runs are 0`                                               |
| AC-2 | HTTP (e2e) | `test/admin-dashboard.e2e-spec.ts`   | `AC-2 all counts are 0 when there are no leads`                                                                         |
| AC-3 | HTTP (e2e) | `test/admin-dashboard.e2e-spec.ts`   | `AC-3 new leads from every source, request type and assignee are counted, the same for every caller`                    |
| AC-4 | HTTP (e2e) | `test/admin-dashboard.e2e-spec.ts`   | `AC-4 moving a lead out of new lowers the next count`                                                                   |
| AC-5 | HTTP (e2e) | `test/admin-dashboard.e2e-spec.ts`   | `AC-5 every staff role gets 200` (4 roles); `AC-5 customer is 403`; `AC-5 signed out is 401`; `AC-5 deactivated is 401` |
| AC-6 | HTTP (e2e) | `test/admin-dashboard.e2e-spec.ts`   | `AC-6 the body has exactly the three whole-number counts and no lead data`                                              |
| AC-5 | HTTP (e2e) | `test/route-permissions.e2e-spec.ts` | existing route audit, with `GET /api/v1/admin/dashboard` added to the expected list                                     |
| AC-7 | HTTP (e2e) | `test/swagger-openapi.e2e-spec.ts`   | `AC-7 (M2-07) the dashboard operation and its integer fields are documented`                                            |

There is no unit test because there is no `*.logic.ts` in this slice (see Affected modules). Users for each role come from `signInAs(app, role)` in `test/helpers/auth-session.ts`, signed in once per file (`beforeAll`). Leads are built with the existing `createLead` factory in `test/factories/public-content.factory.ts`. The file calls `resetDatabase` from `test/helpers/test-database.ts` once in `beforeAll` (it empties every table, users included, so it runs before the role sign-ins), and each test then deletes only the lead rows (notes, items, leads) with the test Prisma client so the counts are exact. The deactivated case sets `isActive = false` with the test Prisma client on a dedicated user.

### Red (November 14th, 2026)

- `npx vitest run --config ./vitest.config.e2e.ts test/admin-dashboard.e2e-spec.ts test/swagger-openapi.e2e-spec.ts test/route-permissions.e2e-spec.ts`, run before any `src/dashboard/` code: 11 failed, 7 passed. The 9 dashboard tests failed with `expected 200 "OK", got 404 "Not Found"` (`403`/`401` expected for the customer, signed-out and deactivated cases, also `404`); the route audit failed because `/api/v1/admin/dashboard` was missing from the routes; the Swagger test failed because the operation was not documented.

### Green (November 14th, 2026)

- The same three files: 18 passed.
- `npm run openapi:export`: `openapi.json` gains `GET /api/v1/admin/dashboard` (`getAdminDashboard`, tag `Admin dashboard`, cookie security, `200`/`401`/`403`) and `AdminDashboardResponseDto` with three required `integer` fields (`minimum: 0`).
- Full `npm run ci:local`: lint, format check and typecheck clean; unit 27 files, 514 passed; e2e 20 files, 243 passed (9 new dashboard tests, the new Swagger test and the route audit); OpenAPI drift check clean.
