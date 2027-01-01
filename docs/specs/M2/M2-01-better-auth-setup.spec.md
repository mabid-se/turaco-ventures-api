# M2-01 Better Auth setup

Status: implemented
Repo: api
Related spec: none
Drafted: November 8th, 2026
Approved: November 9th, 2026
Revised: November 9th, 2026 (auth OpenAPI docs)
Tests: first (unit + HTTP e2e), see Test evidence

## Goal

Set up Better Auth for the API with email/password login, Google login, Facebook login, email verification and password reset, so M2 can build role-protected staff endpoints on top of a real session system.

## Non-goals

- No `@Roles()` guard work or permissions matrix enforcement (M2-02).
- No staff invite flows or role assignment by invite (M2-03).
- No `/me` profile endpoints (M2-05).
- No leads inbox endpoints (`/admin/leads*`) yet (M2-04).
- No first super admin seed in this slice (M2-06).
- No frontend page work in `turaco-web`.

## Acceptance criteria

- AC-1 Given the app starts in runtime mode, when auth is initialized, then Better Auth routes are mounted under `/api/auth/*` and the existing M1 public endpoints still behave the same.
- AC-2 Given a new visitor signs up with email and password, when signup succeeds, then one `user` row is created with default `role = customer` and `is_active = true`.
- AC-3 Given an email that already exists, when signup is attempted again, then no second user is created and the endpoint returns a safe conflict/validation response.
- AC-4 Given an existing email/password user with an unverified email, when sign-in is attempted, then sign-in is rejected until email verification is completed.
- AC-5 Given Google or Facebook login succeeds, when Better Auth creates or links the identity, then the resulting app user is `role = customer` (never a staff role by default).
- AC-6 Given a user asks for password reset, when a valid reset token is submitted with a new password, then the password is updated and the old password no longer works.
- AC-7 Given a user asks for email verification, when the verification token is confirmed, then the user becomes verified and can sign in with email/password.
- AC-8 Given a user has `is_active = false`, when that user tries to sign in (email or social), then authentication is rejected.
- AC-9 Given required auth environment variables for the active environment are missing or invalid (Better Auth secret and base URL in development/production; Resend key/sender and OAuth client id/secret in production), when the app boots, then startup fails with safe config errors (names/reasons only, no secrets).
- AC-10 Given this slice is complete, when M2-02 starts, then guards can read the authenticated user id and role from the Better Auth session context without custom token parsing.
- AC-11 Given the app runs outside production, when a developer opens `/api/docs` or requests `/api/auth/open-api/generate-schema`, then the auth endpoints are browsable with Better Auth's request/response schemas, while `openapi.json` still contains only business endpoints. In production the auth schema endpoint is absent.

## Affected modules

- `package.json` / `package-lock.json`: add Better Auth runtime dependency (and only required provider/email integration packages).
- `prisma/schema.prisma`: add auth/access models (`user`, `account`, `session`, verification/reset token table required by Better Auth) and user role enum; connect existing nullable `lead.user_id`, `lead.assigned_to_id` and `lead_note.author_id` to `user`.
- `prisma/migrations/<timestamp>_m2_01_better_auth_setup/*`: new migration for auth tables and foreign keys.
- `src/auth/*` (new module): Better Auth server config, Nest integration, and helper(s) to read session user in later guarded routes.
- `src/auth/auth.logic.ts` (new): pure rule for exposing auth docs only outside production.
- `src/common/swagger.ts`: list Better Auth's generated schema as a second source in the existing Swagger UI outside production.
- `src/app.module.ts` and bootstrapping wiring: include `AuthModule` and mount auth handler routes.
- `src/config/config.logic.ts`, `src/config/config.types.ts`, `src/config/app-config.service.ts`: validate and expose auth/env settings.
- `.env.example`: document new auth and OAuth variables.
- `test/auth.e2e-spec.ts` (new) and auth test helpers/factories under `test/helpers` and/or `test/factories`.
- `openapi.json`: regenerated only if API docs output changes.
- `docs/PROGRESS.md`: mark slice completion after implementation.

## API contract

This slice exposes Better Auth endpoints under `/api/auth/*` (outside `/api/v1`), managed by Better Auth.

