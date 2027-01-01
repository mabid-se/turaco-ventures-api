# M2-11 Auth emails through the Gmail API

Status: implemented
Repo: api
Related spec: API `M2-01-better-auth-setup`, API `M2-03-staff-invites-and-deactivation`
Drafted: November 19th, 2026
Approved: November 20th, 2026 (owner, in chat: "approve spec m2-11 and run prompt b")
Implemented: November 20th, 2026 (PR #39)
Notes: `docs/specs/M2/m2-11-gmail-api-auth-email.notes.md`. Setup guide: `docs/reference/gmail-api-email-setup.md`

## Goal

Verification, password-reset and staff-invite emails reach any address without buying a domain. They are sent from one Gmail account through the Gmail API, replacing Resend.

## Non-goals

- No change to the email wording, subjects or when emails are sent.
- No new package. `resend` is removed. No Google client library, no `nodemailer`.
- No change to Google sign-in, endpoints, the database or the web app.
- No retry queue: the user can ask for the email again.

## Acceptance criteria

AC-1 Sent through Gmail
Given the Gmail settings are present (development or production)
When a verification, reset or invite email is sent
Then the API swaps the refresh token for an access token at Google and sends the email with the Gmail API.

AC-2 A valid plain-text email
Given any message
When it is built
Then it is plain UTF-8 text with From, To and Subject, and a non-English subject still shows correctly.

AC-3 No header injection
Given a To, From or Subject that contains a line break
When the email is built
Then nothing is sent and the failure is logged as `invalid message`.

AC-4 One access token is reused
Given an access token (it lasts about one hour)
When more emails are sent
Then it is reused until 1 minute before it expires; a `401` from Gmail gets a new one and retries once.

AC-5 Sign-up never hangs
Given Google does not answer
When an email is sent
Then each call to Google gives up after 10 seconds and the failure is logged as `timeout`.

AC-6 Failures are logged, sign-up still works
Given any call to Google fails
When an email is sent
Then one error line is logged (see Observability behavior) and the request answers exactly as today.

AC-7 Missing settings
Given a `GMAIL_*` setting or `EMAIL_FROM` is missing
When the app starts
Then production refuses to start (`- <NAME>: required`); development starts and skips emails with a warning.

AC-8 Test mode unchanged
Given `NODE_ENV=test`
When any auth email is sent
Then it goes to the in-memory outbox as today and Google is never called.

## Affected modules

- `src/auth/`: `auth-email.ts` (the sender), new `gmail-message.logic.ts` (builds the email, pure) and `gmail-client.ts` (the two Google calls).
- `src/config/`: `RESEND_API_KEY` replaced by `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`.
- `.env.example`, `render.yaml`, `package.json` (remove `resend`).
- Docs that mention Resend: listed in the notes file, updated in the same pull request.

## API contract

Not applicable: no endpoint changes; `openapi.json` is unchanged.

## Data and transaction behavior

Not applicable: no database change. The access token lives only in memory.

## Authorization behavior

Not applicable: no route changes. The Gmail permission is "send email" only; it cannot read the inbox.

## Error behavior

Errors are never shown to the user, so sign-up cannot reveal whether an address exists. Logged reasons:

| Reason                                     | Meaning                                     |
| ------------------------------------------ | ------------------------------------------- |
| `token refresh failed (400 invalid_grant)` | Refresh token is dead; make a new one       |
| `gmail send failed (403 ...)`              | Gmail API is off or the permission is wrong |
| `gmail send failed (429 ...)`              | Daily limit (about 500) reached             |
| `timeout` / `network error`                | Google did not answer                       |
| `invalid message`                          | As AC-3                                     |

## Observability behavior

- Failure: one error line `Auth email failed to send (<kind>): <reason>`.
- Success: one debug line `Auth email sent (<kind>)`.
- Never logged: tokens, the client secret, links or the recipient's address.

## Assumptions

- `EMAIL_FROM` uses the sending Gmail address; Gmail replaces any other address.
- Email uses its own Google Cloud project, not the sign-in one (reason in the notes file).
- The Google app is "In production" and unverified; only the owner ever approves it.
- About 500 emails a day is enough until the business has a domain.

## Decisions

- Q1: the sending account is chosen at setup; the code reads it only from `EMAIL_FROM` (recommended: `turacoventures@gmail.com`).

## Rollout

1. Before merging, the owner follows the setup guide and adds the three `GMAIL_*` values and the new `EMAIL_FROM` in Render. Without them the new version will not start, and Render keeps the old one.
2. After the deploy: delete `RESEND_API_KEY` in Render and the API key in Resend.

## Test evidence

| AC   | Level | File                                            | Test                                        |
| ---- | ----- | ----------------------------------------------- | ------------------------------------------- |
| AC-1 | unit  | `auth-email.spec.ts`                            | sends through the token call, then Gmail    |
| AC-2 | unit  | `gmail-message.logic.spec.ts`                   | builds a UTF-8 plain-text email             |
| AC-3 | unit  | `gmail-message.logic.spec.ts`                   | refuses line breaks in headers              |
| AC-4 | unit  | `auth-email.spec.ts`                            | reuses the token; refreshes on 401          |
| AC-5 | unit  | `auth-email.spec.ts`                            | gives up after 10 seconds                   |
| AC-6 | unit  | `auth-email.spec.ts`                            | logs each failure, never throws, no secrets |
| AC-7 | unit  | `config.logic.spec.ts`, `auth-email.spec.ts`    | production requires; development skips      |
| AC-8 | e2e   | `auth.e2e-spec.ts`, `staff-invites.e2e-spec.ts` | stay green unchanged                        |

Manual: sign up on the live site with an address other than the sender; the email arrives.

Results (November 20th, 2026):

- Red: `gmail-message.logic.spec.ts` 14 of 15 failed against an empty stub; config tests 3 failed (Gmail settings not read, Resend still required); `auth-email.spec.ts` 18 of 19 failed (no call to Google). The one passing sender test is AC-8 (unchanged behavior).
- Green: 15 logic, 19 sender and 2 new config tests pass (65 in the three files). `npm run test:unit` 691 passed.
- Lint, format check and typecheck clean; `openapi:check` clean (`openapi.json` unchanged); `resend` removed from `package.json`.
- HTTP tests: full run 291 of 299; the 8 failures are `500`s in `leads-admin`, `leads-assignee`, `public-hotel-by-destination` and `public-lead-capture` (untouched files). `auth` and `staff-invites` (AC-8) passed. Rerun of the four files alone: the lead files pass; 3 destination-text tests still answer `500` with Prisma's "Unable to start a transaction in the given time" (2-second wait for a connection to the remote test database). Not caused by M2-11 (no database code changed); the GitHub CI run decides.
- CI (PR #39, local Postgres): both checks passed; merged into `main` on November 20th, 2026. A later local run against the remote test database: 296 of 299 (3 failures, same slow-database cause).
- Manual (November 21st, 2026, owner): the Gmail values are in Render, the deploy runs and live sign-up emails arrive. Still to do: remove `RESEND_API_KEY` (Rollout step 2).
