# M2-06 first super admin seed notes

Date: November 13th, 2026
Spec: `docs/specs/M2/M2-06-first-super-admin-seed.spec.md`
Web counterparts: none (the seeded super admin uses the existing web login page)

## Q&A decisions (owner confirmed)

1. **Q: Where does the super admin's password come from?**
   - **A: An environment variable, `SEED_SUPER_ADMIN_PASSWORD`, set only in the PowerShell window that runs the seed and removed right after. The owner changes the password after the first sign-in.**
   - **Why:** it is the simplest way that matches the requirement ("a seed script using an environment variable"), it needs no web page or email to work, and the same steps work locally and in production. The password is typed at a hidden prompt, so it never appears on screen or in the PowerShell history file.
   - **Rejected option:** the seed creates a `super_admin` invite and prints the accept link. No password in a shell, but the printed link is a secret too, and it needs the web `/accept-invite` page and `WEB_URL` to be right first.
   - **Steps:** see "How to run it" below.

2. **Q: Should the app check the three `SEED_SUPER_ADMIN_*` variables when it starts?**
   - **A: No. Only the seed reads them (straight from `process.env`, like `DIRECT_URL` in `src/prisma/seed.ts`). They stay out of `src/config/config.logic.ts`.**
   - **Why:** the running server never needs them. If the app validated them, every Render deploy would need a super admin password stored in the dashboard for no reason, and a missing value could stop the API from starting.
   - **Example:** `.env.example` lists them in a commented "seed only" block with no real values; Render never gets them.

3. **Q: What if a user with that email already exists with another role (for example a customer who signed in with Google)?**
   - **A: The seed refuses with exit code `1` and changes nothing: "A user with SEED_SUPER_ADMIN_EMAIL already exists with the role customer; the seed never promotes an existing account".**
   - **Why:** if the seed promoted existing accounts, anyone who signed up with your email address before you ran the seed (for example through Google) would become super admin. Refusing closes that door.
   - **What to do if it happens:** use a different email for the super admin, or remove the customer account in Prisma Studio first (local only; for production, ask before touching data).

4. **Q: What if the super admin exists but is deactivated?**
   - **A: It stays deactivated; the seed logs a warning ("exists but is deactivated") and exits `0`.**
   - **Why:** the seed should not quietly undo a decision someone made in the admin screen. Lock-out cannot happen through the API anyway, because M2-03 refuses to deactivate the last active super admin.

5. **Q: Only one super admin ever, or one per email?**
   - **A: One per email. The seed looks only at `SEED_SUPER_ADMIN_EMAIL`: a new email creates another super admin, the same email again changes nothing.**
   - **Why:** it keeps the rule simple and the seed safe to run again. Normally you run it once; further staff (including more super admins) come from staff invites.

## How to run it (Q1 steps)

The seed is a command you run from your own machine. `dotenv` never overrides a variable already set in the window, so the values below win over `.env` for that window only.

### Local development database

`.env` already points at the development database, so only the three seed variables are needed. Run in PowerShell from the `turaco-ventures-api` folder:

```powershell
# 1. Set who the super admin is. The password prompt hides what you type
#    and keeps it out of the PowerShell history file.
$env:SEED_SUPER_ADMIN_EMAIL = "you@example.com"
$env:SEED_SUPER_ADMIN_NAME = "Your Name"
$secret = Read-Host "Super admin password (8 to 128 characters)" -AsSecureString
$env:SEED_SUPER_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $secret).Password

# 2. Run the seed (system settings, starter content, then the super admin).
npm run db:seed

# 3. Remove the values from this window.
Remove-Item Env:SEED_SUPER_ADMIN_EMAIL, Env:SEED_SUPER_ADMIN_NAME, Env:SEED_SUPER_ADMIN_PASSWORD
Remove-Variable secret
```

Expected last lines: `Super admin: created userId=<id>` the first time, `Super admin: unchanged userId=<id>` after that.

4. Start the API (`npm run start:dev`) and the web app, then sign in at the web login page with that email and password. You should land in the admin area; `GET /api/v1/me` shows `"role": "super_admin"`.

### Production database (once, after M2-06 is deployed)

1. Make sure the M2-06 code is on `main` and the Render deploy has finished (the deploy applies the migrations; the seed does not).
2. On your machine: `git checkout main`, `git pull`, `npm ci`.
3. Close VS Code agents first, so no agent can see the production connection string while it is set (`docs/STANDARDS.md` 16.8).
4. Run in a fresh PowerShell window from the `turaco-ventures-api` folder:

```powershell
# Production connection, for this window only (copy the direct URL from Neon).
$env:DIRECT_URL = "postgresql://...production-direct..."
$env:DATABASE_URL = $env:DIRECT_URL
$env:NODE_ENV = "production"
$env:CORS_ORIGINS = "http://localhost:3000"

# The super admin.
$env:SEED_SUPER_ADMIN_EMAIL = "you@yourdomain.pk"
$env:SEED_SUPER_ADMIN_NAME = "Your Name"
$secret = Read-Host "Super admin password (8 to 128 characters)" -AsSecureString
$env:SEED_SUPER_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $secret).Password

npm run db:seed

# Remove everything again.
Remove-Item Env:DIRECT_URL, Env:DATABASE_URL, Env:NODE_ENV, Env:CORS_ORIGINS
Remove-Item Env:SEED_SUPER_ADMIN_EMAIL, Env:SEED_SUPER_ADMIN_NAME, Env:SEED_SUPER_ADMIN_PASSWORD
Remove-Variable secret
```

5. Sign in on the live website with that email and password.
6. Change the password straight away: use "Forgot password" on the login page (needs the Resend values in Render), or the change-password option once the web account page has one.
7. Invite the rest of the staff from `/admin/staff` (M2-03).

If the seed prints an error, nothing was written when the problem is a variable (exit before any write); fix the value and run it again. Running it twice is always safe.

## Implementation guardrails for Prompt B

- Change only `src/prisma/` (new `super-admin-seed.logic.ts`, `super-admin-seed.ts`, their tests, and `seed.ts`), `test/super-admin-seed.e2e-spec.ts`, `.env.example`, `docs/reference/deployment-runbook.md` (copy the two blocks above) and `docs/PROGRESS.md`.
- Pure rules (reading and checking the variables, deciding what to do with an existing user) go in `super-admin-seed.logic.ts` and are unit tested first.
- Reuse `normalizeEmail` from `src/staff/staff.logic.ts` and `hashPassword` from `better-auth/crypto` (what `AuthService.hashPassword` wraps). No new dependency.
- Write the same `user` + `credential` `account` rows as `StaffInvitesService.createAcceptedUser`, in one transaction, with the password hashed before the transaction starts.
- Never log the email, name, password or hash; log the outcome and the user id only.
- No migration, no endpoint, no `openapi.json` change.
