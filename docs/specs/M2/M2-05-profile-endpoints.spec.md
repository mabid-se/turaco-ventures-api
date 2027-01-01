# M2-05 Profile endpoints

Status: implemented
Approved: November 13th, 2026
Repo: api
Related spec: web `M2-00-auth-client-and-rewrites` (session from `GET /me`) and web `M2-07-profile-page` (`/account/profile`)
Drafted: November 13th, 2026
Tests: first (unit + HTTP e2e), see Test evidence
Notes: `docs/specs/M2/m2-05-profile-endpoints.notes.md` (owner Q&A)

## Goal

Give every signed-in user (staff and customers) two endpoints about themselves: `GET /me` returns who they are (id, name, email, phone, role, active flag), which the web uses as its session source for layouts and menus; `PATCH /me` lets them change their own name and phone. The user is always the one from the session cookie, never an id sent by the client.

## Non-goals

- No change of email, password, avatar image or account deletion. Those stay on Better Auth's own routes (`/api/auth/change-email`, `/api/auth/change-password`, `/api/auth/delete-user`; see `docs/reference/auth-endpoints.md` section 5).
- No change of `role` or `isActive` through `/me`; only the super admin changes those (`PATCH /admin/staff/:id`, M2-03).
- No list of permission keys in the `GET /me` response. The web shows menus from `role` only (web decision D1: the API enforces roles, the web only hides menus).
- No other `/me/*` routes (`/me/quotes`, `/me/booking-requests`, `/me/payments`, `/me/reviews` are M5).
- No matching of a customer account to earlier leads by phone (M5).
- No audit log table entry (M7); this slice writes one log line per change instead.
- No database migration: `user.name` and `user.phone` already exist (M2-01).
- No change to Better Auth's other user fields; it can still change `name` and `image` through its own `update-user` route.

## Acceptance criteria

- AC-1 Given a signed-in user of any of the five roles, when they call `GET /me`, then the response is `200` with their own `id`, `name`, `email`, `emailVerified`, `image`, `phone`, `role`, `isActive` and `createdAt` (UTC ISO string), read fresh from the database, and no other user's data. Session tokens, password hashes and account rows are never in the response.
- AC-2 Given a signed-in user, when they call `PATCH /me` with `{ "name": "  Ayesha Khan  " }`, then the response is `200` with the full `GET /me` shape, `name` is saved trimmed (`Ayesha Khan`), and their phone is unchanged.
- AC-3 Given a signed-in user, when they call `PATCH /me` with `{ "countryCode": "+92", "phoneNumber": "0300 1234567" }`, then the phone is saved and returned in E.164 form (`+923001234567`) using the same `normalizePhone` helper as the quote form, and their name is unchanged.
- AC-4 Given a user with a phone, when they call `PATCH /me` with `{ "phoneNumber": null }`, then the phone is removed (`phone: null`) and the response is `200`.
- AC-5 Given a signed-in user, when `PATCH /me` sends an invalid body, then the response is `400` in the standard error shape with a field error and nothing is saved: an empty body (or only unknown fields) is `400` with "Send at least one of name or phone"; a name that is empty after trimming or longer than 100 characters is `400` on `name`; a `phoneNumber` without `countryCode` (or the other way round) is `400` on the missing field; a phone that `normalizePhone` refuses (too short, too long, no digits) is `400` on `phoneNumber` with its message.
- AC-6 Given a signed-in customer, when `PATCH /me` also sends `role: "super_admin"`, `isActive: false`, `email`, `emailVerified`, `id` or `userId`, then those fields are ignored (stripped by the global validation pipe): the role, active flag and email in the database are unchanged and only the user's own row is updated.
- AC-7 Given two signed-in users A and B, when A calls `PATCH /me`, then only A's row changes and B's `GET /me` still shows B's own name and phone.
- AC-8 Given each of the five roles (`super_admin`, `sales`, `operations`, `accounts`, `customer`), when they call `GET /me` and `PATCH /me`, then both are allowed (`200`); signed out is `401` "Please sign in to continue" on both; a deactivated user whose old cookie still exists is `401` "Your account is deactivated" on both.
- AC-9 Given a successful `PATCH /me`, then the API writes one log line with the user id, the names of the fields that changed (`name`, `phone`) and the request id, and never the name or phone values or the email.
- AC-10 Given a signed-in user, when they call Better Auth's `POST /api/auth/update-user` with a `phone`, or sign up through `POST /api/auth/sign-up/email` with a `phone`, then Better Auth answers `400` ("phone is not allowed to be set") and no phone is saved; `update-user` with only `name` still works. `PATCH /me` is the only way to set a phone.

