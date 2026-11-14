# OAuth setup: Google and Facebook client IDs and secrets

Status: ready to follow (November 14th, 2026)
Applies to: `turaco-api`
Related: M2-01 Better Auth, `src/auth/auth.ts`, `src/config/config.readers.ts`,
`docs/reference/auth-email-setup.md`, `render.yaml`

This guide creates the four values production needs to boot:

```env
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
FACEBOOK_CLIENT_ID=
FACEBOOK_CLIENT_SECRET=
```

In production (`NODE_ENV=production`) the API refuses to start without them
(M2-01, AC-9). In development they are optional; empty values simply keep
Google and Facebook login switched off.

---

## 1. The short version

1. Decide the **callback URLs** (section 2). Both providers need them.
2. Google: create a project, set up the consent screen, create a "Web
   application" OAuth client, and copy its **Client ID** and **Client secret**.
3. Facebook: create a Meta app with Facebook Login, add the callback URL, and
   copy its **App ID** and **App Secret**.
4. Put the four values in Render (and optionally your local `.env`).
5. Redeploy and test.

How the login flow works (why the callback URL matters):

```text
Browser ──► turaco-api /api/auth/sign-in/social ──► Google / Facebook login page
                                                          │
Browser ◄── session cookie ◄── turaco-api /api/auth/callback/<provider> ◄──┘
```

The provider sends the user back to the callback URL. If that URL is not on
the provider's allow-list, login fails with a "redirect_uri_mismatch" (Google)
or "URL blocked" (Facebook) error.

---

## 2. Your callback URLs

Better Auth is mounted at `/api/auth` and builds callbacks as:

```text
<BETTER_AUTH_URL>/api/auth/callback/google
<BETTER_AUTH_URL>/api/auth/callback/facebook
```

Write down the ones that apply to you:
\

| Environment                    | `BETTER_AUTH_URL`                   | Google callback                                              | Facebook callback                                              |
| ------------------------------ | ----------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------- |
| Local                          | `http://localhost:4000`             | `http://localhost:4000/api/auth/callback/google`             | `http://localhost:4000/api/auth/callback/facebook`             |
| Production (today)             | `https://<service>.onrender.com`    | `https://<service>.onrender.com/api/auth/callback/google`    | `https://<service>.onrender.com/api/auth/callback/facebook`    |
| Production (after decision 26) | `https://turacoventures.vercel.app` | `https://turacoventures.vercel.app/api/auth/callback/google` | `https://turacoventures.vercel.app/api/auth/callback/facebook` |

Use the exact value of `BETTER_AUTH_URL` you have set on Render. Replace
`<service>` with your Render service's hostname.

Tip: both providers accept several callback URLs. Add the local URL and every
production URL you might use. Then the decision 26 switch (production
`BETTER_AUTH_URL` moving to the web origin, see `docs/PROGRESS.md`) will not
break login.

---

## 3. Google

You need a Google account. Use one the business will keep (not a personal
throwaway), because whoever owns the project controls the login.

### 3.1 Create a project

1. Open <https://console.cloud.google.com>.
2. Top bar → project picker → **New project**.
3. Name: `Turaco Ventures`. Create, then make sure it is the selected project.

### 3.2 Set up the consent screen (Google Auth Platform)

1. Left menu → **APIs & Services** → **OAuth consent screen**. (Google may
   call this **Google Auth Platform**. The sections are the same.)
2. Click **Get started** and fill in:
   - **App name**: `Turaco Ventures` (users see this on the Google login screen).
   - **User support email**: your email.
   - **Audience**: **External** (any Google account can log in).
   - **Contact information**: your email.
3. Agree to the policy and **Create**.
4. **Data access** (or **Scopes**): add only `openid`, `.../auth/userinfo.email`
   and `.../auth/userinfo.profile`. These are "non-sensitive", so Google does
   not need to review the app.
5. **Branding**: optionally add the website home page, privacy policy and
   terms links. You will need them to publish (step 3.4).

### 3.3 Create the OAuth client (this gives the ID and secret)

1. **Clients** (or **APIs & Services → Credentials**) → **Create client** /
   **Create credentials → OAuth client ID**.
2. **Application type**: **Web application**.
3. **Name**: `turaco-api`.
4. **Authorized JavaScript origins**: add the web origins, for example
   `http://localhost:3000` and `https://turacoventures.vercel.app`.
5. **Authorized redirect URIs**: add **every Google callback URL** from
   section 2.
6. Click **Create**.
7. A dialog shows the **Client ID** and **Client secret**.
   **Copy both now.** Google may not show the secret again. Use **Download
   JSON** too and keep the file somewhere safe (not in the repo).
   - Client ID looks like `1234567890-abc...xyz.apps.googleusercontent.com`
     → `GOOGLE_CLIENT_ID`
   - Client secret looks like `GOCSPX-...` → `GOOGLE_CLIENT_SECRET`

If you lose the secret, open the client and **Add secret**. Then delete the
old one after updating Render.

### 3.4 Publish the app (so anyone can log in)

A new app starts in **Testing** mode: only the Google accounts listed under
**Audience → Test users** (up to 100) can log in.

- While developing, add your own Gmail as a test user.
- Before real customers use it: **Audience → Publish app** → status becomes
  **In production**. With only the three non-sensitive scopes above, no Google
  review is needed. Google may ask you to verify the brand (home page and
  privacy policy) before your logo shows on the login screen.

Changes in Google Cloud can take a few minutes to take effect.

---

## 4. Facebook (Meta)

You need a personal Facebook account. It becomes the app's admin.

### 4.1 Register as a developer

1. Open <https://developers.facebook.com> and log in.
2. If asked, click **Get started** and finish the developer registration
   (verify by phone or email).

