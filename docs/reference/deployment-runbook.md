# Deployment runbook (Render + Neon)

The API runs on **Render** (a web service built straight from GitHub) with a
**Neon** Postgres database. The web app runs on Vercel (web repo, M0-08).
Decided in M0-07 revision 1 (November 1st, 2026); Google Cloud Run and Oracle
Cloud were dropped.

| Environment | Where                             | Database                   | Deploys                                 |
| ----------- | --------------------------------- | -------------------------- | --------------------------------------- |
| local       | your laptop (`npm run start:dev`) | Neon dev database (`.env`) | n/a                                     |
| production  | Render service `turaco-api`       | Neon production database   | every push to `main`, after `ci` passes |

Automated tests still use the protected `_test` database (locally) or a
throwaway Postgres container (in CI).

## How a release works

1. Merge a pull request into `main`.
2. GitHub Actions runs `.github/workflows/ci.yml` (lint, format check, typecheck,
   unit tests, migration from an empty database, HTTP tests, OpenAPI drift check,
   production-dependency audit).
3. When `ci` passes, Render builds the commit (`render.yaml`):
   `npm ci --include=dev`, `prisma generate`, `nest build`, `npm run geoip:download`,
   `prisma migrate deploy`. A failed build or migration stops the deploy; the previous
   version keeps serving. The location download never stops it (see below).
4. Render starts `node dist/main.js` and waits for `/api/v1/health/live` to answer
   before sending traffic to the new version.

Migrations are automatic. **Seeding is always manual** (see below).

**Visitor locations (M7-08).** Each build downloads this month's free DB-IP City Lite
file (last month's if this month's is not out yet) into `data/geoip/` (about 127 MB,
git-ignored). At start the API logs `DB-IP location file loaded (2026-12)`; it holds the
file in memory (about 126 MB, measured December 13th, 2026, inside the free plan's
512 MB). If the download failed, the build log shows `DB-IP download failed`, the API
logs `DB-IP location file missing`, and visits save without a location until the next
deploy. To refresh by hand: **Manual Deploy → Deploy latest commit**.

## One-time setup

### 1. Production database (Neon)

1. In Neon, create a project for production, region **AWS Asia Pacific
   (Singapore)**, to sit next to the Render service. A separate project keeps
   production's free compute allowance apart from development.
2. Copy two connection strings from **Connect**:
   - pooled (host contains `-pooler`) → `DATABASE_URL`
   - direct (no `-pooler`) → `DIRECT_URL`

### 2. Render service

1. Sign up at render.com with GitHub and allow access to `turaco-ventures-api`.
2. **New → Blueprint**, choose the repo and branch `main`. Render reads
   `render.yaml` and asks for the secret values:

   | Variable                                                                                      | Value                                                                                                                                        |
   | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
   | `DATABASE_URL`                                                                                | Neon pooled connection string; as `turaco_app` once section 6 is done                                                                        |
   | `DIRECT_URL`                                                                                  | Neon direct connection string                                                                                                                |
   | `CORS_ORIGINS`                                                                                | the web app's origin(s), comma-separated, for example `https://turacoventures.vercel.app`; `https://` only, never `http://localhost` (M7-05) |
   | `TURNSTILE_SECRET_KEY`                                                                        | Cloudflare Turnstile secret key for the public forms                                                                                         |
   | `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`                               | Auth email sender, from `docs/reference/gmail-api-email-setup.md`                                                                            |
   | `EMAIL_FROM`                                                                                  | The sending Gmail address, for example `Turaco Ventures <turacoventures@gmail.com>` (no surrounding quotes)                                  |
   | `WEB_PROXY_SECRET`                                                                            | 32+ random characters (`openssl rand -base64 32`); the same value as `WEB_PROXY_SECRET` in Vercel (M2-12)                                    |
   | `BETTER_AUTH_SECRET`                                                                          | 32 random bytes, base64 (`openssl rand -base64 32`); never reused locally                                                                    |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                                                    | From `docs/reference/oauth-setup.md`                                                                                                         |
   | `FACEBOOK_CLIENT_ID`, `FACEBOOK_CLIENT_SECRET`                                                | From `docs/reference/oauth-setup.md`                                                                                                         |
   | `STORAGE_ENDPOINT`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY_ID`                                 | From `docs/reference/storage-setup.md`                                                                                                       |
   | `STORAGE_SECRET_ACCESS_KEY`, `STORAGE_PUBLIC_URL`                                             | From `docs/reference/storage-setup.md`                                                                                                       |
   | `PRIVATE_STORAGE_BUCKET`, `PRIVATE_STORAGE_ACCESS_KEY_ID`                                     | From `docs/reference/storage-setup.md`, section 9; may stay empty (then receipts are unsigned)                                               |
   | `PRIVATE_STORAGE_SECRET_ACCESS_KEY`                                                           | The same                                                                                                                                     |
   | `RECEIPTS_STORAGE_BUCKET`, `RECEIPTS_STORAGE_ACCESS_KEY_ID`                                   | From `docs/reference/storage-setup.md`, section 10; may stay empty (then receipts are in the photo bucket)                                   |
   | `RECEIPTS_STORAGE_SECRET_ACCESS_KEY`                                                          | The same                                                                                                                                     |
   | `GOOGLE_CONTACTS_CLIENT_ID`, `GOOGLE_CONTACTS_CLIENT_SECRET`, `GOOGLE_CONTACTS_REFRESH_TOKEN` | From `docs/reference/google-contacts-setup.md`; may stay empty (then the button on a lead is hidden)                                         |
   | `SENTRY_DSN`                                                                                  | From section 5; may stay empty (then nothing is sent)                                                                                        |

   Production refuses to start without the sign-in values.
   `NODE_ENV`, `HUSKY`, `NODE_VERSION` and `STORAGE_REGION` are already set by
   `render.yaml`. `PORT` is provided by Render and the app reads it. `WEB_URL`
   (the website origin used in staff invite links) and `BETTER_AUTH_URL`
   (`https://turacoventures.vercel.app`, the website forwards `/api/auth/*` here)
   are set there too; they are not secrets, so they do not appear in this list.

