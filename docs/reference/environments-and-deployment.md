<!-- Extracted from the full requirements document (docs/requirements-full.md). Section numbers are kept so cross-references still work. -->

## 12. Environments and deployment

- **Environments:** local (your laptop), preview/staging (optional), production.
- **Database:** one Neon database per environment (free tier branching can help for staging), plus a separate test database whose name ends in `_test` (section 16.2).
- **Config:** a `.env.example` lists every variable (database URL, auth secrets, Google and Facebook client ids, storage keys, Turnstile secret, email key, frontend URL).
- **Migrations:** run `prisma migrate deploy` automatically on each deploy, never by hand on production.
- **Seeding:** run the seed script once for roles, categories and the first super admin.
- **Free-tier cautions:** some free hosts put the app to sleep when idle (first request is slow), and some free databases pause or scale to zero. For a business that takes leads, test cold-start behavior before launch.
- **Logs:** keep logs for at least 7 days; check them after each release.
