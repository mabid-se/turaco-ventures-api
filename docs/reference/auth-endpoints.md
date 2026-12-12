# Auth API endpoints (Better Auth)

Status: current for M2-01, November 9th, 2026
Applies to: `turaco-api`
Base URL: `/api/auth` (outside `/api/v1`)
Source: Better Auth 1.7.18 generated schema (`GET /api/auth/open-api/generate-schema`)

Browse the live schemas at `/api/docs` → **Auth** source. This file is the
readable companion to that schema.

---

## Conventions

- All request and response bodies are JSON.
- Responses are **native Better Auth** responses, not the project envelope.
- Errors look like `{ "message": "..." }`. Common statuses: `400`, `401`, `403`,
  `404`, `422` (duplicate sign-up), `429` (rate limit), `500`.
- The browser authenticates with the **HttpOnly session cookie**
  (`better-auth.session_token`; `__Secure-` prefix in production).
- The bearer plugin is **not enabled**, so `Authorization: Bearer ...` is not
  supported even though the generated schema lists `bearerAuth`.
- Sign-up and update-user cannot set `role` or `isActive`; those are app-owned.
- Better Auth's own rate limiter is enabled outside tests. The global Nest
  throttler does not see these routes.
- Auth email is sent through the Gmail API from one Gmail account (M2-11), by
  the notifications module (`src/notifications/`, M7-06). A failed send is
  logged as a warning, `Notification failed (email, auth.<kind>): <reason>`;
  setup and troubleshooting in `docs/reference/gmail-api-email-setup.md`.

---

## 1. Email/password: sign-up to sign-in

### 1.1 Create the account

`POST /api/auth/sign-up/email` — public

```json
{
  "name": "Test User",
  "email": "user@example.com",
  "password": "Password123!",
  "phone": "+923001234567"
}
```

Required: `name`, `email`, `password`.

Optional: `image`, `phone`, `callbackURL`, `rememberMe`.

Response `200`:

```json
{
  "token": null,
  "user": {
    "id": "uuid",
    "name": "Test User",
    "email": "user@example.com",
    "emailVerified": false,
    "role": "customer",
    "isActive": true,
    "phone": "+923001234567"
  }
}
```

`token` is `null` while email verification is required. A duplicate email
returns `422`.

### 1.2 Verify the email

The verification email contains:

```text
GET /api/auth/verify-email?token=<token>&callbackURL=<optional>
```

`GET /api/auth/verify-email` — public, token in query

Query: `token` (required), `callbackURL` (optional).

Response `200`:

```json
{
  "status": true,
  "user": { "id": "uuid", "email": "user@example.com", "emailVerified": true }
}
```

### 1.3 Resend the verification email

`POST /api/auth/send-verification-email` — public

```json
{
  "email": "user@example.com",
  "callbackURL": "http://localhost:3000/login"
}
```

Required: `email`. Optional: `callbackURL`.

Response `200`: `{ "status": true }`

### 1.4 Sign in

`POST /api/auth/sign-in/email` — public

```json
{
  "email": "user@example.com",
  "password": "Password123!",
  "rememberMe": true
}
```

Required: `email`, `password`. Optional: `callbackURL`, `rememberMe`.

Response `200`:

```json
{
  "redirect": false,
  "token": "session-token",
  "user": { "id": "uuid", "email": "user@example.com", "emailVerified": true }
}
```

The response also sets the session cookie.

- Unverified email: `403` with a message containing `verif`.
- Deactivated user: `403` (`Account is deactivated`).

### 1.5 Read the current session

`GET /api/auth/get-session` — cookie (returns `null` when signed out)

`POST /api/auth/get-session` — same, with body `{}`.

Response `200`:

```json
{
  "session": {
    "id": "uuid",
    "token": "session-token",
    "userId": "uuid",
    "expiresAt": "2026-12-09T00:00:00.000Z"
  },
  "user": {
    "id": "uuid",
    "name": "Test User",
    "email": "user@example.com",
    "emailVerified": true,
    "role": "customer",
    "isActive": true
  }
}
```