Planned route group (subject to final route names from Better Auth docs and chosen integration):

- Email/password signup
- Email/password sign-in
- Sign-out
- Get current session
- Request password reset + submit reset token
- Request email verification + verify token
- Social login start/callback for Google and Facebook

Contract notes for this slice:

- No new business endpoint under `/api/v1/admin/*` or `/api/v1/me/*` in M2-01.
- Cookies/sessions are the login mechanism (no custom JWT implementation in this repo).
- OAuth callback URLs must work in local and production environments.
- Email/password login requires verified email first.
- `/api/auth/*` keeps Better Auth's native response/error bodies (no wrapper to the project's business-endpoint error shape in this slice).
- Swagger/OpenAPI remains the source of truth for business endpoints; Better Auth managed routes may stay outside Swagger if the integration does not auto-document them.
- Revision 1: Better Auth's official `openAPI()` plugin generates its auth schema at `/api/auth/open-api/generate-schema`. Outside production, `/api/docs` lists that URL as a second source named "Auth"; the plugin's own Scalar UI is disabled because Helmet's CSP blocks its CDN script. `openapi.json` and `/api/docs-json` still contain only business endpoints.

## Data and transaction behavior

- New migration: `<timestamp>_m2_01_better_auth_setup`.
- New auth tables are created in Postgres through Prisma migration (no direct SQL outside migration files).
- `user.role` defaults to `customer`; `is_active` defaults to `true`; email starts unverified.
- Existing nullable lead/user link fields (`lead.user_id`, `lead.assigned_to_id`, `lead_note.author_id`) are connected to `user` with nullable foreign keys (no backfill required).
- Auth writes are owned by Better Auth adapter flows; no money or sequence-number logic is touched.
- No destructive migration in this slice.

## Authorization behavior

- `/api/auth/*` is public for login/signup/token flows, with session checks where required by Better Auth endpoints.
- New public signups always create `customer` users.
- Email/password sign-in requires verified email.
- Staff roles are not granted by signup or social login; staff role assignment remains a later M2 slice.
- Inactive users (`is_active = false`) are rejected during auth flows.
- Existing M1 public endpoints stay public and unchanged.
- Auth docs are exposed only outside production; the production auth schema endpoint does not exist.

## Error behavior

- Invalid auth input returns `400`.
- Not logged in/invalid session returns `401`.
- Existing email on signup returns conflict/validation error without leaking account details.
- Unverified email/password accounts receive a safe auth failure and are guided to verify first.
- Invalid/expired verification or reset token returns a safe `400`/`401` style auth error.
- OAuth failure/cancel returns safe auth error output and does not create partial users.
- Errors must not expose passwords, tokens, provider secrets or connection strings.
- Note: for `/api/auth/*`, response/error body format follows Better Auth's native contract.

## Observability behavior

- Keep one request log line per request via existing middleware/interceptor.
- Add auth-level logs only for high-level events (signup success/failure, login success/failure, reset requested/completed), never logging raw passwords, tokens, OAuth codes, or personal data beyond minimal identifiers needed for debugging.
- No audit-log write in this slice (audit log is M7).
- Preserve `x-request-id` propagation so auth failures can be traced in logs.

## Dependencies

- Better Auth package(s) for NestJS + Prisma integration.
- Resend for verification/reset emails.
- OAuth app credentials for Google and Facebook.

## Assumptions

- Session cookies are preferred over a custom JWT layer because Better Auth already manages session lifecycle and provider flows.
- Role checks for `/admin/*` are intentionally deferred to M2-02 so this slice stays focused on authentication.

## Decisions (owner confirmed November 9th, 2026)

