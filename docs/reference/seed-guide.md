# Seed guide (PowerShell)

The complete, copy-paste guide for `npm run db:seed` on Windows: what the seed
does, how to run it locally, how to run it once against production, how to
verify it, and what every error means.

Written November 13th, 2026, for the M2-06 first super admin seed
(`docs/specs/M2/M2-06-first-super-admin-seed.spec.md`). Related docs:

- `docs/reference/deployment-runbook.md` — Render hosting and the short seed block.
- `docs/reference/prisma-cli-connectivity.md` — the Neon `P1001` issue on this machine.
- `docs/STANDARDS.md` 16.6 (seeds are idempotent) and 16.8 (no secrets in logs).

---

## 1. What one seed run does

`npm run db:seed` builds the API and runs the compiled seed
(`nest build && node dist/prisma/seed.js`). It happens in this fixed order:

| Step | What                                      | Notes                                                                                                                                                                       |
| ---- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Checks the `SEED_SUPER_ADMIN_*` variables | A bad value stops everything **before the first write**                                                                                                                     |
| 2    | System settings                           | Upserts `company_name`, `currency`, `timezone`; this restores the seed values if you edited them by hand                                                                    |
| 3    | Starter content                           | Inserts only **missing** demo rows (currently 8 destinations, 8 trips, 8 hotels, 7 vehicles, plus images, departures and room types). Rows you edited are never overwritten |
| 4    | The first super admin                     | Creates the person once, or reports `unchanged` / `skipped` / `deactivated`                                                                                                 |

Exit codes:

| Exit | Meaning                                                                  |
| ---- | ------------------------------------------------------------------------ |
| `0`  | created, unchanged, skipped, or deactivated (a warning)                  |
| `1`  | wrong variable, refused existing account, missing URL, or database error |

The seed is **idempotent**: running it twice is always safe. It never duplicates
rows, never rewrites a super admin's name or password, and never promotes an
existing account.

> **Production heads-up:** step 3 runs in production too, so the first
> production seed also inserts the demo starter content. If the live site should
> start empty except the super admin, that needs a small code change (a
> super-admin-only flag); it is not an environment variable today.

---

## 2. Variables

| Variable                    | Required                        | Rule                                                       |
| --------------------------- | ------------------------------- | ---------------------------------------------------------- |
| `SEED_SUPER_ADMIN_EMAIL`    | to create the super admin       | trimmed, lower-cased, must look like `name@domain.tld`     |
| `SEED_SUPER_ADMIN_PASSWORD` | when the email is set           | 8 to 128 characters, used exactly as typed (never trimmed) |
| `SEED_SUPER_ADMIN_NAME`     | optional, default `Super Admin` | trimmed, 1 to 100 characters                               |

The connection comes from `DIRECT_URL`, else `DATABASE_URL` (from `.env` or from
the window). These three `SEED_` variables are **seed-only**: the running API
never reads them, they are not in `src/config/config.logic.ts`, and they must
never be added to `.env`, `render.yaml`, Render's dashboard or any committed
file. `.env.example` lists them commented out on purpose.

---

## 3. Before the first run (one time)

Open a **new PowerShell window** and go to the API folder:

```powershell
Set-Location "D:\Professional\Personal\Turaco Ventures\turaco-ventures-api"
node -v                # must be 22 or newer
npm -v
Test-Path .env         # must be True
```

`.env` needs `DIRECT_URL` (or `DATABASE_URL`). Check the tables exist:

```powershell
npx prisma migrate status
```

