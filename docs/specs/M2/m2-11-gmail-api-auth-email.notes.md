# M2-11 notes: Gmail API auth email

Background and details for `M2-11-gmail-api-auth-email.spec.md`.

## Why (November 18th to 20th, 2026)

- Sign-ups on `https://turacoventures.vercel.app/register` got no email. Resend's test sender (no verified domain) only delivers to the Resend account owner; the owner confirmed this.
- The failure was silent: `resend` returns `{ data, error }` instead of throwing, and `auth-email.ts` only logs in a `catch`.
- Owner decision: no domain for now; replace Resend with the Gmail API.
- Gmail SMTP was dropped: it needs `nodemailer`, and Render's free plan blocks outgoing SMTP ports. The Gmail API uses HTTPS (port 443).

## How it works

- Token: `POST https://oauth2.googleapis.com/token` with `grant_type=refresh_token`, client id and secret. Returns an access token and `expires_in` (about 3600 seconds).
- Send: `POST https://gmail.googleapis.com/gmail/v1/users/me/messages/send`, body `{ "raw": "<base64url MIME message>" }`.
- MIME: `From`, `To`, `Subject`, `MIME-Version: 1.0`, `Content-Type: text/plain; charset=UTF-8`, `Content-Transfer-Encoding: base64`, CRLF line endings. A non-ASCII subject is `=?UTF-8?B?...?=`. base64url has no `+`, `/` or `=` padding.
- Better Auth 1.7.18 awaits the email hook before answering sign-up (`runInBackgroundOrAwait`, no background handler set), hence the 10-second timeout (`AbortSignal.timeout`).
- Scope: `https://www.googleapis.com/auth/gmail.send` only.

## Why a separate Google Cloud project

The consent screen and its scopes belong to the whole project. The sign-in project keeps only non-sensitive scopes, so Google never reviews it. Adding the sensitive `gmail.send` there could bring a review and the 100-user limit for unverified apps to customer Google sign-in.

## Docs to align (same pull request as the code)

| File                                         | Change                                                           |
| -------------------------------------------- | ---------------------------------------------------------------- |
| `docs/reference/gmail-api-email-setup.md`    | Status to ready                                                  |
| `docs/reference/auth-email-setup.md`         | Short pointer to the new guide                                   |
| `docs/reference/auth-endpoints.md` (line 26) | "Auth email uses Resend" → Gmail API, link the new guide         |
| `docs/reference/oauth-setup.md` (line 7)     | Link the new guide; email uses its own project                   |
| `docs/reference/tech-stack.md`, requirements | Email row → Gmail API until there is a domain                    |
| `docs/reference/open-items.md`, requirements | "Email provider" resolved by M2-11                               |
| `docs/reference/deployment-runbook.md`       | Add auth and email variables; fix `turaco-ventures` CORS example |
| `docs/PROGRESS.md`                           | Done entry and decision                                          |

Not changed: implemented specs and notes (M2-01, M2-03, M2-06). They record history.

`render.yaml`: declare `GMAIL_*` and `EMAIL_FROM` with `sync: false`. Render keeps dashboard values; this documents them and closes part of the open item "`render.yaml` listing the auth variables".

## Web follow-up (separate web spec)

1. `turaco-web/docs/reference/deployment.md` (lines 144–145) links `auth-email-setup.md`; point it at the new guide.
2. Privacy page, "Who sees your details": Gmail is named only "when you message or email us". Add "and when we send your account emails". The page never named Resend either, so this also fixes an old gap.
