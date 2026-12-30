# Google Contacts setup (M9-03)

Status: the API is ready for it (December 31st, 2026). **Do this when the web part of M9-03 is live**, because Google cancels access that is
not used for 6 months. Takes about 20 minutes, once. Until then the button stays hidden and everything else works.

You will end up with three values:

| Value                           | What it is                                   |
| ------------------------------- | -------------------------------------------- |
| `GOOGLE_CONTACTS_CLIENT_ID`     | The app's name at Google                     |
| `GOOGLE_CONTACTS_CLIENT_SECRET` | The app's password                           |
| `GOOGLE_CONTACTS_REFRESH_TOKEN` | The account's permission to use its contacts |

## 1. Choose the Google account

1. Use a Google account in the Turaco business name. `turacoventures@gmail.com` works, or create a free one at
   <https://accounts.google.com/signup>.
2. Turn on 2-Step Verification: <https://myaccount.google.com/security>.
3. Do not share its password with staff. Anyone signed in can see all its contacts and email.

Use this account for every step below.

## 2. Create the project

1. Open <https://console.cloud.google.com>.
2. Project picker (top) → **New project** → name it `turaco-contacts` → **Create** → select it.
   Do not reuse the sign-in or mail project.
3. **APIs & Services → Library** → search **Google People API** → **Enable**.

If Google asks for a bank card, stop and ask before going on.

## 3. Set up the permission screen

1. Open **Google Auth Platform → Get started**.
2. App name: `Turaco Ventures Contacts`. Support and contact email: your email.
3. Audience: choose **External**. Agree and **Create**.
4. **Branding:** leave the logo empty, then fill in and **Save**:
   - Home page: `https://turacoventures.vercel.app`
   - Privacy policy: `https://turacoventures.vercel.app/privacy`
   - Terms: `https://turacoventures.vercel.app/terms`
   - Authorized domain: `turacoventures.vercel.app`
5. **Data Access → Add or remove scopes** → tick `https://www.googleapis.com/auth/contacts` → **Update** → **Save**.
6. **Audience → Publish app → Confirm**. It must say **In production**.

Do not skip step 6. In "Testing", Google stops the access after 7 days. You do not need Google's verification, because only this one
account uses the app.

## 4. Create the client

1. **Google Auth Platform → Clients → Create client**.
2. Type: **Web application**. Name: `turaco-api-contacts`.
3. **Authorized redirect URIs → Add URI**:

   ```text
   https://developers.google.com/oauthplayground
   ```

4. Click **Create**, then copy the **Client ID** and **Client secret** now. Google shows the full secret only once.

## 5. Get the refresh token

1. Open <https://developers.google.com/oauthplayground> in a private window.
2. Click the gear icon → tick **Use your own OAuth credentials** → paste the Client ID and secret.
3. In **Input your own scopes**, paste this, then click **Authorize APIs**:

   ```text
   https://www.googleapis.com/auth/contacts
   ```

4. Sign in with the business account. At "Google hasn't verified this app", click **Advanced → Go to Turaco Ventures Contacts**.
   It is your own app, so this is safe. Then **Allow**.
5. Click **Exchange authorization code for tokens**.
6. Copy the **Refresh token** (starts with `1//`).

## 6. Save the values

1. Local: put the three values in the API's `.env`.
2. Live: Render → the API service → **Environment** → add the same three.

Never put them in git, documents or chat.

## If something goes wrong

| Problem                              | What to do                                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------------------------- |
| No refresh token was shown           | Remove the app at <https://myaccount.google.com/permissions>, then repeat section 5         |
| It worked, then stopped after 7 days | Section 3, step 6 was missed. Publish the app, then repeat section 5                        |
| `invalid_grant`                      | Access was removed or unused for 6 months. Repeat section 5                                 |
| `invalid_client`                     | Copy the Client ID and secret again. If the secret is lost, add a new one under **Clients** |
| A value was seen by someone else     | Remove the app at the link above, make a new secret, then repeat sections 5 and 6           |
