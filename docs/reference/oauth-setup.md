# OAuth setup: Google and Facebook client IDs and secrets

Status: ready to follow (updated November 15th, 2026: Meta's new "Review →
Publish" flow, real website URLs, local testing after going live)
Applies to: `turaco-api`
Related: M2-01 Better Auth, `src/auth/auth.ts`, `src/config/config.readers.ts`,
`docs/reference/gmail-api-email-setup.md`, `render.yaml`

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

| Environment                               | `BETTER_AUTH_URL`                   | Google callback                                              | Facebook callback                                              |
| ----------------------------------------- | ----------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------- |
| Local, with the web running (recommended) | `http://localhost:3000`             | `http://localhost:3000/api/auth/callback/google`             | `http://localhost:3000/api/auth/callback/facebook`             |
| Local, API only (Swagger or curl)         | `http://localhost:4000`             | `http://localhost:4000/api/auth/callback/google`             | `http://localhost:4000/api/auth/callback/facebook`             |
| Production (since November 16th, 2026)    | `https://turacoventures.vercel.app` | `https://turacoventures.vercel.app/api/auth/callback/google` | `https://turacoventures.vercel.app/api/auth/callback/facebook` |

Use the exact value of `BETTER_AUTH_URL` you have set on Render.

Production uses the web origin since November 16th, 2026 (decision 26, web
spec M2-00): the web's Next.js rewrites forward `/api/auth/*` to this API, so
the provider returns the user to `turacoventures.vercel.app`, the session
cookie lands on the website's own domain, and email links open there too.
Start social sign-in through the website as well (section 6): the state
cookie Better Auth sets at the start must be on the same domain as the
callback.

Tip: both providers accept several callback URLs. Add the local and production
URLs above. Old `https://<service>.onrender.com/api/auth/callback/...` entries
can be removed once production sign-in works.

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
   not need to review the app. Keep this project to these three scopes: auth
   email uses its own project (`turaco-mail`, see `gmail-api-email-setup.md`),
   because its sensitive `gmail.send` scope here could bring a Google review
   to sign-in.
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
   - **Valid OAuth Redirect URIs**: add **both production Facebook callback
     URLs** from section 2 (they must be `https://`):
     - `https://turacoventures.vercel.app/api/auth/callback/facebook`
       `http://localhost` callbacks are allowed automatically **only while the
       app is unpublished**. After you publish, local login needs a test app
       (section 4.6).
4. **Save changes**.

### 4.4 Copy the App ID and App Secret

1. Left menu → **App settings** → **Basic**.
2. **App ID** (a number like `1234567890123456`) → `FACEBOOK_CLIENT_ID`.
3. **App secret** → click **Show**, re-enter your password, copy it
   → `FACEBOOK_CLIENT_SECRET`.

While you are on **Basic**, also fill in (Meta needs these before it lets you
publish):

| Field                    | Value                                                                                                |
| ------------------------ | ---------------------------------------------------------------------------------------------------- |
| **App domains**          | `turacoventures.vercel.app` and `<service>.onrender.com` (full hostnames, see note below)            |
| **Contact email**        | an inbox the business reads                                                                          |
| **Privacy policy URL**   | `https://turacoventures.vercel.app/privacy`                                                          |
| **Terms of service URL** | `https://turacoventures.vercel.app/terms`                                                            |
| **User data deletion**   | choose **Data deletion instructions URL** → `https://turacoventures.vercel.app/privacy#your-choices` |
| **App icon**             | 1024 × 1024 PNG or JPG                                                                               |
| **Category**             | Travel                                                                                               |

Notes:

- **App domains** must be the full hostnames. `vercel.app` and `onrender.com`
  on their own are shared domains that Meta rejects.
- The **"Your choices"** section of the privacy page (`#your-choices`) already
  explains how to ask for deletion (WhatsApp, phone or email). That is all
  Meta needs, so no deletion callback endpoint is required in the API.
- Click **Save changes** at the bottom of the page. Meta silently keeps the
  old values if you leave without saving.

### 4.5 Publish (so anyone can log in)

An unpublished app only lets people with a role on the app (**App roles →
Roles**: admins, developers, testers) log in. Everyone else sees "App not
active".

Meta's dashboard (2026) does this from the left menu, not a top-bar toggle:

1. **Review → Testing**: expand **Authenticate and request data from users
   with Facebook Login**. If it lists `email` or `public_profile` as needing a
   test, make one successful call. The simplest way: **Open Graph API
   Explorer** → pick the Turaco Ventures app → **Generate Access Token**
   (tick `email`) → run `me?fields=id,name,email` → **Submit**. A real login
   through `/api/auth/sign-in/social` also counts. Meta can take up to 24
   hours to record the test.
2. **Review → Verification**: not needed. Business verification is only
   required for advanced permissions or business features, not for
   `email` and `public_profile`.
3. **Review → App Review**: not needed, for the same reason. Do not add
   other permissions, or Meta will ask for a review.
4. **Publish**: the page shows a checklist. When every item is green, click
   **Publish**. The sidebar badge changes from **Unpublished** to
   **Published**.

If **Publish** stays greyed out, the checklist on that page names the
missing item; see the troubleshooting table (section 7).

Before real customers see a "Continue with Facebook" button, add a line to
the website's privacy policy saying that Google or Facebook login gives us
your name, email and profile photo, used only to create your account. That is
a `turaco-web` change (its own spec), not something Meta checks today.

### 4.6 Local login after publishing (test app)

A published app no longer accepts `http://localhost` callbacks, and
**Enforce HTTPS** stops you adding them. Use a separate test app for local
work:

1. Top-left app picker → **Create test app** (a child of Turaco Ventures;
   it stays unpublished, so localhost callbacks keep working).
2. Copy the test app's own **App ID** and **App secret** into your local
   `.env` as `FACEBOOK_CLIENT_ID` and `FACEBOOK_CLIENT_SECRET`.
3. Keep the main app's values on Render only.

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

Optional, for local testing: put the Google values and the Facebook **test
app** values (4.6) in your local `.env` and restart `npm run start:dev`. The
Google client already lists the localhost callback.

`render.yaml` does not list these four keys today, so they live only in the
Render dashboard. That is fine: Render keeps dashboard variables across
Blueprint syncs. If you ever add them to `render.yaml`, use `sync: false` and
never write the values there. Never commit secrets: `.env` is git-ignored.

---

## 6. Test the login

Ask the API to start a Google login. It returns the provider URL to open:

```bash
curl -X POST https://turacoventures.vercel.app/api/auth/sign-in/social \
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
| Facebook: "App not active" / "feature unavailable"                                        | App is **Unpublished** and you are not an app role                                                                         | Add yourself as tester, or **Publish** (4.5)          |
| Facebook: **Publish** greyed out, nothing under **Required actions**                      | An item on the **Publish** page checklist is open, usually the use case test (4.5 step 1) or an unsaved **Basic** field    | Read the checklist on **Publish**; fix that item      |
| Facebook: "Invalid privacy policy URL" / "data deletion URL"                              | Page not public, redirects, or its host is missing from **App domains**                                                    | Open the URL logged out; add the host (4.4)           |
| Facebook: "Can't load URL: the domain isn't included in the app's domains"                | Host of `BETTER_AUTH_URL` missing from **App domains**                                                                     | Add the full hostname (4.4)                           |
| Facebook: login works on Render but not on `localhost` after publishing                   | Published apps reject `http://localhost`                                                                                   | Use a test app locally (4.6)                          |
| Login works but email missing                                                             | `email` permission not added, or user's Facebook has no confirmed email                                                    | Add `email` permission (4.3)                          |
| Login returns to the wrong site                                                           | `BETTER_AUTH_URL` points elsewhere                                                                                         | Fix it on Render and update both providers' callbacks |

---

## 8. Ownership and rotation

- Note who owns the Google Cloud project and the Meta app. Add a second admin
  (Google: **IAM → Grant access**, role Owner; Meta: **App roles**) so the
  business does not depend on one personal account.
- To rotate a secret: create the new one, update Render, redeploy, confirm
  login, then delete the old one.