- `Database schema is up to date!` → continue.
- Pending migrations → `npx prisma migrate deploy` (or `npx prisma migrate dev`
  for local development). If the command hangs or answers `P1001`, see
  [section 8](#8-troubleshooting-p1001-cant-reach-the-database-server-on-windows).

**You do not need to run a migration just to seed.** The seed only reads and
writes rows.

---

## 4. Local development database

`.env` already points at the local development database, so only the three seed
variables are needed. In PowerShell:

```powershell
# 1. Who the super admin is. The password prompt hides what you type and keeps
#    it out of the PowerShell history file.
$env:SEED_SUPER_ADMIN_EMAIL = "you@example.com"
$env:SEED_SUPER_ADMIN_NAME  = "Your Name"
$secret = Read-Host "Super admin password (8 to 128 characters)" -AsSecureString
$env:SEED_SUPER_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $secret).Password

# 2. Run the seed (settings, starter content, then the super admin).
npm run db:seed

# 3. Remove the secrets from this window straight away.
Remove-Item Env:SEED_SUPER_ADMIN_EMAIL, Env:SEED_SUPER_ADMIN_NAME, Env:SEED_SUPER_ADMIN_PASSWORD
Remove-Variable secret
```

Expected last lines on the **first** run:

```text
[Seed] Starter content: 8 destinations, 8 trips, 8 hotels, 7 vehicles, 110 images.
[Seed] Super admin: created userId=<uuid>
[Seed] Seed finished: 3 system settings are up to date.
```

On a **second** run:

```text
[Seed] Super admin: unchanged userId=<uuid>
```

`unchanged` is correct, not an error: the row is left exactly as it is.

If you leave the variables out entirely, the super admin step is skipped and the
rest still runs (`exit 0`):

```text
[Seed] Super admin: skipped (SEED_SUPER_ADMIN_EMAIL is not set)
```

---

## 5. Production database (once, after the deploy)

1. Make sure the current code is on `main` and the Render deploy has finished.
   The deploy applies the migrations; the seed **never** runs by itself.
2. **Close every AI agent window first** (`docs/STANDARDS.md` 16.8 — no agent may
   see the production connection string).
3. In a fresh PowerShell window:

```powershell
Set-Location "D:\Professional\Personal\Turaco Ventures\turaco-ventures-api"
git checkout main
git pull
npm ci

# Production connection, for this window only (copy the direct URL from Neon).
$env:DIRECT_URL   = "postgresql://...production-direct..."
$env:DATABASE_URL = $env:DIRECT_URL
$env:NODE_ENV     = "production"
$env:CORS_ORIGINS = "http://localhost:3000"

# The first super admin.
$env:SEED_SUPER_ADMIN_EMAIL = "you@yourdomain.pk"
$env:SEED_SUPER_ADMIN_NAME  = "Your Name"
$secret = Read-Host "Super admin password (8 to 128 characters)" -AsSecureString
$env:SEED_SUPER_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $secret).Password

npm run db:seed

# Remove everything again.
Remove-Item Env:DIRECT_URL, Env:DATABASE_URL, Env:NODE_ENV, Env:CORS_ORIGINS
Remove-Item Env:SEED_SUPER_ADMIN_EMAIL, Env:SEED_SUPER_ADMIN_NAME, Env:SEED_SUPER_ADMIN_PASSWORD
Remove-Variable secret
```

4. Sign in on the live website with that email and password.
5. **Change the password straight away** (Forgot password on the login page).
6. Invite the rest of the staff from `/admin/staff`.

`NODE_ENV` and `CORS_ORIGINS` are not read by the seed itself (it never boots the
app), but they are part of the runbook block, so keep them when copy-pasting.

Why `.env` does not get in the way: `dotenv` never overrides a variable that is
already set in the window, so the production values win for that window only.
That is also why you must remove them afterwards, and close the window.

---

## 6. Verify it worked

**A. The log line** — `Super admin: created userId=<uuid>` is the proof.

**B. Look at the row (local only):**

```powershell
npx prisma studio
```

- `user`: filter `role = super_admin`. `email_verified` and `is_active` are
  `true`; `phone` and `image` are empty.
- `account`: the row for that `user_id` has `provider_id = credential` and a long
  `password` that is a hash, not the typed password.

**C. Sign in:**

- Local: `npm run start:dev` in this repo, the web app in `turaco-web`, then sign
  in. `GET /api/v1/me` returns `"role": "super_admin"` and `/admin/staff` opens.
- Production: the live login page.

A useful non-secret check that never prints the password:

```powershell
# After signing in through the web app, /api/v1/me must say super_admin.
Invoke-RestMethod "http://localhost:4000/api/v1/me" -Method Get
```

---

## 7. A second super admin

Two options:

```powershell
# 1. Same command, a different email -> another super admin.
$env:SEED_SUPER_ADMIN_EMAIL = "second@yourdomain.pk"
# ... same name/password steps, then npm run db:seed
```

or, normally, sign in as the first super admin and **invite** the second person
from `/admin/staff` with role **Super admin** (M2-03). They set their own
password on the accept page.

The same email twice changes nothing. An email that already belongs to a
`customer` is refused (see the error table).

---

## 8. Troubleshooting: `P1001: Can't reach database server` on Windows

`P1001` from `npx prisma migrate ...` is **not** a database problem on this
machine. Measured on November 13th, 2026 against `turaco_dev`:

| Check                                                | Result                               |
| ---------------------------------------------------- | ------------------------------------ |
| Node `pg` driver (the app, the HTTP tests, the seed) | connects in ~2 s, OK                 |
| TLS to all three Neon **IPv4** addresses             | ~250 ms + ~240 ms, OK                |
| TCP to all three Neon **IPv6** addresses             | timeout                              |
| IPv6 to Cloudflare (`2606:4700:4700::1111:443`)      | OK (IPv6 is not dead generally)      |
| `npx prisma migrate status`                          | 61.9 s OK once, then P1001 at 63.2 s |

Cause: Prisma's Rust schema engine tries resolved addresses **one at a time**
(there is no Node-style "Happy Eyeballs" race). The IPv6 route to AWS
`us-east-2` is broken, so it spends ~21 s × 3 IPv6 addresses ≈ 60 s before it
reaches IPv4 — right at the `connect_timeout=60` that `withConnectTimeout()`
adds in `prisma.config.ts`. That makes the result a coin toss. `migrate dev` is
worse than `migrate status` because it also creates a **shadow database**, so it
opens a second connection.

### Fix A — disable IPv6 on Wi-Fi for the command (most reliable)

Terminal **as Administrator**:

```powershell
Disable-NetAdapterBinding -Name "Wi-Fi" -ComponentID ms_tcpip6
```

In the normal window:

```powershell
npx prisma migrate status            # ~3 s instead of ~60 s
npx prisma migrate dev --name <short_name>
```

Then turn IPv6 back on (Administrator):

```powershell
Enable-NetAdapterBinding -Name "Wi-Fi" -ComponentID ms_tcpip6
```

The Wi-Fi may blink once. With IPv6 unbound the engine's IPv6 attempt fails
instantly and IPv4 wins.

### Fix B — no admin: give the CLI a bigger budget (slow but reliable)

Append `&connect_timeout=120` to `DIRECT_URL` in `.env` (local only, never
committed). It currently ends with `sslmode=require&channel_binding=require`:

```text
DIRECT_URL="postgresql://...neon.tech/turaco_dev?sslmode=require&channel_binding=require&connect_timeout=120"
```

`prisma.config.ts` respects a timeout already in the URL, so every CLI command
takes ~65 s but succeeds. Remove the extra parameter when you no longer need the
CLI.

### Fix C — pin the host to IPv4 in the hosts file (admin, temporary)

Open `C:\Windows\System32\drivers\etc\hosts` in Notepad **as Administrator** and
add one line (use an IPv4 address from `Resolve-DnsName <host> -Type A`):

```text
52.95.251.153 ep-soft-lake-b4gt3clj.c-6.us-east-2.aws.neon.tech
```

Neon can change that IP, so delete the line when you are done.

### Other notes

- If you only need to **apply** existing migrations, use
  `npx prisma migrate deploy` (no shadow database). That is also what Render and
  CI run.
- The IPv4-first `netsh` prefix policy
  (`netsh interface ipv6 set prefixpolicy ::ffff:0:0/96 60 4`) is still applied
  on this machine but no longer avoids this variant; do not rely on it alone.
  Full history: `docs/reference/prisma-cli-connectivity.md`.
- The Neon project sits in `us-east-2`, far from Pakistan (~250 ms per connect).
  Moving the dev project to Singapore would likely fix both the latency and this
  IPv6 path.

---

## 9. Error messages and fixes

Every message is one line from the `Seed` logger, and no message contains the
email, name or password.

| Message                                                                                                                 | Cause                                                                   | Fix                                                          |
| ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------ |
| `Set DIRECT_URL (or DATABASE_URL) in .env before seeding.`                                                              | No connection URL                                                       | Set `$env:DIRECT_URL` (production) or check `.env` (local)   |
| `Set both SEED_SUPER_ADMIN_EMAIL and SEED_SUPER_ADMIN_PASSWORD, or neither`                                             | Only one of the pair is set, or the password prompt was cancelled/empty | Set both, or neither                                         |
| `SEED_SUPER_ADMIN_EMAIL must be a valid email address`                                                                  | `owner`, `own er@example.com`, no dot in the domain                     | Use `name@domain.tld`                                        |
| `SEED_SUPER_ADMIN_PASSWORD must be 8 to 128 characters`                                                                 | Too short or too long (used exactly as typed)                           | Retry the prompt                                             |
| `SEED_SUPER_ADMIN_NAME must be 1 to 100 characters`                                                                     | Variable set but blank, or over 100 characters                          | Set a real name, or unset it for the `Super Admin` default   |
| `A user with SEED_SUPER_ADMIN_EMAIL already exists with the role customer; the seed never promotes an existing account` | That email already signed up (email or Google)                          | Use a different email, or promote/invite a real staff member |
| `P1001: Can't reach database server`                                                                                    | The Prisma CLI + the IPv6 path                                          | See section 8                                                |
| Build error before any seed output                                                                                      | TypeScript is broken                                                    | `npm run typecheck`, fix, retry                              |

A failed run writes nothing when the problem is a variable: the check runs
before the first write. Fix the value and run it again.

---

## 10. Safety rules

- **Never** put the three `SEED_SUPER_ADMIN_*` values in `.env`, `render.yaml`,
  Render's dashboard or any committed file.
- Never type the password inline (`-Password "..."`); it lands in the PowerShell
  history file. Always use `Read-Host -AsSecureString`.
- Always run the cleanup lines, and close the production window afterwards.
- The seed is manual: deploys never seed, and `npm run db:seed` is never part of
  a build command.
- The seed never logs the email, name, password or hash — only the outcome and
  the user id.

---

## 11. Cheat sheet

```powershell
# Local
Set-Location "D:\Professional\Personal\Turaco Ventures\turaco-ventures-api"
$env:SEED_SUPER_ADMIN_EMAIL = "you@example.com"
$secret = Read-Host "Super admin password (8 to 128 characters)" -AsSecureString
$env:SEED_SUPER_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $secret).Password
npm run db:seed
Remove-Item Env:SEED_SUPER_ADMIN_EMAIL, Env:SEED_SUPER_ADMIN_PASSWORD
Remove-Variable secret

# Production (after adding DIRECT_URL, DATABASE_URL, NODE_ENV, CORS_ORIGINS)
$env:SEED_SUPER_ADMIN_EMAIL = "you@yourdomain.pk"
$env:SEED_SUPER_ADMIN_NAME  = "Your Name"
$secret = Read-Host "Super admin password (8 to 128 characters)" -AsSecureString
$env:SEED_SUPER_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $secret).Password
npm run db:seed
Remove-Item Env:DIRECT_URL, Env:DATABASE_URL, Env:NODE_ENV, Env:CORS_ORIGINS
Remove-Item Env:SEED_SUPER_ADMIN_EMAIL, Env:SEED_SUPER_ADMIN_NAME, Env:SEED_SUPER_ADMIN_PASSWORD
Remove-Variable secret
```
