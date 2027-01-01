# M7-06 Notification module scaffold

Status: implemented
Approved: December 12th, 2026 (owner, in chat: "approved, mark all four specs approved").
Repo: api
Related spec: none (no web change); decision 31 (in-app customer notifications wait until after launch)
Drafted: December 12th, 2026. Owner's answers the same day: Q1 B ("keep the suggestions"). Notes: `m7-06-notification-module-scaffold.notes.md`.
Implemented: December 13th, 2026 (branch `M7-06-NotificationModule`).

## Goal

One `notifications` module becomes the only place the API sends a message from, with email working today and a
WhatsApp channel ready to fill in later, so later features add a message without touching auth or Gmail code.

## Non-goals

- New messages: no lead, booking or payment alerts yet (decision 31); later slices add them.
- WhatsApp sending: needs Meta business verification and a number (open items); this slice only reserves the channel.
- In-app notifications, a notifications table or any endpoint.
- Changing the Gmail account, the email texts or how verification, reset and invite links work.

## Acceptance criteria

- AC-1 Given an email notification (to, subject, text), when the module sends it with Gmail configured, then one
  message goes out through the existing Gmail API sender with the same from address as today.
- AC-2 Given a send fails (Gmail down or refuses), then the error is logged with the channel and the reason and is
  never thrown, so the caller's request still succeeds (today's auth email rule).
- AC-3 Given the test environment (tests, CI), then nothing leaves the machine and the message is kept in the
  in-memory outbox the HTTP tests already read. Given Gmail is not configured elsewhere (local), nothing is sent and
  one warning names the missing settings (today's rule).
- AC-4 Given a WhatsApp notification, then nothing is sent, one warning says "WhatsApp notifications are not set up
  yet", and the caller is not affected.
- AC-5 Given sign-up, password reset and a staff invite (Q1 B), when each runs, then its email has the same subject
  and text as before and goes through the module; the existing auth email tests pass unchanged.
- AC-6 Given the logs of AC-1 to AC-4, then they hold the channel, the message kind and the outcome, never the
  recipient's address, the text or a link.

## Affected modules

- New `src/notifications/`: module, service, channel rules in a pure `notifications.logic.ts`.
- `src/auth/`: the three auth emails call the module instead of their own sender (Q1 B); Gmail client moves with it.
- No migration, no new dependency, no new environment variable.

## API contract

Not applicable: no endpoint is added or changed; `openapi.json` stays the same.

## Data and transaction behavior

- Nothing is stored. A send never runs inside a database transaction, so a slow Gmail never holds a database lock.
- Channels: `email` (live) and `whatsapp` (reserved, AC-4). A message kind names each message (for example
  `auth.verification`), so later slices can add kinds without new channels.

## Authorization behavior

Not applicable: no route; only server code calls the module. Roles and permissions are unchanged.

## Error behavior

- No HTTP error comes from the module (AC-2, AC-4). Callers keep their own error rules.

## Observability behavior

- One log line per send: channel, kind, `sent`, `kept in outbox`, `skipped` or `failed` with a short reason (AC-6).
- A failed send is a warning, not an error report to Sentry (the user still gets the "resend" button).
- No audit entry: sending a message is not a staff change.

## Decisions (owner, December 12th, 2026)

- Q1 B: the module, and the verification, reset and invite emails move into it with the same texts; no new message.

## Assumptions

- The Gmail API sender of M2-11 stays the only email provider until the business has a domain (open items).
- The HTTP tests' email outbox keeps its shape, so the existing auth tests read it unchanged (AC-5).
- Release needs no owner step: the Gmail variables on Render stay as they are.

## Test evidence

Plan:

| AC   | Level | File                                              | Test                                       |
| ---- | ----- | ------------------------------------------------- | ------------------------------------------ |
| AC-1 | Unit  | `src/notifications/notifications.service.spec.ts` | email goes through the Gmail sender        |
| AC-2 | Unit  | `src/notifications/notifications.service.spec.ts` | a failed send is logged, not thrown        |
| AC-3 | Unit  | `src/notifications/notifications.logic.spec.ts`   | test env uses the outbox; no Gmail skips   |
| AC-4 | Unit  | `src/notifications/notifications.logic.spec.ts`   | WhatsApp warns and sends nothing           |
| AC-5 | HTTP  | existing `test/auth-*.e2e-spec.ts`                | sign-up, reset and invite emails unchanged |
| AC-6 | Unit  | `src/notifications/notifications.service.spec.ts` | log line has no address, text or link      |

Red (December 13th, 2026):

- `src/notifications/notifications.logic.spec.ts`, `notifications.service.spec.ts` and the rewritten
  `src/auth/auth-email.spec.ts` failed to load: the notifications module did not exist yet.

Green (December 13th, 2026, `npm run test:coverage`, local test database):

- New: `notifications.logic.spec.ts` 9, `notifications.service.spec.ts` 20 (the Gmail tests moved from auth), `auth-email.spec.ts` 5; `gmail-message.logic.spec.ts` 15 moved unchanged.
- Full run: unit 1170 of 1170 (88 files); HTTP 713 of 713 (72 files), the auth and staff invite email tests unchanged.
- Merged coverage: lines 97.22%, branches 89.94%; "Coverage floors met".
- Lint, format check and typecheck clean; `openapi.json` unchanged (`npm run openapi:check`).

## Implementation notes

- AC-3 was made precise before the build: the outbox is for the test environment only; a missing Gmail setting
  elsewhere skips the email with a warning (today's rule), so production can never fill memory with unsent mail.
- The Gmail client and its message rules moved from `src/auth/` to `src/notifications/` unchanged; the auth module
  keeps the three subjects and texts and imports `NotificationsModule`.
- A failed send is now a warning (`Notification failed (email, auth.<kind>): <reason>`), not an error; the Gmail
  guide and `auth-endpoints.md` show the new log lines.
