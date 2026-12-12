# M7-05 notes: security review

Background for `M7-05-security-review.spec.md`. Not part of the spec.

## Where this comes from

- M7 milestone: "Security review (section 11)", and the acceptance criterion "No critical findings in the
  security checklist".
- M7 milestone, refused requests: "This stops a noisy client, not a large attack (DDoS) ... Decide that in
  `M7-05-security-review`" (spec Q3).

## Answers (owner, December 12th, 2026)

The owner answered "1 a, 2 a, 3 A - approved" and approved the spec the same day.

- Q1 A: a new `turaco_app` database user for the running API, with the per-table limits (details below).
- Q2 A: Swagger UI and `/api/docs-json` off in production.
- Q3 A: nothing in front of Render for now; revisit Cloudflare with the site's own domain.

## First pass, item by item (December 12th, 2026, read from the code)

| Checklist item                                 | Today                                                                                       | Result |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------- | ------ |
| Secrets in environment variables, never in git | Config module validates them; `render.yaml` marks them `sync: false`; `.env` is git-ignored | holds  |
| Every admin and `/me` route has a guard        | `test/role-matrix.e2e-spec.ts` (M7-03) calls every route as six roles and a guest           | holds  |
| `ValidationPipe` with `whitelist: true`        | `src/common/setup-app.ts`                                                                   | holds  |
| `/me/*` filtered by the session user           | Role matrix plus each `/me` HTTP file's "other customer" tests                              | holds  |
| Public forms: rate limit, Turnstile, honeypot  | M1 lead capture; production fails closed without the Turnstile secret                       | holds  |
| Share tokens long, random, revocable           | 32 random bytes (`quotation-share.service.ts`); revoke tested in M4. Log leak: F2           | gap F2 |
| Uploads limited by type and size; links expire | jpeg, png, webp; 5 MB, size signed into the link; link lives 5 minutes                      | holds  |
| CORS allows only our own domains               | List from `CORS_ORIGINS`; nothing stops `*` or `http://` in production                      | gap F3 |
| Passwords only through Better Auth             | Better Auth hashes; sign-up cannot set `role` or `isActive`                                 | holds  |
| App database user has only what it needs       | The running API uses the owner (`neondb_owner`)                                             | gap F4 |
| Backups run, restore tested                    | M7-02 nightly job restores every run; the owner's drill is still to do                      | owner  |
| Errors do not leak internal details            | Filter never copies a 5xx message; Sentry scrubs (M7-04)                                    | holds  |
| Phones and emails only for staff and the owner | Public DTOs carry no contact fields; `/me` filtered by user                                 | holds  |
| Vendor cost prices owner-only                  | `rates:cost-price` is `super_admin` only; public quote DTO has "no cost"                    | holds  |

Other things looked at:

- Auth routes log `req.originalUrl` in `auth.routes.ts`. Better Auth builds the email links as
  `/api/auth/verify-email?token=…` and `/api/auth/reset-password/<token>?callbackURL=…`, so both tokens land in
  the Render log (F1). The tokens are single use and short-lived, so the risk is low, but the rule is "no tokens in
  logs".
- Swagger UI and `/api/docs-json` are public in production (F5). Every route is still guarded, so this is a map,
  not a door. The web syncs `openapi.json` from the API repo folder (`scripts/api-sync.mjs`), not from production.
- Helmet defaults (HSTS, no sniffing, frame deny) are on. Express keeps its 100 KB body limit.
- Better Auth's own rate limiter is on outside tests; the Nest throttler covers `/api/v1`.
- `npm audit` for production dependencies is clean (M0-13, December 12th, 2026).

## Q1 details: the app database user

- Migrations use `DIRECT_URL` (`prisma.config.ts`); the running API uses `DATABASE_URL`. So the running API can
  use a smaller user while migrations keep the owner.
- Option A grants: connect, use the schema, select/insert/update/delete on all tables and sequences; then take back
  update and delete on `audit_log`, and delete on `payment`, `expense` and `quotation`.
- Default privileges (a Postgres setting) give the same rights on tables that later migrations create, so a new
  migration does not break the running API (AC-5). Like `backup_reader` in M7-02.
- Rows the API does delete today and must keep deleting: sessions and verification rows (Better Auth), quotation
  items, trip days, trip inclusions, trip destinations (replaced on edit).
- If a future feature needs one of the blocked deletes, the script changes in that feature's spec.

## Q3 details: floods

- Render's free plan has no IP allow-list, so the `onrender.com` address cannot be closed to everyone but Vercel.
- Cloudflare in front would need a custom domain for the API; direct calls to `onrender.com` would still work.
- The per-visitor throttles (M2-12 client IP), Better Auth's limiter and M7-09's automatic blocks deal with one noisy
  client. A real DDoS on a free-tier service would take it down either way; revisit with the own domain.
