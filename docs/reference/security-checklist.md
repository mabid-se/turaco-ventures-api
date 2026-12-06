<!-- Extracted from the full requirements document (docs/requirements-full.md). Section numbers are kept so cross-references still work. -->

## 11. Security checklist (beginner version)

- [ ] All secrets in environment variables, never in git
- [ ] Every admin and `/me` route protected by a guard
- [ ] `ValidationPipe` with `whitelist: true` enabled globally
- [ ] Users can only access their own data on `/me/*` (filter by session user)
- [ ] Public forms: rate limit + Turnstile + honeypot
- [ ] Share tokens are long and random; revoking works
- [ ] File uploads limited by type and size; presigned URLs expire quickly
- [ ] CORS allows only your own domains
- [ ] Passwords handled only by Better Auth (never store plain text)
- [ ] Database user for the app has only the permissions it needs
- [ ] Backups run automatically and a restore has been tested (M7-02: nightly job, restore test on every run, and the drill in `docs/reference/backup-and-restore.md`; tick with the drill's date)
- [ ] Error messages do not leak internal details to the browser
- [ ] Customer phone numbers and emails are visible only to staff and the owner of the record
- [ ] Vendor cost prices are owner-only and never exposed to public visitors or non-owner staff
