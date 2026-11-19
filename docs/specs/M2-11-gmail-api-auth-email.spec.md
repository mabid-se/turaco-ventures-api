# M2-11 Send auth emails through the Gmail API instead of Resend

Status: draft
Repo: api
Related spec: API `M2-01-better-auth-setup` (the email sender and config rules this slice changes), API `M2-03-staff-invites-and-deactivation` (the staff invite email uses the same sender)
Drafted: November 19th, 2026
Setup guide: `docs/reference/gmail-api-email-setup.md`

## Goal

Make verification, password-reset and staff-invite emails reach **any** address in production without buying a domain.

Today the API sends through Resend. Without a verified domain, Resend's test sender only delivers to the email address that owns the Resend account, so every other person who signs up on `https://turacoventures.vercel.app/register` gets no email. The API does not notice: the `resend` library returns `{ data, error }` instead of throwing, and `src/auth/auth-email.ts` only logs inside a `catch`, so the rejection is silent and sign-up still answers `200`.

After this slice the API sends each auth email from one Gmail account the owner controls, through the Gmail API over HTTPS (port 443, which Render's free plan allows; the SMTP ports are blocked there). A failed send is always logged with a reason.

In plain words: the API logs in to Gmail with a long-lived "refresh token" the owner creates once, swaps it for a short-lived access token, and asks Gmail to send the message. No new package is needed; Node's built-in `fetch` makes both calls.

## Non-goals

- No change to the email wording, subjects or which events send an email.
- No HTML emails, attachments or templates (plain text, as today).
- No new dependency. The `resend` dependency is **removed** (`npm uninstall resend`), so `package.json` and `package-lock.json` change.
- No Google client library (`googleapis`, `google-auth-library`) and no `nodemailer`.
- No change to Google sign-in. Its `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` stay as they are and are not reused for email (see Assumptions).
- No retry queue. A failed email is logged; the user can press "Resend verification email" or "Forgot password" again.
- No web (`turaco-web`) change. The "check your email" screen stays as it is.
- No endpoint, schema or migration change.

## Acceptance criteria

AC-1 Emails go through the Gmail API
Given `NODE_ENV` is `development` or `production` and `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` and `EMAIL_FROM` are set
When Better Auth asks for a verification or reset email, or a staff invite is created
Then the API gets an access token from `POST https://oauth2.googleapis.com/token` (`grant_type=refresh_token`) and sends the message with `POST https://gmail.googleapis.com/gmail/v1/users/me/messages/send`, body `{ "raw": "<base64url MIME message>" }`. `resend` is no longer imported anywhere.

AC-2 The message is a valid plain-text email
Given a message with `from`, `to`, `subject` and `text`
When the API builds the MIME message (pure function in `src/auth/gmail-message.logic.ts`)
Then it has `From`, `To`, `Subject`, `MIME-Version: 1.0`, `Content-Type: text/plain; charset=UTF-8` and `Content-Transfer-Encoding: base64` headers, CRLF line endings and the body base64-encoded. A subject with non-ASCII characters is encoded as `=?UTF-8?B?...?=`. The whole message is base64url-encoded (no `+`, `/` or `=` padding).

AC-3 No header injection
Given a `to`, `from` or `subject` value that contains a carriage return or line feed
When the MIME message is built
Then the function throws before anything is sent, and the sender logs a failure (AC-6). Text in the body is never treated as a header.

AC-4 The access token is reused until it nearly expires
Given a successful token response with `expires_in` (seconds)
When more emails are sent
Then the same access token is reused until 60 seconds before it expires, and a new one is fetched after that. A `401` from the send call clears the cached token and retries the send once with a fresh token.

AC-5 Sending never hangs sign-up
Given Google does not answer
When an email is sent
Then each of the two requests is aborted after 10 seconds (`AbortSignal.timeout`). Better Auth waits for the email hook before it answers sign-up, so this caps the delay.

AC-6 Every failed send is logged with a reason, and sign-up still succeeds
Given the token call or the send call fails (non-2xx status, network error, timeout or AC-3)
When the API tries to send
Then it logs exactly one error line `Auth email failed to send (<kind>): <reason>`, where `<reason>` is one of: `token refresh failed (<status> <error>)` (for example `token refresh failed (400 invalid_grant)`), `gmail send failed (<status> <reason>)` (for example `gmail send failed (403 insufficientPermissions)`), `timeout`, `network error` or `invalid message`. The promise resolves (no throw), so sign-up, resend-verification, forgot-password and invite requests answer exactly as they do today.

AC-7 Nothing secret is logged
Given any send, success or failure
Then no log line contains the access token, refresh token, client secret, verification or reset URL, token or the recipient's email address.

AC-8 Development without Gmail settings
Given `NODE_ENV=development` and any of `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` or `EMAIL_FROM` is missing
When an email would be sent
Then it is skipped with the warning `Auth email skipped: GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN or EMAIL_FROM is not configured`, as today.

AC-9 Production refuses to start without Gmail settings
Given `NODE_ENV=production`
When `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` or `EMAIL_FROM` is missing or empty
Then startup fails with `- <NAME>: required` for each missing one (the value is never printed). `RESEND_API_KEY` is no longer read or required anywhere.

AC-10 Test mode is unchanged
Given `NODE_ENV=test`
When any auth email is sent
Then it goes to the in-memory outbox (`getAuthEmails`) as today, `fetch` is never called, and the Gmail settings are not needed.

## Affected modules

- `src/auth/auth-email.ts`: replace the Resend call with the Gmail sender; log every failure with a reason.
- `src/auth/gmail-message.logic.ts` (new, pure): build the MIME message, base64url encoding, header checks; parse a Google error body into a short reason.
- `src/auth/gmail-message.logic.spec.ts` (new): unit tests for the pure file.
- `src/auth/gmail-client.ts` (new): the two `fetch` calls, the access-token cache and the timeout. Kept out of `auth-email.ts` to stay under the size limits.
- `src/auth/auth-email.spec.ts` (new): sender tests with `fetch` and time mocked.
- `src/config/config.types.ts`, `src/config/config.readers.ts`, `src/config/app-config.service.ts`, `src/config/config.logic.spec.ts`: swap `RESEND_API_KEY` for the three `GMAIL_*` variables.
- `.env.example`: swap the Resend block for the Gmail block.
- `package.json`, `package-lock.json`: remove `resend`.
- Docs: `docs/reference/gmail-api-email-setup.md` (new setup guide, drafted with this spec); `docs/reference/auth-email-setup.md` replaced by a short pointer to the new guide; Resend mentions in `docs/reference/auth-endpoints.md`, `docs/reference/tech-stack.md` and `docs/reference/deployment-runbook.md` (the Render variable table) updated; `docs/PROGRESS.md`.

The config files sit outside `src/auth/`; they are included because the variables are validated there and nowhere else.

## API contract

Not applicable: no endpoint, request or response changes; `openapi.json` is unchanged. Sign-up, `send-verification-email`, `request-password-reset` and `POST /admin/staff/invites` answer exactly as today, whether the email is sent or not.

## Data and transaction behavior

Not applicable: no schema change and no database writes. The access token lives only in memory in the running process (lost on restart, then fetched again).

## Authorization behavior

Not applicable: no route or permission changes. The Gmail OAuth client asks only for the `https://www.googleapis.com/auth/gmail.send` scope, which can send mail but cannot read, list or delete any email.

## Error behavior

- Every failure mode is listed in AC-6. None of them is shown to the user or changes a response status, so a stranger cannot learn from sign-up or "Forgot password" whether an address exists.
- `invalid_grant` from the token call means the refresh token is dead (revoked, the Google account password changed, unused for 6 months, or the OAuth app was left in "Testing" for 7 days). The fix is in the setup guide (create a new refresh token, update Render).
- `429` / `rateLimitExceeded` or `dailyLimitExceeded` means Gmail's daily sending limit (about 500 recipients a day for a free account) was reached. Emails work again the next day.

## Observability behavior

- One error line per failed email: `Auth email failed to send (<kind>): <reason>` (AC-6), logger context `AuthEmail`.
- One debug line per successful send: `Auth email sent (<kind>)`. No id, recipient or URL.
- The skip warning in development stays (AC-8).
- Nothing in AC-7 is ever logged.

## Assumptions

- The sender is one Gmail account the owner controls, ideally a dedicated one (for example `turacoventures.mail@gmail.com`). `EMAIL_FROM` must use that same address, for example `Turaco Ventures <turacoventures.mail@gmail.com>`; Gmail replaces any other address with the signed-in account's.
- A separate OAuth client in the same Google Cloud project is used for email (`GMAIL_*`), not the Google sign-in client. The two then never break each other, and the sign-in client keeps only the redirect URIs it needs.
- The OAuth app is set to **In production** and stays unverified. Only the owner ever approves it, so Google's "unverified app" screen is acceptable, and refresh tokens do not expire after 7 days.
- About 500 emails a day is enough until the business has its own domain. Moving back to a domain-based provider later is a separate task.
- `fetch` and `AbortSignal.timeout` are available (Node 24 on Render, `NODE_VERSION` in `render.yaml`).

## Rollout

1. Owner completes `docs/reference/gmail-api-email-setup.md` sections 2 to 6 and has the three values ready.
2. Before merging: add `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` in Render and change `EMAIL_FROM` to the Gmail address. Otherwise the new version refuses to start (AC-9) and Render keeps the old one running.
3. Merge. After the deploy, delete `RESEND_API_KEY` from Render and the API key in the Resend dashboard.

## Test evidence

Strict TDD; each AC gets a failing test first.

| AC    | Test                                                                                                                                                                                                 |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-1  | `auth-email.spec.ts`: with `fetch` mocked, one email makes one token call then one send call to the two URLs, with the right method, headers and body; grep shows no `resend` import                 |
| AC-2  | `gmail-message.logic.spec.ts`: decoded message has the six headers and CRLF; body decodes to the original text; a subject with `ā` or an emoji is `=?UTF-8?B?…?=`; output has no `+`, `/` or `=`     |
| AC-3  | `gmail-message.logic.spec.ts`: `\r` or `\n` in `to`, `from` or `subject` throws; `auth-email.spec.ts`: such a message logs `invalid message` and `fetch` is not called                               |
| AC-4  | `auth-email.spec.ts` with mocked time: two sends inside the lifetime make one token call; a send 59 seconds before expiry makes a new one; a `401` send clears the token, refreshes and retries once |
| AC-5  | `auth-email.spec.ts`: a `fetch` that never resolves is aborted by the 10-second signal (fake timers) and logs `timeout`                                                                              |
| AC-6  | `auth-email.spec.ts`: token `400 invalid_grant`, send `403 insufficientPermissions`, send `429`, network error: each logs the exact line and the promise resolves                                    |
| AC-7  | `auth-email.spec.ts`: across every case above, no logged text contains the refresh token, access token, client secret, URL, token or recipient                                                       |
| AC-8  | `auth-email.spec.ts`: development config without one of the four values logs the skip warning and `fetch` is not called                                                                              |
| AC-9  | `config.logic.spec.ts`: production without each `GMAIL_*` / `EMAIL_FROM` reports `required`; `RESEND_API_KEY` no longer appears in the parsed config                                                 |
| AC-10 | Existing `test/auth.e2e-spec.ts` and `test/staff-invites.e2e-spec.ts` stay green unchanged (outbox flow)                                                                                             |

Manual check after deploy: sign up on `https://turacoventures.vercel.app/register` with an address that is not the sending Gmail account; the "Verify your email address" email arrives; Render's log shows no `Auth email failed` line.

Then `npm run ci:local` (lint, format check, typecheck, all tests, OpenAPI drift check) must pass.
