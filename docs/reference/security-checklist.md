<!-- Extracted from the full requirements document (docs/requirements-full.md). Section numbers are kept so cross-references still work. -->

## 11. Security checklist (beginner version)

Reviewed December 12th, 2026 (spec `M7-05-security-review`; the first pass is in
`docs/specs/m7-05-security-review.notes.md`). Each item names its evidence.
"Owner action" items are built and wait for one step by the owner after the merge.

- [x] All secrets in environment variables, never in git: the config module validates them at start and never prints them; `render.yaml` marks them `sync: false`; `.env` is git-ignored. Tokens in links are masked in the request log (`src/common/logging/logging.logic.spec.ts`, M7-05).
- [x] Every admin and `/me` route protected by a guard: `test/role-matrix.e2e-spec.ts` calls every route as six roles and a guest (M7-03).
- [x] `ValidationPipe` with `whitelist: true` enabled globally: `src/common/setup-app.ts`, checked by `test/global-platform.e2e-spec.ts`.
- [x] Users can only access their own data on `/me/*` (filter by session user): the role matrix plus each `test/me-*.e2e-spec.ts` file's other-customer tests.
- [x] Public forms: rate limit + Turnstile + honeypot: `test/public-lead-capture.e2e-spec.ts` AC-9 (5 an hour per visitor, failed Turnstile `400`, filled honeypot refused).
- [x] Share tokens are long and random; revoking works: 32 random bytes, rotating kills the old link (`test/quotations-share.e2e-spec.ts` AC-2, AC-3); the token never reaches the log (M7-05).
- [x] File uploads limited by type and size; presigned URLs expire quickly: jpeg, png, webp up to 5 MB, size signed into the link, link lives 5 minutes (`test/uploads-admin.e2e-spec.ts` AC-5 to AC-7).
- [x] CORS allows only your own domains: the list comes from `CORS_ORIGINS`; production refuses to start with `*` or an `http://` origin (`src/config/config.logic.spec.ts`, M7-05).
- [x] Passwords handled only by Better Auth (never store plain text): Better Auth hashes them; sign-up cannot set `role` or `isActive` (`src/auth/auth.ts`).
- [ ] Database user for the app has only the permissions it needs: **owner action**. `turaco_app` reads and writes rows only, never edits the audit log or deletes money records (`test/app-db-role.e2e-spec.ts`, M7-05). Create it and switch `DATABASE_URL`: `docs/reference/deployment-runbook.md` section 6.
- [ ] Backups run automatically and a restore has been tested: **owner action**. The nightly job restores every dump (M7-02); tick after the drill in `docs/reference/backup-and-restore.md`, with its date.
- [x] Error messages do not leak internal details to the browser: the filter never copies a 5xx message (`test/global-platform.e2e-spec.ts`); Sentry reports are scrubbed (M7-04). Swagger UI is off in production (`test/swagger-openapi.e2e-spec.ts`, M7-05).
- [x] Customer phone numbers and emails are visible only to staff and the owner of the record: public answers carry no contact fields; the request log never holds them (`test/public-lead-capture.e2e-spec.ts`).
- [x] Vendor cost prices are owner-only and never exposed to public visitors or non-owner staff: `rates:cost-price` is `super_admin` only (`test/hotel-rates.e2e-spec.ts` AC-10).

Not in this list but decided in M7-05: floods and DDoS (`docs/reference/open-items.md`, Q3 A).
