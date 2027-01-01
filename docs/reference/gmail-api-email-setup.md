# Auth email setup: Gmail API (no domain needed)

Status: implemented (spec `M2-11-gmail-api-auth-email`, merged in PR #39 on November 20th, 2026)
Applies to: `turaco-api` (local `.env` and Render)
Replaces: `docs/reference/gmail-api-email-setup.md` (Resend)

This guide makes the API send verification, password-reset and staff-invite
emails from one Gmail account, through the Gmail API. It reaches any email
address and needs no domain. It takes about 20 minutes and is done once.

---

## 1. How it works

```text
Sign-up on the website
        │
        ▼
turaco-api ──(1) refresh token ──► Google: oauth2.googleapis.com/token
        │    ◄── short-lived access token (1 hour) ──
        │
        └──(2) access token + email ──► Google: gmail.googleapis.com ... /send
                                               │
                                               ▼
                                       the user's inbox
```

You create three values once and put them in Render:

| Variable              | What it is                                                                 |
| --------------------- | -------------------------------------------------------------------------- |
| `GMAIL_CLIENT_ID`     | Identifies the API to Google (like a username for the app)                 |
| `GMAIL_CLIENT_SECRET` | The app's password                                                         |
| `GMAIL_REFRESH_TOKEN` | Long-lived permission from the Gmail account to **send** mail as itself    |
| `EMAIL_FROM`          | Already exists; changes to `Turaco Ventures <the-sending-gmail@gmail.com>` |

The permission (scope) is `gmail.send` only: it can send mail, but it cannot
read, list or delete anything in that inbox.

Limits: about **500 recipients a day** for a free Gmail account. Enough until
the business has its own domain.

---

## 2. Choose the sending Gmail account

1. Pick one of:
   - **The business contact address `turacoventures@gmail.com`** (already shown
     on the website and named as "Gmail (Google)" on the privacy page). A
     customer who replies to a verification email reaches the business.
   - **A new dedicated account**, for example `turacoventures.mail@gmail.com`.
     Keeps auth emails out of the business inbox.

   Not your personal Gmail: customers would see it as the sender.

2. Turn on **2-Step Verification** for it (myaccount.google.com → Security).
3. Keep the password somewhere safe. **Changing this account's password later
   cancels the refresh token** (section 9 says how to make a new one).

Every step below that asks you to sign in to Google means this account,
unless it says otherwise.

---

## 3. Create a separate Google Cloud project and turn on the Gmail API

Use a **new project**, not the one Google sign-in uses
(`docs/reference/oauth-setup.md`).

Why: the consent screen and its scopes belong to the whole project. The
sign-in project keeps only non-sensitive scopes (`openid`, email, profile), so
Google never needs to review it. `gmail.send` is a sensitive scope; adding it
there could make Google ask for a review of the sign-in app and apply the
100-user limit for unverified apps to customers signing in with Google. A
separate project keeps the two apart.

1. Open <https://console.cloud.google.com> (signed in as the sending account is
   simplest; any account you control works).
2. Top bar → project picker → **New project** → name it `turaco-mail` →
   **Create**, then make sure it is the selected project.
3. Go to **APIs & Services → Library**.
4. Search for **Gmail API**, open it and click **Enable**.

---

## 4. Set up the consent screen and create the OAuth client

All of section 4 happens in the `turaco-mail` project. Google renamed this
area in 2025. If you see **Google Auth Platform** in the menu, use the steps as
written; older projects may call it **APIs & Services → OAuth consent
screen**, with the same fields.

### 4.1 Branding

1. Go to **Google Auth Platform → Branding** (or click **Get started**).
2. App name: `Turaco Ventures Mail`. User support email: your email.
3. Audience: **External**. Contact email: your email. Agree and **Create**.
4. Open **Branding** again and complete it, or **Publish app** (4.3) stays
   greyed out with "configure the branding page":
   - App logo: **leave empty** (a logo makes Google require a brand review).
   - Application home page: `https://turacoventures.vercel.app`
   - Privacy policy link: `https://turacoventures.vercel.app/privacy`
   - Terms of service link: `https://turacoventures.vercel.app/terms`
   - Authorized domains → **Add domain**: `turacoventures.vercel.app`
   - Developer contact information: your email. Click **Save**.

   Only you ever see this app's consent screen, so these are formalities.

