# M2-02 Roles guard and permissions

Status: implemented
Repo: api
Related spec: none (the web reads the result through M2-05 `GET /me` and the 401/403 shapes)
Drafted: November 9th, 2026
Approved: November 10th, 2026
Tests: first (unit + HTTP e2e), see Test evidence

## Goal

Give every later staff and customer endpoint one tested way to say "who may call this": a single permissions file that encodes the section 7 matrix, a guard that reads the Better Auth session on each request, a decorator that puts a permission on a route, and a test helper that signs in as each of the five roles.

## Non-goals

- No business endpoints. `GET /me` and `PATCH /me` are M2-05, `/admin/staff*` and invites are M2-03, `/admin/leads*` is M2-04, `/admin/dashboard` is M2-07.
- No way to change a user's role through the API (M2-03 invites; M2-06 seeds the first super admin).
- No session revocation on deactivation (M2-03 deactivates and revokes). This slice only refuses a deactivated user's existing session.
- No ownership checks for `:own` permissions. The guard only checks the role; each later service checks that the record belongs to the user (for example M5 booking requests, M6 expenses).
- No audit log entries (M7).
- No change to `/api/auth/*` (Better Auth's own routes) or to the public M1 endpoints.

## Acceptance criteria

- AC-1 Given `src/auth/permissions.ts`, when `hasPermission(role, key)` is called for every role and every key in the "Permission keys" table below, then it returns exactly the table's value (allowed or not), and an unknown role or key returns `false`.
- AC-2 Given a route protected by `@RequirePermission(key)`, when it is called without a session cookie, then the response is `401` in the standard error shape and the handler does not run.
- AC-3 Given a route protected by `@RequirePermission(key)`, when it is called with a cookie that is invalid, expired or signed out, then the response is `401` in the standard error shape.
- AC-4 Given a signed-in user whose role has the key, when the route is called, then the handler runs and the response is `200`.
- AC-5 Given a signed-in user whose role does not have the key, when the route is called, then the response is `403` in the standard error shape and the handler does not run. In particular a `customer` gets `403` on every staff-only probe route.
- AC-6 Given a signed-in `sales`, `operations` or `accounts` user, when a route needing `staff:update` is called, then the response is `403` (only `super_admin` may change staff roles).
- AC-7 Given a user who signed in and was then deactivated (`is_active = false`), when that user calls any protected route with the still-valid cookie, then the response is `401` with the message `Your account is deactivated` on every request.
- AC-8 Given a protected handler that uses `@CurrentUser()`, when it is called with `?userId=<someone else>` or a `userId` in the body, then the handler receives the session user's `id` and `role` and the client value is ignored.
- AC-9 Given the real `AppModule`, when the route audit test lists every controller route, then every route under `/api/v1/admin/*` and `/api/v1/me*` carries a permission, and no route under `/api/v1/public/*` or `/api/v1/health` does (they still answer without a cookie).
- AC-10 Given the test helper `signInAs(app, role)`, when it is called for each of the five roles, then it returns a logged-in Supertest agent whose `GET /api/auth/get-session` reports that role, without sending any real email.
- AC-11 Given a route with `@RequirePermission(key)`, when the Swagger document is built, then the operation lists cookie authentication and `401` and `403` responses in the error shape, and `openapi.json` gains only the cookie security scheme (no new paths).

## Affected modules

- `src/auth/permissions.ts` (new, pure: no Nest, no Prisma): `ROLES`, `STAFF_ROLES`, the `PERMISSIONS` table (key → roles) and `hasPermission(role, key)`. The only place role names appear.
- `src/auth/permissions.spec.ts` (new): table-driven unit test of every cell.
- `src/auth/permissions.guard.ts` (new): reads the session through `AuthService.auth.api.getSession`, refuses missing or inactive users, checks `hasPermission`, and puts the session user on the request.
- `src/auth/require-permission.decorator.ts` (new): `@RequirePermission(key)` sets the permission metadata, applies the guard and adds the Swagger cookie-auth and 401/403 decorators in one line.
- `src/auth/current-user.decorator.ts` (new): `@CurrentUser()` returns `{ id, role, email, name }` from the request.
- `src/auth/auth.types.ts` (new): `SessionUser` and `Role` types.
- `src/auth/auth.module.ts`: provide and export the guard.
- `src/auth/auth.ts`: the `role` field type list reuses `ROLES` from `permissions.ts` (no behavior change).
- `src/common/swagger.ts`: register the cookie security scheme (outside `src/auth`; one line).
- `test/helpers/auth-session.ts` (new): `signInAs(app, role, overrides?)`.
- `test/fixtures/rbac-probe.module.ts` (new, test only): a small controller with probe routes, imported only by the guard tests, so it never reaches `openapi.json`.
- `test/roles-guard.e2e-spec.ts` and `test/route-permissions.e2e-spec.ts` (new).
- `openapi.json`: regenerated (security scheme only).
- No Prisma schema change and no migration: `user.role` and `user.is_active` already exist from M2-01. No new dependency.

## API contract

No new business endpoint. What later endpoints get from this slice:

- **Decorator:** `@RequirePermission('leads:update')` on a controller method (or class). The key must exist in `PERMISSIONS`; TypeScript rejects unknown keys.
- **Request user:** `@CurrentUser() user: SessionUser` with `id`, `role`, `email`, `name`. `/me` routes use `user.id` and never a client-supplied id.
- **Errors** (same shape as every business endpoint, section 8):
  - `401` `{ "statusCode": 401, "message": "Please sign in to continue", "errors": [] }`
  - `401` `{ "statusCode": 401, "message": "Your account is deactivated", "errors": [] }`
  - `403` `{ "statusCode": 403, "message": "You do not have permission to do this", "errors": [] }`
- **Swagger:** each guarded operation gets `security: [{ cookie: [] }]` and documented `401`/`403` responses using the existing error DTO. The scheme is `apiKey` in a cookie named `better-auth.session_token` (`__Secure-` prefix in production; the browser sends it automatically through the web's rewrites).
- **Test probe routes** (test module only, under `/api/v1`): `GET admin/__probe/staff` (`staff:update`), `GET admin/__probe/leads` (`leads:read`), `PATCH admin/__probe/leads` (`leads:update`), `GET me/__probe` (`profile:read:own`, returns `@CurrentUser()`).

## Permission keys

Format `<resource>:<action>`, with `:own` when the role may only touch its own records (the later service checks ownership). SA = super_admin, S = sales, O = operations, A = accounts, C = customer.

| Section 7 row                         | Keys                                                                             | Roles                                                                       |
| ------------------------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Staff and roles                       | `staff:create/read/update/delete`                                                | SA                                                                          |
| Destinations, trips, hotels, vehicles | `content:read` / `content:create/update/delete`                                  | read SA S O A; write SA O                                                   |
| Vendors and rates                     | `vendors:read` / `vendors:create/update/delete`; `rates:cost-price`              | read SA S O A; write SA O; cost price SA only (decision 30)                 |
| Leads                                 | `leads:read` / `leads:create/update/delete`                                      | read SA S O A; write SA S                                                   |
| Quotations                            | `quotations:read` / `quotations:create/update/delete`; `quotations:read:own`     | read SA S O A; write SA S; own C                                            |
| Booking requests                      | `booking-requests:read/create/update` / `:delete`; `:create:own`, `:read:own`    | read SA S O A; create/update SA S O; delete SA; own C                       |
| Reviews                               | `reviews:read`, `reviews:update` (moderate), `reviews:create/delete`; `:own` x4  | read SA S O; update SA S; create/delete SA; own create/read/update/delete C |
| Trip runs                             | `trip-runs:read` / `trip-runs:create/update/delete`                              | read SA S O A; write SA O                                                   |
| Expenses                              | `expenses:create/read/update/delete`; `expenses:read:own`, `expenses:update:own` | SA A all four; O `expenses:create` + the two `:own` keys                    |
| Payments                              | `payments:read` / `payments:create/update/delete`; `payments:read:own`           | read SA S A; write SA A; own C; O none (decision 29)                        |
| Reports                               | `reports:read`, `reports:read:trip`                                              | `reports:read` SA A; `reports:read:trip` SA O A                             |
| Audit log                             | `audit-log:read`                                                                 | SA                                                                          |
| Extra (not in section 7)              | `profile:read:own`, `profile:update:own`; `dashboard:read`                       | profile all five roles; dashboard SA S O A (milestone M2: "staff")          |

## Data and transaction behavior

- Read only. The guard reads the session and user through Better Auth's `getSession` (one database read per request; Better Auth's cookie cache stays off so a deactivation takes effect on the next request).
- No tables, migrations, transactions, sequence numbers or soft deletes are touched.
- Test helper: signs up through `/api/auth/sign-up/email`, then sets `email_verified = true`, `role` and (optionally) `is_active` with the test Prisma client, then signs in. This is the only place a role is set directly, and only on the test database.

## Authorization behavior

- A route is protected only by `@RequirePermission(key)`. Order per request: the global `ThrottlerGuard`, then the permissions guard: no or bad session → `401`; `is_active = false` → `401`; role lacks key → `403`; otherwise the handler runs.
- Role names live only in `src/auth/permissions.ts`. Controllers and services use keys.
- `super_admin`: every non-`:own` key plus the `profile:*:own` keys; it does not get the customer and operations `:own` keys because it already has the full ones. `sales`, `operations`, `accounts`, `customer`: exactly the table above.
- `customer` holds no key used by `/admin/*` routes, so every admin route answers `403` to customers.
- `/me` routes use `profile:*:own` (or another `:own` key) and `@CurrentUser()`; the client never sends a user id.
- Public (`/api/v1/public/*`) and health routes stay without a guard; the route audit test (AC-9) fails if an admin or `/me` route forgets its decorator.
- `/api/auth/*` is not touched (Better Auth middleware, outside Nest guards).

## Error behavior

- `401 Please sign in to continue`: no cookie, unknown, expired or revoked session.
- `401 Your account is deactivated`: valid session, `is_active = false`. The web treats it as "signed out" and shows the message on the login page.
- `403 You do not have permission to do this`: signed in, role lacks the key. The message never names the missing key or the roles.
- `429`: unchanged; the global throttler runs before the guard.
- A Better Auth failure while reading the session (for example the database is down) is not turned into `401`; it surfaces as the existing `500`/`503` handling, so an outage never looks like a logout.

## Observability behavior

- The existing one-line request log already records method, path, status and request id for `401` and `403`.
- On `403` the guard logs one `warn` line: `Permission denied key=<key> role=<role> userId=<uuid> requestId=<id>`. No email, name, phone or cookie value.
- On `401` nothing extra is logged (normal for signed-out visitors).
- No audit log entry (M7).

## Assumptions

- Matrix choices that section 7 leaves open: "moderate" reviews is `reviews:update`; operations' expense rule "CRU (own entries; no delete)" becomes `expenses:create` plus `expenses:read:own` and `expenses:update:own`; operations' "reports (trip level)" is a separate `reports:read:trip` key. M6 can change one line in `permissions.ts` if its spec reads them differently.
- Profile and dashboard keys are added although section 7 has no row for them (milestone M2 lists `/me` as "any logged-in" and `/admin/dashboard` as "staff").
- Email verification is not checked by the guard: email/password users cannot get a session before verifying (M2-01), and social providers verify the email themselves.

## Decisions (November 10th, 2026)

1. **Protection is opt-in per route.** Each guarded route gets `@RequirePermission(key)`; the route audit test (AC-9) fails CI when an `/admin/*` or `/me*` route has none. Public and health controllers stay unchanged. (Owner accepted the agent recommendation.)
2. **Decorator: `@RequirePermission(key)`** with permission keys, never role names (owner).
3. **Deactivated user with a live session gets `401 Your account is deactivated`** on every request, so the web signs the user out (owner).
4. **The full section 7 matrix is encoded now** in `permissions.ts`, with the three readings under Assumptions. Later slices only pick a key; changing a reading later is one line plus its unit test. (Owner accepted the agent recommendation.)

## Test evidence

Plan (red and green results are added during Prompt B):

| AC    | Level      | File                                 | Test name                                                                        |
| ----- | ---------- | ------------------------------------ | -------------------------------------------------------------------------------- |
| AC-1  | Unit       | `src/auth/permissions.spec.ts`       | `hasPermission matches the section 7 matrix for <role> / <key>` (table-driven)   |
| AC-1  | Unit       | `src/auth/permissions.spec.ts`       | `hasPermission returns false for an unknown role or key`                         |
| AC-2  | HTTP (e2e) | `test/roles-guard.e2e-spec.ts`       | `AC-2 returns 401 without a session cookie`                                      |
| AC-3  | HTTP (e2e) | `test/roles-guard.e2e-spec.ts`       | `AC-3 returns 401 for an invalid or signed-out session`                          |
| AC-4  | HTTP (e2e) | `test/roles-guard.e2e-spec.ts`       | `AC-4 allows <role> on <probe>` (each allowed role per probe route)              |
| AC-5  | HTTP (e2e) | `test/roles-guard.e2e-spec.ts`       | `AC-5 forbids <role> on <probe>` (each forbidden role per probe, incl. customer) |
| AC-6  | HTTP (e2e) | `test/roles-guard.e2e-spec.ts`       | `AC-6 only super_admin passes staff:update`                                      |
| AC-7  | HTTP (e2e) | `test/roles-guard.e2e-spec.ts`       | `AC-7 rejects a deactivated user on every request with a live session`           |
| AC-8  | HTTP (e2e) | `test/roles-guard.e2e-spec.ts`       | `AC-8 CurrentUser ignores a userId sent by the client`                           |
| AC-9  | HTTP (e2e) | `test/route-permissions.e2e-spec.ts` | `AC-9 every admin and me route has a permission; public routes have none`        |
| AC-10 | HTTP (e2e) | `test/roles-guard.e2e-spec.ts`       | `AC-10 signInAs returns a session with the requested role`                       |
| AC-11 | HTTP (e2e) | `test/roles-guard.e2e-spec.ts`       | `AC-11 documents cookie auth and 401/403 on guarded operations`                  |

Role coverage: the four probe routes x five roles (allowed or forbidden each) plus one signed-out case per route.

### Red (tests written before the code)

- `npm run test:unit -- src/auth/permissions.spec.ts` → `FAIL src/auth/permissions.spec.ts (0 test)`, `Error: Cannot find module './permissions.js' imported from .../src/auth/permissions.spec.ts`.
- `npm run test:e2e -- test/roles-guard.e2e-spec.ts` → `FAIL test/roles-guard.e2e-spec.ts (0 test)`, `Error: Cannot find module '../src/auth/permissions.js' imported from .../test/roles-guard.e2e-spec.ts`.
- `test/route-permissions.e2e-spec.ts` imports the same missing module; it was not run separately before `permissions.ts` existed.
- First green run of the guard tests: 14 of 15 passed. AC-11 failed on `expect(exported.components.securitySchemes?.[schemeName]).toBeDefined()` because `openapi.json` had not been regenerated yet; after `npm run openapi:export` it passed.

### Green

- `npm run test:unit` → 22 files, 477 tests passed (287 of them in `permissions.spec.ts`: 57 keys x 5 roles, the key-set check and the unknown role/key cases).
- `npm run test:e2e` → 13 files, 165 tests passed, including `roles-guard.e2e-spec.ts` (15) and `route-permissions.e2e-spec.ts` (1).
- `npm run lint`, `npm run format:check` and `npm run typecheck` pass with no warnings.
- `npm run openapi:export`: `openapi.json` gains only `components.securitySchemes["better-auth-session"]` (`apiKey`, `in: cookie`, name `better-auth.session_token`); no paths change.
