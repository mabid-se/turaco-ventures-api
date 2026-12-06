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
   `npm ci --include=dev`, `prisma generate`, `nest build`, `prisma migrate deploy`.
   A failed build or migration stops the deploy; the previous version keeps serving.
4. Render starts `node dist/main.js` and waits for `/api/v1/health/live` to answer
   before sending traffic to the new version.

Migrations are automatic. **Seeding is always manual** (see below).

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

   | Variable                                                        | Value                                                                                                       |
   | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
   | `DATABASE_URL`                                                  | Neon pooled connection string                                                                               |
   | `DIRECT_URL`                                                    | Neon direct connection string                                                                               |
   | `CORS_ORIGINS`                                                  | the web app's origin(s), comma-separated, for example `https://turacoventures.vercel.app`                   |
   | `TURNSTILE_SECRET_KEY`                                          | Cloudflare Turnstile secret key for the public forms                                                        |
   | `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` | Auth email sender, from `docs/reference/gmail-api-email-setup.md`                                           |
   | `EMAIL_FROM`                                                    | The sending Gmail address, for example `Turaco Ventures <turacoventures@gmail.com>` (no surrounding quotes) |
   | `WEB_PROXY_SECRET`                                              | 32+ random characters (`openssl rand -base64 32`); the same value as `WEB_PROXY_SECRET` in Vercel (M2-12)   |

   `render.yaml` does not list the sign-in variables yet. Add them by hand under
   **Environment** (production refuses to start without them):

   | Variable                                       | Value                                                                         |
   | ---------------------------------------------- | ----------------------------------------------------------------------------- |
   | `BETTER_AUTH_SECRET`                           | 32 random bytes, base64 (`openssl rand -base64 32`); never reused locally     |
   | `BETTER_AUTH_URL`                              | `https://turacoventures.vercel.app` (the website forwards `/api/auth/*` here) |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`     | From `docs/reference/oauth-setup.md`                                          |
   | `FACEBOOK_CLIENT_ID`, `FACEBOOK_CLIENT_SECRET` | From `docs/reference/oauth-setup.md`                                          |

   `NODE_ENV`, `HUSKY` and `NODE_VERSION` are already set by `render.yaml`.
   `PORT` is provided by Render and the app reads it. `WEB_URL` is set there too
   (the website origin used in staff invite links); it is not a secret, so it
   does not appear in this list.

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

### 3. Keep the free service awake (uptime ping)

A free Render service sleeps after 15 minutes without traffic, and the first
request afterwards takes about a minute. Until the service moves to a paid plan:

1. Create a free monitor on cron-job.org or UptimeRobot.
2. URL: `https://<service>.onrender.com/api/v1/health/live`, every 10 minutes.

Ping `/health/live`, **not** `/health`: the live endpoint never queries the
database, so Neon can still sleep and stays inside its free monthly compute.
Render's free plan gives 750 instance hours a month, enough for this one service
to run all month. Delete the monitor when you move to a paid plan.

### 4. Custom domain (later)

Service → **Settings → Custom Domains**, add `api.<your-domain>` and create the
DNS record Render shows. Put the web app on the same domain
(`www.<your-domain>`) so login cookies work in M2.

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
  Monitors use `/api/v1/health/live`.

## Upgrading when the business earns

- Render: service → **Settings → Instance type** → a paid always-on plan. No code
  change; remove the uptime ping afterwards.
- Neon: upgrade the production project when the free compute or storage limit
  gets close (Neon → **Billing** shows usage).

## Fallback

The `Dockerfile` still builds a production image, so any host that runs Docker
images can run the API if Render ever stops fitting.