## Affected modules

- New module `src/profile/` (registered in `src/app.module.ts`):
  - `profile.module.ts`
  - `me.controller.ts`: `@Controller('me')`, two thin handlers.
  - `profile.service.ts`: reads and updates the session user's row through `PrismaService`.
  - `profile.logic.ts` (pure): turns the validated DTO into the update (`name` trimmed, phone normalized or `null`, "at least one field" and "phone fields come together" checks, list of changed field names for the log). Unit tested first.
  - `profile.mapper.ts`: Prisma user row to `MeResponseDto` (dates to ISO strings).
  - `dto/me-response.dto.ts`, `dto/update-me.dto.ts`.
- Reused, not changed: `src/auth/permissions.ts` (the keys `profile:read:own` and `profile:update:own` already exist for all five roles), `PermissionsGuard`, `@RequirePermission()`, `@CurrentUser()`, `src/common/phone/phone.logic.ts` (`normalizePhone`).
- `src/app.module.ts`: one import line for `ProfileModule`.
- `src/auth/auth.ts`: one line, `phone` in `USER_FIELDS` changes from `input: true` to `input: false` (owner approved, Q2), so Better Auth's own routes can no longer set a phone. The covering test goes in `test/auth.e2e-spec.ts`.
- Prisma models: `User` (read and update `name`, `phone`). No migration.
- `openapi.json`: regenerated with `npm run openapi:export`.
- Tests: `src/profile/profile.logic.spec.ts`, `test/profile.e2e-spec.ts`. `test/route-permissions.e2e-spec.ts` covers the new routes automatically (every route must carry a permission).

## API contract

Both routes are under the base path, so the full paths are `/api/v1/me`. The responses are plain objects (no `data` wrapper), the same as `GET /admin/leads/:id`. Swagger tag: `Me`.

### `GET /me` (operationId `getMe`, `profile:read:own`)

Response `200` `MeResponseDto`:

```json
{
  "id": "0b7c6a3e-0000-4000-8000-000000000001",
  "name": "Ayesha Khan",
  "email": "ayesha@example.com",
  "emailVerified": true,
  "image": null,
  "phone": "+923001234567",
  "role": "sales",
  "isActive": true,
  "createdAt": "2026-11-11T09:30:00.000Z"
}
```

| Field           | Type                                                              | Notes                                                                    |
| --------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `id`            | string (uuid)                                                     |                                                                          |
| `name`          | string                                                            |                                                                          |
| `email`         | string                                                            |                                                                          |
| `emailVerified` | boolean                                                           | The web can show a "verify your email" hint                              |
| `image`         | string or null                                                    | Avatar URL, set by Google or Facebook sign-in                            |
| `phone`         | string or null                                                    | E.164, for example `+923001234567`                                       |
| `role`          | enum `super_admin`, `sales`, `operations`, `accounts`, `customer` | The web shows admin menus when the role is not `customer`                |
| `isActive`      | boolean                                                           | Always `true` here, because the guard refuses deactivated users with 401 |
| `createdAt`     | string (UTC ISO)                                                  |                                                                          |

Status codes: `200`, `401`, `429`.

### `PATCH /me` (operationId `updateMe`, `profile:update:own`)

Request `UpdateMeDto` (all fields optional, at least one of name or phone required):

| Field         | Type           | Rules                                                                                                       |
| ------------- | -------------- | ----------------------------------------------------------------------------------------------------------- |
| `name`        | string         | Trimmed first, then 1 to 100 characters (same rule as accepting a staff invite)                             |
| `countryCode` | string         | Same rule as the quote form (for example `+92`); required when `phoneNumber` is a string                    |
| `phoneNumber` | string or null | Same rule as the quote form (`0300 1234567`); required when `countryCode` is sent; `null` removes the phone |

```json
{ "name": "Ayesha Khan", "countryCode": "+92", "phoneNumber": "0300 1234567" }
```

Response `200` `MeResponseDto` (the updated user, same shape as `GET /me`).

Status codes: `200`, `400`, `401`, `429`.

Swagger: `@ApiOkResponse`, `@ApiBadRequestResponse`, `@ApiUnauthorizedResponse` on both handlers (only `ApiOk` and `ApiUnauthorized` on `GET`).