3. Apply. The first deploy builds, migrates the empty database and starts.
4. Open `https://<service>.onrender.com/api/v1/health` (should show
   `"database": "up"`) and `/api/docs`.

Secrets live only in Render. To change one later: service → **Environment**.
After the web app gets a custom domain, update `CORS_ORIGINS` in Render **and**
`WEB_URL` in `render.yaml` (both, or invite links and CORS will disagree;
Render redeploys on save).

`TURNSTILE_SECRET_KEY` needs a value before the public quote and contact forms
go live: production fails closed, so an empty value makes every submission
return `400`. Copy it from the Turnstile widget in Cloudflare and paste it into
Render (never into `render.yaml` or `.env`). If it leaks, rotate it in Cloudflare
and update Render. Full flow: `docs/reference/public-form-setup.md`.

### 3. Uptime monitors (keep awake, database check)

A free Render service sleeps after 15 minutes without traffic, and the first
request afterwards takes about a minute. Until the service moves to a paid plan:

1. Create a free monitor on cron-job.org or UptimeRobot.
2. URL: `https://<service>.onrender.com/api/v1/health/live`, every 10 minutes.

For this ping use `/health/live`, **not** `/health`: the live endpoint never queries the
database, so Neon can still sleep and stays inside its free monthly compute.
Render's free plan gives 750 instance hours a month, enough for this one service
to run all month. Delete this keep-awake monitor when you move to a paid plan.

A second free monitor checks the database (M7-04, Q2 A):

1. In the same tool, add a monitor on `https://<service>.onrender.com/api/v1/health`.
2. Interval: every 60 minutes. Alert: email the owner when it fails.

`/health` answers `503` when the database is down, or when it has not answered
after 10 seconds. Once an hour wakes Neon briefly and stays inside the free plan;
do not shorten it to 10 minutes, or Neon never sleeps.

| Monitor    | URL                   | Every      | Purpose                         |
| ---------- | --------------------- | ---------- | ------------------------------- |
| Keep awake | `/api/v1/health/live` | 10 minutes | Render does not sleep           |
| Database   | `/api/v1/health`      | 60 minutes | Email when the database is down |

### 4. Custom domain (later)

Service → **Settings → Custom Domains**, add `api.<your-domain>` and create the
DNS record Render shows. Put the web app on the same domain
(`www.<your-domain>`) so login cookies work in M2.

### 5. Error reports (Sentry)

The API sends a report to Sentry when a request fails with 500 or higher, or the
process hits an error outside a request (M7-04). Reports carry the method, the
route pattern, the status and the request id; never a body, cookie, header, IP
address or user detail. Without `SENTRY_DSN` nothing is sent.

1. Sign in to Sentry (the same organization as the website, free plan).
2. **Projects → Create project**, platform **Node.js**, name `turaco-api`.
3. Project **Settings → Security & Privacy**: turn on **Prevent storing of IP
   addresses**.
4. Project **Settings → Client Keys (DSN)**: copy the DSN.
5. Render → service → **Environment**: add `SENTRY_DSN` with that value. Render
   redeploys; the log shows `Error reporting on`.
6. **Alerts**: keep the default "email on a new issue" rule for the owner.

To find an error: copy `request_id` from the Sentry report and search the Render
log for it; the log line has the user id and the full stack. If the free quota
(5,000 errors a month) runs out, reports stop until the next month; the Render
log is not affected.

### 6. App database user (M7-05)