### 4.2 Create the app

1. **My Apps** → **Create app**.
2. **App name**: `Turaco Ventures`. **Contact email**: your email.
3. **Use case**: **Authenticate and request data from users with Facebook
   Login**.
4. Business portfolio: choose **I don't want to connect a business portfolio
   yet** (you can add one later).
5. Finish and **Create app** (Meta asks for your Facebook password).

### 4.3 Configure Facebook Login

1. In the app dashboard → **Use cases** → **Authenticate and request data
   from users with Facebook Login** → **Customize**.
2. **Permissions**: make sure `email` and `public_profile` are added. Better
   Auth asks for these two.
3. **Settings** (Facebook Login settings):
   - **Client OAuth login**: Yes.
   - **Web OAuth login**: Yes.
   - **Enforce HTTPS**: Yes.
   - **Valid OAuth Redirect URIs**: add the **production Facebook callback
     URLs** from section 2 (they must be `https://`).
     `http://localhost` callbacks are allowed automatically while the app is
     in Development mode, so you usually don't need to add them.
4. **Save changes**.

### 4.4 Copy the App ID and App Secret

1. Left menu → **App settings** → **Basic**.
2. **App ID** (a number like `1234567890123456`) → `FACEBOOK_CLIENT_ID`.
3. **App secret** → click **Show**, re-enter your password, copy it
   → `FACEBOOK_CLIENT_SECRET`.

While you are on **Basic**, also fill in:

- **App domains**: e.g. `onrender.com` host and `turacoventures.vercel.app`.
- **Privacy policy URL** and **Terms of service URL** (pages on the website).
- **User data deletion**: a URL or instructions page explaining how a user
  asks you to delete their data.
- **App icon** (1024 × 1024) and **Category** (e.g. Travel).

Meta needs these before the app can go live.

### 4.5 Go live (so anyone can log in)

A new app is in **Development** mode: only people with a role on the app
(**App roles → Roles**: admins, developers, testers) can log in.

- While developing, log in with your own account (you are the admin), or add
  testers.
- Before real customers use it: switch the top-bar toggle from
  **Development** to **Live** (some dashboards call this **Publish**). Meta
  checks the fields from 4.4 first. Basic `email` and `public_profile` login
  normally does not need App Review.

---

## 5. Put the values in Render

1. Render dashboard → service **turaco-api** → **Environment**.
2. **Add environment variable** four times:

   | Key                      | Value                |
   | ------------------------ | -------------------- |
   | `GOOGLE_CLIENT_ID`       | Google Client ID     |
   | `GOOGLE_CLIENT_SECRET`   | Google Client secret |
   | `FACEBOOK_CLIENT_ID`     | Facebook App ID      |
   | `FACEBOOK_CLIENT_SECRET` | Facebook App secret  |

   Paste values **without quotes** and without spaces at either end.

3. **Save, rebuild and deploy**.
4. Check the deploy log: you should see Nest start and no
   `ConfigValidationError`. Then open
   `https://<service>.onrender.com/api/v1/health/live`.

Optional, for local testing: put the same four lines in your local `.env` and
restart `npm run start:dev`. The Google client already lists the localhost
callback; Facebook allows localhost in Development mode.

Never commit secrets: `.env` is git-ignored, and `render.yaml` should only
ever list these keys with `sync: false`, never their values.

---

## 6. Test the login

Ask the API to start a Google login. It returns the provider URL to open:

```bash
curl -X POST https://<service>.onrender.com/api/auth/sign-in/social \
  -H "Content-Type: application/json" \
  -H "Origin: https://turacoventures.vercel.app" \
  -d '{"provider":"google","callbackURL":"https://turacoventures.vercel.app"}'
```

Open the `url` from the response in a browser and log in. Repeat with
`"provider":"facebook"`. Once the web app has its login buttons, use those
instead.

---

## 7. Troubleshooting

| Symptom                                                                                   | Cause                                                                                                                      | Fix                                                   |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Deploy log: `GOOGLE_CLIENT_ID: required` (or similar)                                     | Variable missing or empty on Render                                                                                        | Add it (section 5) and redeploy                       |
| Google: `Error 400: redirect_uri_mismatch`                                                | Callback URL not in **Authorized redirect URIs**, or `BETTER_AUTH_URL` differs (http vs https, trailing slash, other host) | Add the exact URL shown in the error details          |
| Google: "Access blocked: app has not completed verification" / only some users can log in | App still in **Testing**                                                                                                   | Add test users, or **Publish app** (3.4)              |
| Google: `invalid_client`                                                                  | Wrong or deleted secret, or ID/secret from different clients                                                               | Copy both again from the same client                  |
| Facebook: "URL blocked: this redirect failed because the redirect URI is not whitelisted" | Callback not in **Valid OAuth Redirect URIs**                                                                              | Add the exact `https://` callback (4.3)               |
| Facebook: "App not active" / "feature unavailable"                                        | App in **Development** and you are not an app role                                                                         | Add yourself as tester, or switch to **Live** (4.5)   |
| Login works but email missing                                                             | `email` permission not added, or user's Facebook has no confirmed email                                                    | Add `email` permission (4.3)                          |
| Login returns to the wrong site                                                           | `BETTER_AUTH_URL` points elsewhere                                                                                         | Fix it on Render and update both providers' callbacks |

---

## 8. Ownership and rotation

- Note who owns the Google Cloud project and the Meta app. Add a second admin
  (Google: **IAM → Grant access**, role Owner; Meta: **App roles**) so the
  business does not depend on one personal account.
- To rotate a secret: create the new one, update Render, redeploy, confirm
  login, then delete the old one.