### 4.2 Add the Gmail permission

1. Go to **Google Auth Platform → Data Access → Add or remove scopes**.
2. In the filter, type `gmail.send` and tick
   `https://www.googleapis.com/auth/gmail.send`
   ("Send email on your behalf").
3. Click **Update**, then **Save**.

It appears under "Your sensitive scopes". That is expected.

### 4.3 Publish the app (important)

1. Go to **Google Auth Platform → Audience**.
2. Under **Publishing status**, click **Publish app** → **Confirm**.
   The status must say **In production**.

Why: while the app is in **Testing**, Google cancels refresh tokens after
**7 days** and emails silently stop. In production they last until you cancel
them. You do **not** need Google's verification: only you approve this app,
and you will just see a "Google hasn't verified this app" screen once (5.4).

If Google asks you to submit for verification, you can ignore it; that is only
needed when more than 100 outside people would approve the app.

### 4.4 Create the OAuth client

1. Go to **Google Auth Platform → Clients → Create client**
   (older menu: **APIs & Services → Credentials → Create credentials → OAuth
   client ID**).
2. Application type: **Web application**.
3. Name: `turaco-api-gmail`.
4. Under **Authorized redirect URIs**, click **Add URI** and paste exactly:

   ```text
   https://developers.google.com/oauthplayground
   ```

5. Click **Create**.
6. Copy the **Client ID** and **Client secret** into a temporary note. These
   are `GMAIL_CLIENT_ID` and `GMAIL_CLIENT_SECRET`.
   New consoles show the secret only once, so copy it now (or download the JSON).

---

## 5. Get the refresh token (OAuth Playground)

The OAuth Playground is Google's own page for creating tokens by hand.

1. Open <https://developers.google.com/oauthplayground> in a **private /
   incognito window**, so you sign in with the sending account only.
2. Click the **gear icon** (top right):
   - Tick **Use your own OAuth credentials**.
   - Paste the **Client ID** and **Client secret** from 4.4.
   - Leave "OAuth flow: Server-side" and "Access type: Offline".
   - Close the panel.
3. On the left, under **Step 1**, ignore the list. In the box
   **Input your own scopes**, paste:

   ```text
   https://www.googleapis.com/auth/gmail.send
   ```

   and click **Authorize APIs**.

4. Sign in as the **sending Gmail account**. Google shows **"Google hasn't
   verified this app"**: click **Advanced → Go to Turaco Ventures Mail (unsafe)**.
   It is your own app, so this is safe. Then click **Continue** / **Allow**.
5. Back in the Playground, **Step 2** opens. Click **Exchange authorization
   code for tokens**.
6. Copy the **Refresh token** (starts with `1//`). This is
   `GMAIL_REFRESH_TOKEN`. You can ignore the access token; the API makes its own.

No refresh token? Go to <https://myaccount.google.com/permissions> as the
sending account, remove **Turaco Ventures Mail**, and repeat this section. Google
only hands out a refresh token the first time an app is approved.

---

## 6. Check the token works (optional, 1 minute)

In PowerShell, replace the three values and run:

```powershell
$body = @{
  client_id     = "YOUR_CLIENT_ID"
  client_secret = "YOUR_CLIENT_SECRET"
  refresh_token = "YOUR_REFRESH_TOKEN"
  grant_type    = "refresh_token"
}
(Invoke-RestMethod -Method Post -Uri "https://oauth2.googleapis.com/token" -Body $body).scope
```

Expected output: `https://www.googleapis.com/auth/gmail.send`.
An `invalid_grant` or `invalid_client` error means a value was copied wrong.

Close the window afterwards so the values do not stay in your shell history
longer than needed (or run `Clear-History`).

---

## 7. Put the values in the API

### 7.1 Local `.env`

```env
GMAIL_CLIENT_ID=1234567890-abc.apps.googleusercontent.com
GMAIL_CLIENT_SECRET=GOCSPX-...
GMAIL_REFRESH_TOKEN=1//0g...
EMAIL_FROM="Turaco Ventures <turacoventures.mail@gmail.com>"
```