The running API connects as `turaco_app`, not as the owner. It can read and
write rows, but it cannot create or drop tables, edit or delete audit log
entries, or delete payments, expenses or quotations. Migrations still run as the
owner through `DIRECT_URL`, so a deploy works as before.

1. Neon → production project → **SQL Editor**, on the production database.
   Create the user with SQL, not on the **Roles** page: Neon gives roles made
   there extra admin rights.
2. Paste `src/tools/db-roles/app-role.sql`. Replace
   `CHANGE_ME_LONG_RANDOM_PASSWORD` with a long random password (a password
   manager can make one; letters and digits only keep the URL simple). If your
   database or owner is not `neondb` / `neondb_owner` (see production's
   `DIRECT_URL`), replace those names too. Run it.
3. Build the new `DATABASE_URL` from the current **pooled** one (host has
   `-pooler`): swap the user and password for `turaco_app` and its password.
4. Render → service → **Environment**: set `DATABASE_URL` to it. Leave
   `DIRECT_URL` unchanged (owner). Render redeploys.
5. Open `https://<api>/api/v1/health`: expect `"status":"ok"`. Then sign in on
   the website and open one admin list. If something fails, put the old
   `DATABASE_URL` back and check the script ran in full.

A later feature that must delete one of the protected rows changes the script in
its own spec; run the changed lines by hand in the same way.

## Variables

Every variable the app's config reads (`src/config/config.types.ts`), and where
production gets it. "Secret" means `render.yaml` declares the key and Render
asks for the value. What each one means, and which are needed locally:
`.env.example`. A test in `test/docs-consistency.spec.ts` fails when this list,
`.env.example` and the config disagree.

| Variable                             | Production (Render)                                                 |
| ------------------------------------ | ------------------------------------------------------------------- |
| `NODE_ENV`                           | `render.yaml` value (`production`)                                  |
| `PORT`                               | set by Render                                                       |
| `DATABASE_URL`                       | secret, section 2; as `turaco_app` after section 6                  |
| `DIRECT_URL`                         | secret, section 2 (the owner; migrations use it)                    |
| `TEST_DATABASE_URL`                  | never; local tests and CI only                                      |
| `CORS_ORIGINS`                       | secret, section 2                                                   |
| `WEB_URL`                            | `render.yaml` value                                                 |
| `TURNSTILE_SECRET_KEY`               | secret, section 2                                                   |
| `WEB_PROXY_SECRET`                   | secret, section 2 (the same value as in Vercel)                     |
| `BETTER_AUTH_SECRET`                 | secret, section 2                                                   |
| `BETTER_AUTH_URL`                    | `render.yaml` value                                                 |
| `GMAIL_CLIENT_ID`                    | secret, section 2                                                   |
| `GMAIL_CLIENT_SECRET`                | secret, section 2                                                   |
| `GMAIL_REFRESH_TOKEN`                | secret, section 2                                                   |
| `EMAIL_FROM`                         | secret, section 2                                                   |
| `GOOGLE_CLIENT_ID`                   | secret, `docs/reference/oauth-setup.md`                             |
| `GOOGLE_CLIENT_SECRET`               | secret, `docs/reference/oauth-setup.md`                             |
| `FACEBOOK_CLIENT_ID`                 | secret, `docs/reference/oauth-setup.md`                             |
| `FACEBOOK_CLIENT_SECRET`             | secret, `docs/reference/oauth-setup.md`                             |
| `STORAGE_ENDPOINT`                   | secret, `docs/reference/storage-setup.md`                           |
| `STORAGE_REGION`                     | `render.yaml` value (`auto`)                                        |
| `STORAGE_BUCKET`                     | secret, `docs/reference/storage-setup.md`                           |
| `STORAGE_ACCESS_KEY_ID`              | secret, `docs/reference/storage-setup.md`                           |
| `STORAGE_SECRET_ACCESS_KEY`          | secret, `docs/reference/storage-setup.md`                           |
| `STORAGE_PUBLIC_URL`                 | secret, `docs/reference/storage-setup.md`                           |
| `PRIVATE_STORAGE_BUCKET`             | secret, storage guide section 9 (optional, M9-11)                   |
| `PRIVATE_STORAGE_ACCESS_KEY_ID`      | secret, storage guide section 9 (optional)                          |
| `PRIVATE_STORAGE_SECRET_ACCESS_KEY`  | secret, storage guide section 9 (optional)                          |
| `RECEIPTS_STORAGE_BUCKET`            | secret, storage guide section 10 (optional, M9-09)                  |
| `RECEIPTS_STORAGE_ACCESS_KEY_ID`     | secret, storage guide section 10 (optional)                         |
| `RECEIPTS_STORAGE_SECRET_ACCESS_KEY` | secret, storage guide section 10 (optional)                         |
| `GOOGLE_CONTACTS_CLIENT_ID`          | secret, `docs/reference/google-contacts-setup.md` (optional, M9-03) |
| `GOOGLE_CONTACTS_CLIENT_SECRET`      | secret, the same guide (optional)                                   |
| `GOOGLE_CONTACTS_REFRESH_TOKEN`      | secret, the same guide (optional)                                   |
| `SENTRY_DSN`                         | secret, section 5 (optional: without it nothing is sent)            |
| `RENDER_GIT_COMMIT`                  | set by Render on every deploy; never set it by hand                 |

