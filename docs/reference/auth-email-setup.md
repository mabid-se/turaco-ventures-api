# Auth email setup: Resend sandbox + Gmail (no domain)

Status: ready for local development (November 9th, 2026)
Applies to: `turaco-api`
Related: M2-01 Better Auth, `.env.example`, `src/auth/auth-email.ts`

This guide sets up verification and password-reset emails without buying a
domain. It uses Resend's sandbox sender and the Gmail address that owns the
Resend account.

---

## 1. The short version

Resend gives every new account a test sender:

```text
onboarding@resend.dev
```

That sender can deliver **only to the email address that owns the Resend
account**. It cannot send to arbitrary users until you verify a domain.

So the local setup is:

1. Create a free Resend account with your Gmail address.
2. Put the Resend API key and `onboarding@resend.dev` in `.env`.
3. Sign up in the app with **that same Gmail address**.
4. The verification and reset emails arrive in your Gmail inbox.

The flow is:

```text
turaco-api  ──►  Resend  ──►  your Gmail inbox
   ▲                               │
   └──────── click the link ───────┘
```

No domain, DNS records or paid plan are needed for this.

---

## 2. What you need

- A Gmail address that will own the Resend account.
- A free [Resend](https://resend.com) account.
- This API running locally on `http://localhost:4000`.
- Access to the local `.env` file (never commit it).

Optional: the `turaco-web` app on `http://localhost:3000` if you want to click
through a real sign-up form instead of using `curl`.

---

## 3. Step-by-step

### 3.1 Create the Resend account

1. Go to <https://resend.com> and sign up.
2. Use the Gmail address you want to receive test emails at.
3. Verify that email if Resend asks you to.
4. Do **not** add a domain yet. The sandbox sender works without one.

### 3.2 Create an API key

1. Open **API Keys** in the Resend dashboard.
2. Choose **Create API Key**.
3. Name it something like `turaco-api-local`.
4. Permission: **Sending access** is enough.
5. Create it and copy the key. Resend shows it only once.

The key starts with `re_`. Treat it like a password.

### 3.3 Generate `BETTER_AUTH_SECRET`

The API now requires this value in development. Generate 32 random bytes and
base64-encode them.

PowerShell:

```powershell
$b = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
[Convert]::ToBase64String($b)
```

Git Bash, macOS or Linux:

```bash
openssl rand -base64 32
```

Copy the output. Do not reuse a production secret locally.

### 3.4 Add the variables to `.env`

Open `.env` and add or update these values:

```env
# --- Better Auth ---
BETTER_AUTH_SECRET=the-value-from-step-3.3
BETTER_AUTH_URL=http://localhost:3000

# --- Resend sandbox ---
RESEND_API_KEY=re_your_api_key_here
EMAIL_FROM="Turaco Ventures <onboarding@resend.dev>"
```

Keep the existing database and CORS values:

```env
NODE_ENV=development
PORT=4000
CORS_ORIGINS=http://localhost:3000
DATABASE_URL=...
DIRECT_URL=...
```

Optional values can stay empty in development:

```env
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
FACEBOOK_CLIENT_ID=
FACEBOOK_CLIENT_SECRET=
```

Notes:

- `BETTER_AUTH_URL` is the address people use to reach auth. With the web
  running, that is the website (`http://localhost:3000`, which rewrites
  `/api/auth/*` to this API on port 4000), the same as production
  (`https://turacoventures.vercel.app` on Render since November 16th, 2026).
  Testing the API alone (Swagger or curl, no web)? Use
  `http://localhost:4000` instead. If it points somewhere else, verification
  and reset links open the wrong address.
- Empty optional values count as “not configured”. The app still boots, but
  Google/Facebook stay disabled.
- Quotes around `EMAIL_FROM` are safe in `.env`. In a hosting dashboard, enter
  the value **without** the surrounding quotes.
- Never commit `.env`. It is already git-ignored.

### 3.5 Restart the API

Stop the dev server and start it again so the config is re-read:

```bash
npm run start:dev
```

The app validates the environment at startup. If a value is missing or invalid,
it exits with a message like:

```text
Invalid environment configuration:
- BETTER_AUTH_SECRET: required
```

Fix the named variable and start again. The error never prints the value.

### 3.6 Create your test account

Use the **same Gmail address that owns the Resend account**. A different address
will be rejected by the sandbox sender.

With `curl`:

```bash
curl -i -X POST http://localhost:4000/api/auth/sign-up/email \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test User",
    "email": "your.address@gmail.com",
    "password": "Password123!"
  }'
```

Expected: HTTP `200` with a user object. `emailVerified` is `false` at this
point.

If you use the web app, sign up through the normal form with the same Gmail
address.

### 3.7 Verify the email

1. Open the Gmail inbox for that address.
2. Look for **“Verify your email address”**. Check Spam if it is not in Inbox.
3. Click the link. It points at:

   ```text
   http://localhost:4000/api/auth/verify-email?token=...&callbackURL=...
   ```

4. Better Auth verifies the account. Without a frontend callback page, the
   final redirect may show `404`; that does not undo the verification.
5. Sign in:

   ```bash
   curl -i -c cookies.txt -X POST http://localhost:4000/api/auth/sign-in/email \
     -H "Content-Type: application/json" \
     -d '{
       "email": "your.address@gmail.com",
       "password": "Password123!"
     }'
   ```

   Expected: HTTP `200` and `"emailVerified": true`.

The verification link expires after one hour. If it expired, call
`POST /api/auth/send-verification-email` (or sign up again is not needed) to get
a fresh one.

### 3.8 Test password reset

1. Request a reset:

   ```bash
   curl -i -X POST http://localhost:4000/api/auth/request-password-reset \
     -H "Content-Type: application/json" \
     -d '{
       "email": "your.address@gmail.com",
       "redirectTo": "http://localhost:3000/reset-password"
     }'
   ```

2. Open the **“Reset your password”** email.
3. The email link looks like:

   ```text
   http://localhost:4000/api/auth/reset-password/<token>?callbackURL=http%3A%2F%2Flocalhost%3A3000%2Freset-password
   ```

4. Clicking it redirects to the frontend with the token in the query string. Until
   that page exists, copy the token from the email URL and submit it directly:

   ```bash
   curl -i -X POST http://localhost:4000/api/auth/reset-password \
     -H "Content-Type: application/json" \
     -d '{
       "newPassword": "NewPassword123!",
       "token": "the-token-from-the-email-url"
     }'
   ```

5. Sign in with the new password. The old password must now fail.

`redirectTo` must use an origin listed in `CORS_ORIGINS` (for example
`http://localhost:3000`). Otherwise Better Auth rejects it with an origin error.

---

## 4. Troubleshooting

| Symptom                                                                   | Likely cause                                                      | Fix                                                                               |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| App exits on startup: `BETTER_AUTH_SECRET: required`                      | Missing secret                                                    | Add it to `.env`, restart.                                                        |
| App exits: `BETTER_AUTH_URL: must be a valid http(s) URL`                 | Typo such as `localhost:4000` without `http://`                   | Use `http://localhost:4000`.                                                      |
| API log: `Auth email failed to send (verification)`                       | Bad/missing API key, wrong `EMAIL_FROM`, or recipient not allowed | Check Resend **API Keys** and **Emails → Logs**.                                  |
| Resend returns `403` “only send testing emails to your own email address” | The signup email differs from the Resend account email            | Sign up with the Gmail that owns Resend.                                          |
| Same `403` even though the address is correct                             | Recipient was written as `Name <email>`                           | Use the bare address; this API already does, but a custom script may not.         |
| No email arrives                                                          | Spam folder, wrong Gmail account, or key revoked                  | Check Spam, confirm the Resend account email, create a new key.                   |
| `429` from Resend                                                         | Free-tier daily limit reached                                     | Wait until the limit resets, or use a paid plan.                                  |
| Verification link expired                                                 | Default lifetime is one hour                                      | Request a new verification email.                                                 |
| Reset link opens a `404` page                                             | The frontend reset page does not exist yet                        | Copy the token from the URL and call `POST /api/auth/reset-password`.             |
| Reset request fails with an origin error                                  | `redirectTo` is not in `CORS_ORIGINS`                             | Add the origin to `CORS_ORIGINS` and restart.                                     |
| Emails work in one terminal but not another                               | Different `.env` or `NODE_ENV=test`                               | Use `NODE_ENV=development`; test mode records emails in memory and sends nothing. |

Resend's test addresses (`delivered@resend.dev`, `bounced@resend.dev`, etc.) only
simulate delivery events. They do not give you an inbox, so they cannot be used
to click a verification link.

---

## 5. Multiple developers or multiple test users

The sandbox sender is tied to one Resend account owner. Options:

- **One Resend account per developer.** Each person uses their own Gmail and
  their own API key. Cleanest and free.
- **Gmail SMTP for local development.** Works with any recipient, but needs a
  Google App Password, a small change to `src/auth/auth-email.ts`, and a new
  package. Free Gmail allows roughly 500 recipients/day, and deliverability is
  weaker. Not recommended for production.
- **A local mail catcher such as Mailpit.** Every email stays on the machine and
  any recipient works. Also needs an SMTP code path and a local tool.

Do not share the sandbox sender with real users. It only delivers to the account
owner.

---

## 6. Moving to production

The sandbox sender is for development only. Before real users receive auth
emails:

1. Buy a domain (Cloudflare Registrar, Namecheap, etc.).
2. In Resend, open **Domains → Add Domain**.
3. Add the DNS records Resend shows you (SPF, DKIM and ideally DMARC).
4. Wait until the domain status is **Verified**.
5. Change only the sender in the production environment:

   ```env
   EMAIL_FROM="Turaco Ventures <no-reply@yourdomain.com>"
   ```

6. Keep `RESEND_API_KEY` in the hosting environment, never in git.
7. Send a real sign-up and password reset to a non-owner address.

No application code changes are needed. The API reads `EMAIL_FROM` from config,
and `src/auth/auth-email.ts` already sends through Resend.

Production checklist:

- [ ] Domain verified in Resend
- [ ] SPF, DKIM and DMARC records present
- [ ] `EMAIL_FROM` uses the verified domain
- [ ] `RESEND_API_KEY` stored in the host’s secret settings
- [ ] Test email reaches a Gmail address that does **not** own the Resend account
- [ ] `onboarding@resend.dev` is gone from every production environment

Resend’s free tier is currently 3,000 emails per month with a daily cap; verify
the current limits on their pricing page before relying on them.

---

## 7. Security rules

- Never commit `.env` or paste the API key into docs, tickets or chat.
- The Resend API key is shown once; store it only in `.env` (local) or the host’s
  secret store (production).
- Do not log verification or reset tokens. The app logs only
  `Auth email failed to send (kind)`, never the URL or token.
- Rotate the key immediately if it leaks: delete it in Resend and create a new
  one.
- `onboarding@resend.dev` must never be used in production.
- `BETTER_AUTH_SECRET` must be different per environment and must not be shared
  between local and production.

---

## 8. What the code does

- `src/auth/auth-email.ts` builds the sender.
  - In `NODE_ENV=test` it records messages in memory and sends nothing.
  - Otherwise it calls Resend with `RESEND_API_KEY` and `EMAIL_FROM`.
  - If either value is missing in development, it logs a warning and skips the
    send instead of crashing.
- `src/auth/auth.ts` passes the two Better Auth callbacks
  (`sendVerificationEmail`, `sendResetPassword`) to that sender.
- `src/config/config.logic.ts` and `src/config/config.readers.ts` validate the
  variables at startup.
- `/api/auth/*` is mounted as Express middleware in `src/common/setup-app.ts`,
  outside the `/api/v1` prefix.