### 1.6 Sign out

`POST /api/auth/sign-out` — cookie

```json
{}
```

Optional: `callbackURL`, `disableRedirect`, `state`.

Response `200`: `{ "success": true }`. The session cookie is cleared.

---

## 2. Password reset

### 2.1 Request the email

`POST /api/auth/request-password-reset` — public

```json
{
  "email": "user@example.com",
  "redirectTo": "http://localhost:3000/reset-password"
}
```

Required: `email`. Optional: `redirectTo` (the frontend page that receives the
token).

Response `200`:

```json
{ "status": true, "message": "Password reset email sent" }
```

### 2.2 Email link handler

The email contains:

```text
GET /api/auth/reset-password/<token>?callbackURL=http://localhost:3000/reset-password
```

`GET /api/auth/reset-password/{token}` — public

Path: `token`. Query: `callbackURL` (required by Better Auth's link flow).

It validates the token and redirects to `callbackURL?token=<token>`. The
frontend reads `token` from its own URL.

### 2.3 Set the new password

`POST /api/auth/reset-password` — public with token, or an authenticated session

```json
{
  "newPassword": "NewPassword123!",
  "token": "token-from-the-reset-link"
}
```

Required: `newPassword`. `token` is required when there is no session.

Response `200`: `{ "status": true }`

`revokeSessionsOnPasswordReset` is enabled, so old sessions stop working.

---

## 3. Social sign-in: Google and Facebook

### 3.1 Start the flow

`POST /api/auth/sign-in/social` — public

```json
{
  "provider": "google",
  "callbackURL": "http://localhost:3000/account",
  "errorCallbackURL": "http://localhost:3000/login?error=social"
}
```

Required: `provider` (`google` or `facebook`). Optional: `callbackURL`,
`errorCallbackURL`, `newUserCallbackURL`, `disableRedirect`.

Response `200`:

```json
{
  "url": "https://accounts.google.com/o/oauth2/v2/auth?...",
  "redirect": true
}
```

Send the browser to `url`. With `disableRedirect: true`, handle the redirect
yourself.

### 3.2 Provider callback

`GET /api/auth/callback/google` and `GET /api/auth/callback/facebook` —
provider redirect target, not called by the frontend.

Query: `code`, `state`, and provider error fields.

The callback creates or finds the user, sets the session cookie, then redirects
to `callbackURL`. New social users get `role = customer` and `isActive = true`.

`POST /api/auth/callback/{id}` exists for providers that post the callback
(Google/Facebook use GET).

### 3.3 Link a provider to an existing account

`POST /api/auth/link-social` — session

```json
{
  "provider": "google",
  "callbackURL": "http://localhost:3000/account"
}
```

Required: `provider`. Optional: `callbackURL`, `errorCallbackURL`,
`disableRedirect`.

Response `200`:

```json
{
  "url": "https://accounts.google.com/o/oauth2/v2/auth?...",
  "redirect": true
}
```

### 3.4 List and unlink accounts

`GET /api/auth/list-accounts` — session

Response `200`: array of accounts, each with `id`, `providerId`, `accountId`,
`userId`, timestamps and provider scopes.

`POST /api/auth/unlink-account` — session

```json
{ "accountId": "account-row-id" }
```

Required: `accountId` (the Better Auth account row id, not the provider id).

Response `200`: `{ "status": true }`

Better Auth refuses to remove the last usable sign-in method.

### 3.5 Provider tokens (server-side only)

`POST /api/auth/refresh-token` — session

```json
{ "accountId": "account-row-id", "userId": "user-uuid" }
```

or:

```json
{ "useAccountCookie": true, "userId": "user-uuid" }
```

Response `200`:

```json
{
  "tokenType": "Bearer",
  "accessToken": "...",
  "refreshToken": "...",
  "accessTokenExpiresAt": "2026-11-09T10:00:00.000Z"
}
```

`POST /api/auth/get-access-token` — session

Same body shapes.

Response `200`:

```json
{
  "tokenType": "Bearer",
  "accessToken": "...",
  "accessTokenExpiresAt": "2026-11-09T10:00:00.000Z"
}
```

Keep these on the server. Do not return provider tokens to the browser.

---

## 4. Session management

All routes in this section require the session cookie.

### 4.1 List sessions

`GET /api/auth/list-sessions`

Response `200`: array of session objects (`id`, `token`, `userId`,
`expiresAt`, `ipAddress`, `userAgent`, timestamps).

### 4.2 Revoke one session

`POST /api/auth/revoke-session`

```json
{ "token": "session-token-to-revoke" }
```

Required: `token`.

Response `200`: `{ "status": true }`

### 4.3 Revoke all sessions

`POST /api/auth/revoke-sessions`

```json
{}
```

Response `200`: `{ "status": true }`. This includes the current session.

### 4.4 Revoke other sessions

`POST /api/auth/revoke-other-sessions`

```json
{}
```

Response `200`: `{ "status": true }`. The current session stays valid.

### 4.5 Update session data

`POST /api/auth/update-session` — advanced, normally unused

```json
{}
```

Body is a free-form object of session fields. Response `200`:
`{ "session": { ... } }`.

---

## 5. Profile and account security

All routes in this section require the session cookie.

### 5.1 Update profile

`POST /api/auth/update-user`

```json
{
  "name": "New Name",
  "phone": "+923001234567",
  "image": "https://example.com/avatar.jpg"
}
```

All fields optional. `role` and `isActive` are read-only and cannot be changed
here.

Response `200`: `{ "user": { ... } }`

### 5.2 Re-check the password

`POST /api/auth/verify-password`

```json
{ "password": "Password123!" }
```

Required: `password`.

Response `200`: `{ "status": true }`

Use before sensitive changes when the frontend needs a fresh confirmation.

### 5.3 Change password

`POST /api/auth/change-password`

```json
{
  "currentPassword": "Password123!",
  "newPassword": "NewPassword123!",
  "revokeOtherSessions": true
}
```

Required: `currentPassword`, `newPassword`. Optional: `revokeOtherSessions`.

Response `200`:

```json
{
  "token": "new-session-token",
  "user": { "id": "uuid", "email": "user@example.com" }
}
```

`token` is returned when other sessions were revoked.

### 5.4 Change email

`POST /api/auth/change-email`

```json
{
  "newEmail": "new@example.com",
  "callbackURL": "http://localhost:3000/account"
}
```

Required: `newEmail`. Optional: `callbackURL`.

Response `200`:

```json
{
  "user": { "id": "uuid", "email": "new@example.com" },
  "status": true,
  "message": "Verification email sent"
}
```

With email verification enabled, the new address must be verified before the
change is final.

### 5.5 Delete the account

`POST /api/auth/delete-user`

```json
{
  "password": "Password123!",
  "callbackURL": "http://localhost:3000"
}
```

Optional: `password`, `token`, `callbackURL`. A fresh session may require the
current password; otherwise a deletion token is emailed.

Response `200`:

```json
{ "success": true, "message": "User deleted" }
```

This deletes the auth user. Sessions and accounts cascade; nullable lead
references (`lead.user_id`, `lead.assigned_to_id`, `lead_note.author_id`) become
`NULL`.

Deletion email link:

```text
GET /api/auth/delete-user/callback?token=<token>&callbackURL=<optional>
```

`GET /api/auth/delete-user/callback` — public with token

Returns success JSON, or redirects to `callbackURL` when provided:

```json
{ "success": true, "message": "User deleted" }
```

---

## 6. Utility and debug endpoints

### 6.1 Health check

`GET /api/auth/ok` — public

Response `200`: `{ "ok": true }`

### 6.2 Error page

`GET /api/auth/error` — public

Used by Better Auth's error redirects. Not called directly by the frontend.

### 6.3 Account details

`GET /api/auth/account-info` — session

Response `200`:

```json
{
  "user": {
    "name": "Test User",
    "email": "user@example.com",
    "emailVerified": true
  },
  "account": {
    "id": "uuid",
    "providerId": "credential",
    "accountId": "user@example.com"
  }
}
```

### 6.4 Generated OpenAPI schema

`GET /api/auth/open-api/generate-schema` — development/test only

Returns the OpenAPI 3.1.1 document for all auth routes. Production does not
expose this endpoint. The business `openapi.json` does not include it.

---

## 7. Complete endpoint index

Prefix every path with `/api/auth`.

| Method | Path                        | Auth                 | Purpose                       |
| ------ | --------------------------- | -------------------- | ----------------------------- |
| POST   | `/sign-up/email`            | Public               | Create email/password account |
| GET    | `/verify-email`             | Public token         | Verify email                  |
| POST   | `/send-verification-email`  | Public               | Resend verification email     |
| POST   | `/sign-in/email`            | Public               | Email/password sign-in        |
| POST   | `/sign-in/social`           | Public               | Start Google/Facebook sign-in |
| GET    | `/callback/{id}`            | Provider callback    | Finish social sign-in         |
| POST   | `/callback/{id}`            | Provider callback    | POST-based provider callback  |
| GET    | `/get-session`              | Cookie (optional)    | Current session or `null`     |
| POST   | `/get-session`              | Cookie (optional)    | Same as GET                   |
| POST   | `/sign-out`                 | Cookie               | Clear session                 |
| POST   | `/request-password-reset`   | Public               | Send reset email              |
| GET    | `/reset-password/{token}`   | Public token         | Reset-link handler            |
| POST   | `/reset-password`           | Public token/session | Set new password              |
| GET    | `/list-sessions`            | Cookie               | List active sessions          |
| POST   | `/revoke-session`           | Cookie               | Revoke one session            |
| POST   | `/revoke-sessions`          | Cookie               | Revoke all sessions           |
| POST   | `/revoke-other-sessions`    | Cookie               | Revoke other sessions         |
| POST   | `/update-session`           | Cookie               | Advanced session update       |
| POST   | `/update-user`              | Cookie               | Update name/phone/image       |
| POST   | `/verify-password`          | Cookie               | Re-check current password     |
| POST   | `/change-password`          | Cookie               | Change password               |
| POST   | `/change-email`             | Cookie               | Change email                  |
| POST   | `/delete-user`              | Cookie               | Delete account                |
| GET    | `/delete-user/callback`     | Public token         | Delete-confirmation link      |
| POST   | `/link-social`              | Cookie               | Link Google/Facebook          |
| GET    | `/list-accounts`            | Cookie               | List linked accounts          |
| POST   | `/unlink-account`           | Cookie               | Unlink an account             |
| POST   | `/refresh-token`            | Cookie               | Refresh provider token        |
| POST   | `/get-access-token`         | Cookie               | Read provider access token    |
| GET    | `/account-info`             | Cookie               | Current user/account summary  |
| GET    | `/ok`                       | Public               | Health check                  |
| GET    | `/error`                    | Public               | Better Auth error page        |
| GET    | `/open-api/generate-schema` | Dev/test only        | Auth OpenAPI schema           |

---

## 8. Frontend reminders

- Use the Better Auth client instead of hand-written `fetch` calls where
  possible; it handles cookies and redirects.
- Call the auth routes through the website's own domain: Next.js rewrites
  `/api/auth/*` and logged-in `/api/v1/*` to the API (decision 26). A direct
  call from `vercel.app` to `onrender.com` is cross-site, and the `SameSite=Lax`
  session cookie is not sent on it. The API's `trustedOrigins` comes from
  `CORS_ORIGINS`, which lists the web origins.
- Treat `/api/docs` as documentation only. The real endpoints are under
  `/api/auth`.
- Do not store or log verification, reset or session tokens.