## Data and transaction behavior

- Table touched: `user` only. `GET /me` is one `findUnique` by the session user's id. `PATCH /me` is one `update` of `name` and/or `phone` on that row, `where: { id: sessionUser.id }`; `updatedAt` changes automatically.
- One single-row update needs no explicit transaction (a single SQL statement is already all-or-nothing). No money and no sequence numbers are involved.
- `phone` is not unique: two accounts may share a number (for example a family phone). No index or constraint changes.
- No soft delete applies; the user row is never deleted here.
- Better Auth reads the user from the database on every request (no cookie cache, M2-02), so the next `GET /me` and the next `getSession` call already show the new name.

## Authorization behavior

- Both routes are guarded by `PermissionsGuard` through `@RequirePermission()`: `GET /me` needs `profile:read:own`, `PATCH /me` needs `profile:update:own`. Both keys are held by all five roles: `super_admin`, `sales`, `operations`, `accounts` and `customer`. No role is forbidden.
- Ownership: the user id always comes from `@CurrentUser()` (the session). The DTO has no id field, and any `id`, `userId`, `role`, `isActive`, `email` or `emailVerified` in the body is stripped by the global `ValidationPipe` (`whitelist: true`).
- Signed out: `401`. Deactivated: `401` (the guard checks `isActive` on every request, M2-02).
- Not public: neither route is throttled more strictly than the global default, because both need a valid session.

## Error behavior

All errors use the single error shape `{ statusCode, message, errors? }`.

| Status | When                                                         | `message`                     | `errors`                                                                                   |
| ------ | ------------------------------------------------------------ | ----------------------------- | ------------------------------------------------------------------------------------------ |
| 400    | Empty body, or only unknown fields                           | `Validation failed`           | `[{ field: "name", message: "Send at least one of name or phone" }]`                       |
| 400    | `name` empty after trimming or over 100 characters, not text | `Validation failed`           | `[{ field: "name", message: ... }]`                                                        |
| 400    | `phoneNumber` sent as text without `countryCode`             | `Validation failed`           | `[{ field: "countryCode", message: "Country code is required" }]`                          |
| 400    | `countryCode` sent without `phoneNumber`                     | `Validation failed`           | `[{ field: "phoneNumber", message: "Phone number is required" }]`                          |
| 400    | `normalizePhone` refuses the number                          | `Validation failed`           | `[{ field: "phoneNumber", message: "Phone number is too short" }]` (or its other messages) |
| 401    | No or expired session cookie                                 | `Please sign in to continue`  |                                                                                            |
| 401    | The user is deactivated                                      | `Your account is deactivated` |                                                                                            |
| 429    | Global throttler limit                                       | (throttler default)           |                                                                                            |

There is no `403` (every role is allowed) and no `404` (the user is the session user; if the row disappeared between the guard and the service, the service answers `401` "Please sign in to continue").

## Observability behavior

- `PATCH /me` logs one info line through Nest's `Logger`: `Profile updated userId=<uuid> fields=name,phone requestId=<id>`. Only field names, never the name or phone values, never the email.
- `GET /me` writes no extra line (the request logging interceptor already logs method, path, status and duration).
- The request id from M0-04 is in every response header and in the log line.

## Assumptions

- The web profile page uses the same phone input as the quote form (a country code plus a number), so `PATCH /me` takes `countryCode` + `phoneNumber` and the API stores one E.164 string, the same way leads store phones. (Decided, see Q1 under Decisions.)
- `role` and `isActive` stay in the response even though the web could get them from Better Auth's own session, so the web has one source for "who am I" (decision 26).
- A `PATCH /me` that sends the current values is still `200` and still logs the field names sent; there is no "nothing changed" special case.

## Decisions (November 13th, 2026)

- Q1 Phone input shape: `PATCH /me` takes the quote form's pair, `countryCode` + `phoneNumber`, normalized with `normalizePhone` and stored as one E.164 string (owner).

- Q2 Phone through Better Auth: `phone` becomes `input: false` in `src/auth/auth.ts`, so Better Auth's `update-user` and sign-up refuse a phone with `400` and `PATCH /me` is the only, normalized way to set it (owner). Sign-up no longer takes a phone; the web register page does not send one.
- Q3 Removing a phone: allowed with `{ "phoneNumber": null }` (owner). Phone is optional everywhere else, and each lead keeps its own copy of the phone, so clearing the profile phone loses no lead data.

## Test evidence

