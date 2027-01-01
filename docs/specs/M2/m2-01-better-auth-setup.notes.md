# M2-01 better auth setup notes

Date: November 9th, 2026
Spec: `docs/specs/M2/M2-01-better-auth-setup.spec.md`
Endpoint reference: `docs/reference/auth-endpoints.md`

## Q&A decisions (owner confirmed)

1. **Q: Which email provider should we use for verification/reset?**
   - **A: Resend.**
   - **Why:** simplest setup path for transactional auth emails in this milestone.
   - **Example:** when a user clicks "Forgot password", the API sends reset email through Resend.

2. **Q: Should users verify email before first sign-in?**
   - **A: Yes, require verification first (email/password flow).**
   - **Why:** stronger account-quality and anti-abuse default.
   - **Example:** signup succeeds, but email/password login stays blocked until the user clicks the verification link.

3. **Q: Should `/api/auth/*` use project error shape or Better Auth native responses?**
   - **A: Keep Better Auth native responses/errors.**
   - **Why:** less glue code and fewer compatibility issues with auth-library updates.
   - **Example:** duplicate signup email returns Better Auth's native error payload, not wrapped into the business-endpoint shape.

4. **Q: Where should auth routes live?**
   - **A: Keep `/api/auth/*` (outside `/api/v1`).**
   - **Why:** matches milestone contract and common Better Auth integration.
   - **Example:** OAuth callback is `/api/auth/callback/google`.

5. **Q: Can required dependencies be added for M2-01?**
   - **A: Yes (approved).**
   - **Scope:** Better Auth + Prisma integration + Google/Facebook + Resend related packages only.
   - **Boundary:** no unrelated dependency additions.

## Implementation guardrails for Prompt B

- Keep this slice focused on auth setup only; role guards and permissions stay in M2-02.
- Keep new signup users as `customer` by default.
- Ensure deactivated users (`is_active = false`) are blocked from auth flows.
- Keep secrets out of logs and error messages.
- Regenerate `openapi.json` only if endpoint docs output changes.

## Lock summary

- The five Q&A decisions are locked for M2-01.
- If any decision changes later, update both this notes file and the spec in the same commit.

## Implementation record (Prompt B)

- Packages: `better-auth@1.7.18`, `@better-auth/prisma-adapter@1.7.18`, `resend@6.37.0` (runtime dependencies).
- Migration: `prisma/migrations/20261109010000_m2_01_better_auth_setup` — additive only; creates `user`, `session`, `account`, `verification` and the `user_role` enum, then adds nullable foreign keys to `lead.user_id`, `lead.assigned_to_id` and `lead_note.author_id`. No backfill and no destructive statement.
- Auth wiring: `AuthModule` provides one `AuthService`; `configureApp()` mounts `toNodeHandler(auth)` at `/api/auth` after CORS and request-id. The routes never enter the Nest pipe/filter/interceptor chain, so Better Auth keeps its native bodies and the project wrappers stay off.
- Session rule: the `session.create.before` database hook throws `FORBIDDEN` when `user.isActive` is false. This covers email and social sign-in.
- Config rule: `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` are required in development and production; `RESEND_API_KEY`, `EMAIL_FROM`, Google and Facebook credentials are required only in production. Test mode needs none of them.
- Test fake: in `NODE_ENV=test`, `createAuthEmailSender` records verification/reset messages in memory (`clearAuthEmails`/`getAuthEmails`). The tests read the token from that outbox, so the real Better Auth flows run without network calls.
- OAuth test scope: the automated test checks that Google and Facebook are enabled and that `/sign-in/social` returns a provider authorization URL. A complete callback needs real provider accounts and remains a manual check.
- Local setup: add `BETTER_AUTH_SECRET` (32+ random characters) and `BETTER_AUTH_URL=http://localhost:4000` to `.env`; without them development startup now fails by design.
- Auth API docs (revision 1): outside production, `createAuth` enables Better Auth's `openAPI()` plugin with `disableDefaultReference: true`. Its schema is served at `/api/auth/open-api/generate-schema`, and `/api/docs` lists it as an "Auth" source in the Swagger UI dropdown. The plugin's own Scalar page stays off because Helmet's CSP blocks its CDN assets. The business `openapi.json` is still generated only from Nest controllers, so the frontend client is unaffected.
- Gates: 167 unit + 144 e2e tests pass, lint/typecheck/format clean, `openapi:export` produces no diff because auth routes are outside the business Swagger document.