The seed, e2e seed and backup variables are not the app's: they are listed at the
end of `.env.example` and never go into Render.

## Seed data (manual)

Seeding inserts starter rows and is never part of a deploy. Run it once per
database from your machine, pointing at the production direct URL only for that
command (never keep production credentials in `.env` while an agent runs).

The seed also creates the first super admin when `SEED_SUPER_ADMIN_EMAIL` and
`SEED_SUPER_ADMIN_PASSWORD` are set (name optional, default `Super Admin`). It
never promotes an existing account and never rewrites a password, so running it
again is safe. Change the password after the first production sign-in.

Local development database (`.env` already points at it, so only the three
variables are needed):

```powershell
$env:SEED_SUPER_ADMIN_EMAIL = "you@example.com"
$env:SEED_SUPER_ADMIN_NAME = "Your Name"
$secret = Read-Host "Super admin password (8 to 128 characters)" -AsSecureString
$env:SEED_SUPER_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $secret).Password
npm run db:seed
Remove-Item Env:SEED_SUPER_ADMIN_EMAIL, Env:SEED_SUPER_ADMIN_NAME, Env:SEED_SUPER_ADMIN_PASSWORD
Remove-Variable secret
```

Production database (first seed only):

```powershell
$env:DIRECT_URL = "postgresql://...production-direct..."
$env:DATABASE_URL = $env:DIRECT_URL
$env:NODE_ENV = "production"
$env:CORS_ORIGINS = "http://localhost:3000"
$env:SEED_SUPER_ADMIN_EMAIL = "you@yourdomain.pk"
$env:SEED_SUPER_ADMIN_NAME = "Your Name"
$secret = Read-Host "Super admin password (8 to 128 characters)" -AsSecureString
$env:SEED_SUPER_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $secret).Password
npm run db:seed
Remove-Item Env:DIRECT_URL, Env:DATABASE_URL, Env:NODE_ENV, Env:CORS_ORIGINS
Remove-Item Env:SEED_SUPER_ADMIN_EMAIL, Env:SEED_SUPER_ADMIN_NAME, Env:SEED_SUPER_ADMIN_PASSWORD
Remove-Variable secret
```

Expected last lines: `Super admin: created userId=<id>` the first time,
`Super admin: unchanged userId=<id>` after that. Sign in and change the password
after the first production seed, then invite the rest of the staff from
`/admin/staff` (M2-03).

The seed is idempotent, so running it twice is safe.

Full step-by-step guide (what the seed does, verification, second super admin,
every error message and the Windows `P1001` workaround):
`docs/reference/seed-guide.md`.

## Rollback

- Render dashboard → service → **Events** (or **Deploys**) → pick an earlier
  successful deploy → **Rollback**.
- Migrations are forward-only. If a release must be undone together with its
  database change, restore the Neon database (Neon → **Restore**, point in time)
  and then roll back the service. Never edit an applied migration.
- Before a risky migration, run the backup job by hand (GitHub → **Actions** →
  **backup** → **Run workflow**). Restoring from Neon (last 6 hours) or from a
  nightly dump: `docs/reference/backup-and-restore.md` (M7-02).

## Logs and monitoring

- Render dashboard → service → **Logs** (live tail and search).
- `GET /api/v1/health` checks the database too; use it by hand after a release.
  The monitors are listed in section 3.
- Sentry → project `turaco-api` shows API errors (section 5). The website has its
  own project; both carry the same `request_id` for one failed call.

## Upgrading when the business earns

- Render: service → **Settings → Instance type** → a paid always-on plan. No code
  change; remove the keep-awake ping afterwards (keep the database monitor).
- Neon: upgrade the production project when the free compute or storage limit
  gets close (Neon → **Billing** shows usage).

## Fallback

The `Dockerfile` still builds a production image, so any host that runs Docker
images can run the API if Render ever stops fitting. Render does not use it, and
it has not been built since M0-10 (owner, December 16th, 2026: optional while
Render is the host). When the host changes to one that runs the image:

1. In the `Dockerfile`, point `HEALTHCHECK` at `/api/v1/health/live` (today it
   calls `/api/v1/health`, which queries the database and keeps Neon awake).
2. Build it once (`docker build .`), run it with the production variables, and
   open `/api/v1/health/live`.
3. Move the variables from the "Variables" section and the uptime monitors
   (section 3) to the new host.