Results (November 13th, 2026):

| AC    | Level      | File                                | Test name                                                                                                                  |
| ----- | ---------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| AC-2  | Unit       | `src/profile/profile.logic.spec.ts` | `buildProfileUpdate trims the name and leaves the phone out when not sent`                                                 |
| AC-3  | Unit       | `src/profile/profile.logic.spec.ts` | `buildProfileUpdate normalizes countryCode + phoneNumber to E.164`                                                         |
| AC-4  | Unit       | `src/profile/profile.logic.spec.ts` | `buildProfileUpdate turns phoneNumber null into phone null`                                                                |
| AC-5  | Unit       | `src/profile/profile.logic.spec.ts` | `buildProfileUpdate refuses an empty update, half a phone pair and a phone normalizePhone refuses` (table-driven)          |
| AC-9  | Unit       | `src/profile/profile.logic.spec.ts` | `changedProfileFields lists only name and/or phone`                                                                        |
| AC-1  | HTTP (e2e) | `test/profile.e2e-spec.ts`          | `AC-1 GET /me returns the session user's own profile and no secrets`                                                       |
| AC-2  | HTTP (e2e) | `test/profile.e2e-spec.ts`          | `AC-2 PATCH /me saves a trimmed name and keeps the phone`                                                                  |
| AC-3  | HTTP (e2e) | `test/profile.e2e-spec.ts`          | `AC-3 PATCH /me saves the phone in E.164 and keeps the name`                                                               |
| AC-4  | HTTP (e2e) | `test/profile.e2e-spec.ts`          | `AC-4 PATCH /me with phoneNumber null removes the phone`                                                                   |
| AC-5  | HTTP (e2e) | `test/profile.e2e-spec.ts`          | `AC-5 400 for empty body, bad name, half a phone pair and a refused phone; nothing saved`                                  |
| AC-6  | HTTP (e2e) | `test/profile.e2e-spec.ts`          | `AC-6 role, isActive, email, id and userId in the body are ignored`                                                        |
| AC-7  | HTTP (e2e) | `test/profile.e2e-spec.ts`          | `AC-7 a PATCH by one user never changes another user`                                                                      |
| AC-8  | HTTP (e2e) | `test/profile.e2e-spec.ts`          | `AC-8 all five roles may GET and PATCH /me` (2 routes x 5 roles); `AC-8 signed out is 401`; `AC-8 deactivated user is 401` |
| AC-9  | HTTP (e2e) | `test/profile.e2e-spec.ts`          | `AC-9 the update log line has the user id and field names, never the name, phone or email`                                 |
| AC-10 | HTTP (e2e) | `test/auth.e2e-spec.ts`             | `AC-10 (M2-05) Better Auth update-user and sign-up refuse a phone; update-user with only a name still works`               |

Users for each role come from `signInAs(app, role)` in `test/helpers/auth-session.ts`; each role signs in once per file (`beforeAll`), as in M2-04, because Better Auth hashes every test password. Each test resets the name and phone it changed through the test Prisma client so tests stay independent. The deactivated case sets `isActive = false` with the test Prisma client on a dedicated user. The route audit in `test/route-permissions.e2e-spec.ts` must stay green with the two new routes.

### Red (November 13th, 2026)

- `npx vitest run src/profile/profile.logic.spec.ts`: `Cannot find module './profile.logic.js'` (6 tests, the rules did not exist yet).
- `npx vitest run --config ./vitest.config.e2e.ts test/profile.e2e-spec.ts`: 11 tests, 11 failed; every request answered `404` because `/api/v1/me` did not exist. Run before any `src/profile/` code was written.
- The `AC-10 (M2-05)` auth test was run red by temporarily putting `phone` back to `input: true`: `expected 200 to be 400` on sign-up with a phone, then green again with `input: false`.

### Green (November 13th, 2026)

- `npm run test:unit`: 25 files, 506 tests passing (6 new in `profile.logic.spec.ts`).
- `npm test`: 17 e2e files, 219 tests passing, including the 11 new profile tests, the new AC-10 auth test and the route audit with `/api/v1/me` (GET and PATCH) in its expected list.
- `npm run lint`, `npm run format:check`, `npm run typecheck`: clean.
- `npm run openapi:export`: `openapi.json` gains `/api/v1/me` (`getMe`) and `/api/v1/me` (`updateMe`) with the `MeResponseDto` and `UpdateMeDto` schemas.
- Status set to implemented.