1. Email provider for M2-01 is **Resend**.
2. Email/password sign-in is blocked until email verification completes.
3. `/api/auth/*` keeps **Better Auth native** response and error bodies.
4. Auth route base stays **`/api/auth/*`** (outside `/api/v1`).
5. Required dependency additions for Better Auth + Prisma + Google + Facebook + Resend are approved.
6. Better Auth is mounted as Express middleware at `/api/auth`, not as a Nest controller, because the global `/api/v1` prefix and the project error/response wrappers must not touch its native contract.
7. `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` are required in development and production; Resend and OAuth credentials are required in production and optional in development so a new machine can boot without them.
8. In `NODE_ENV=test`, the email sender records verification/reset messages in memory so the HTTP tests exercise the real Better Auth flows without calling Resend.
9. Revision 1: auth schemas are exposed through Better Auth's `openAPI()` plugin (`disableDefaultReference: true`) only outside production, and the existing Swagger UI lists the schema as a second source. `openapi.json` stays business-only so the web client generator never receives mixed OpenAPI 3.0/3.1 documents.

## Test evidence

Tests were written first and failed on the missing behavior, then passed after implementation.

| AC    | Level      | File                              | Test name / check                                                                 |
| ----- | ---------- | --------------------------------- | --------------------------------------------------------------------------------- |
| AC-1  | HTTP (e2e) | `test/auth.e2e-spec.ts`           | `AC-1 mounts auth routes without changing the public M1 endpoints`                |
| AC-2  | HTTP (e2e) | `test/auth.e2e-spec.ts`           | `AC-2 creates a customer user with active status on email signup`                 |
| AC-3  | HTTP (e2e) | `test/auth.e2e-spec.ts`           | `AC-3 does not create a second user for a duplicate email`                        |
| AC-4  | HTTP (e2e) | `test/auth.e2e-spec.ts`           | `AC-4 blocks email/password sign-in before verification`                          |
| AC-5  | HTTP (e2e) | `test/auth.e2e-spec.ts`           | `AC-5 enables Google and Facebook social sign-in`                                 |
| AC-6  | HTTP (e2e) | `test/auth.e2e-spec.ts`           | `AC-6 resets the password through the emailed token`                              |
| AC-7  | HTTP (e2e) | `test/auth.e2e-spec.ts`           | `AC-7 verifies the email and then allows email/password sign-in`                  |
| AC-8  | HTTP (e2e) | `test/auth.e2e-spec.ts`           | `AC-8 rejects a deactivated user`                                                 |
| AC-9  | Unit       | `src/config/config.logic.spec.ts` | Five cases covering required auth settings, URL validation and test-mode defaults |
| AC-10 | HTTP (e2e) | `test/auth.e2e-spec.ts`           | `AC-10 exposes the session user id and role to follow-up guards`                  |
| AC-11 | HTTP (e2e) | `test/auth.e2e-spec.ts`           | `AC-11 exposes Better Auth's OpenAPI schema and links it from Swagger UI`         |
| AC-11 | Unit       | `src/auth/auth.logic.spec.ts`     | `shouldExposeAuthDocs` allows development/test and blocks production              |

AC-5 scope: the automated test proves both providers are enabled and return a real
authorization URL, and the user table defaults `role` to `customer` with `input: false`.
A full Google/Facebook callback needs real provider accounts, so it stays a manual
check before M2 leaves the machine.

RED (before implementation):

- `src/config/config.logic.spec.ts`: 4 failed — auth settings were `undefined`, missing
  `BETTER_AUTH_SECRET`/`BETTER_AUTH_URL` was accepted, `not-a-url` was accepted, and
  production did not require Resend/OAuth values.
- `test/auth.e2e-spec.ts`: 9 failed — every `/api/auth/*` request returned `404`.

GREEN (after implementation):

- `npm run test:unit -- src/config/config.logic.spec.ts`: 24 passed.
- `npm run test:e2e -- test/auth.e2e-spec.ts`: 9 passed.
- `npm test`: 164 unit + 143 e2e passed.
- `npm run lint`, `npm run typecheck` and `npm run openapi:export`: clean.

Revision 1 (auth OpenAPI docs):

- RED: `src/auth/auth.logic.spec.ts` failed to import the missing helper; the new AC-11
  HTTP test got `404` from `/api/auth/open-api/generate-schema`.
- GREEN: `npm run test:unit -- src/auth/auth.logic.spec.ts`: 3 passed.
  `npm run test:e2e -- test/auth.e2e-spec.ts`: 10 passed.
- `npm run ci:local`: lint, format, typecheck clean; 167 unit + 144 e2e passed;
  `openapi:check` clean (business `openapi.json` unchanged).