Remove `RESEND_API_KEY`; the API no longer reads it. Restart `npm run start:dev`.

Using the same refresh token locally and on Render is fine (it is one sender),
but local test emails then count toward the same 500-a-day limit.

### 7.2 Render

Render dashboard → **turaco-api → Environment → Add environment variable**:

| Key                   | Value                                                               |
| --------------------- | ------------------------------------------------------------------- |
| `GMAIL_CLIENT_ID`     | from 4.4                                                            |
| `GMAIL_CLIENT_SECRET` | from 4.4                                                            |
| `GMAIL_REFRESH_TOKEN` | from 5.6                                                            |
| `EMAIL_FROM`          | `Turaco Ventures <turacoventures.mail@gmail.com>` (no outer quotes) |

`EMAIL_FROM` must use **the same Gmail address that approved the app** in 5.4.
Gmail replaces any other address with that account's address.

Order matters: add these **before** the M2-11 code is merged. The new version
refuses to start in production without them, and Render then keeps the old
version running. After the M2-11 deploy succeeds, delete `RESEND_API_KEY` from
Render and delete the key in the Resend dashboard.

Nothing changes in Vercel.

---

## 8. Test it

1. Open <https://turacoventures.vercel.app/register> and sign up with an email
   that is **not** the sending Gmail account (for example a friend's or a
   second address of yours).
2. The **"Verify your email address"** email arrives from Turaco Ventures.
   Check Spam the first time; mark it "Not spam" if needed.
3. Open the sending Gmail account's **Sent** folder: the email is there too.
4. In Render → **Logs**, there is no `Notification failed (email, ...)` line.

---

## 9. Troubleshooting

The API logs one warning per failed email (M7-06): `Notification failed (email, <kind>): <reason>`, where `<kind>`
names the message, for example `auth.verification`, `auth.reset` or `auth.staff-invite`.

| Reason in Render's log                                  | Meaning                                                                                                             | Fix                                                                                      |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `token refresh failed (400 invalid_grant)`              | The refresh token is dead: password changed, access removed, app left in Testing for 7 days, or unused for 6 months | Check 4.3 says **In production**, redo section 5, update `GMAIL_REFRESH_TOKEN` in Render |
| `token refresh failed (401 invalid_client)`             | Client ID or secret is wrong, or the client was deleted                                                             | Copy both again from **Clients**, update Render                                          |
| `gmail send failed (403 accessNotConfigured)`           | The Gmail API is not enabled in this project                                                                        | Section 3                                                                                |
| `gmail send failed (403 insufficientPermissions)`       | The token was made without the `gmail.send` scope                                                                   | Redo section 5 with the exact scope                                                      |
| `gmail send failed (429 ...)` or `dailyLimitExceeded`   | Gmail's daily sending limit reached                                                                                 | Wait until the next day; for more volume, move to a domain-based provider                |
| `timeout` / `network error`                             | Google did not answer in 10 seconds                                                                                 | Usually temporary; the user can ask for the email again                                  |
| `Notification skipped (email, ...): ... not configured` | A variable is missing (development only; production will not start)                                                 | Add the missing variable                                                                 |
| No error, but no email                                  | Landed in Spam, or `EMAIL_FROM` uses a different address than the sending account                                   | Check Spam; make `EMAIL_FROM` match the account from 5.4                                 |

---

## 10. Security rules

- `GMAIL_CLIENT_SECRET` and `GMAIL_REFRESH_TOKEN` are passwords. Keep them only
  in `.env` (git-ignored) and Render's environment. Never in git, docs, tickets
  or chat.
- If either leaks: in the sending account open
  <https://myaccount.google.com/permissions>, remove **Turaco Ventures Mail** (this
  cancels the refresh token), then in **Clients** reset the client secret, and
  redo sections 5 and 7.
- The scope is `gmail.send` only. Never add read or modify scopes to this client.
- The API never logs tokens, secrets, links or recipient addresses.

---

## 11. Later: moving to your own domain

When the business buys a domain, a domain-based provider (Resend, Brevo,
Postmark) gives better deliverability and no 500-a-day cap. That is a separate
task; this setup can stay until then.
