# Auth email setup (moved)

Status: replaced on November 20th, 2026 by M2-11

Auth email (verification, password reset, staff invite) no longer uses Resend.
It is sent through the Gmail API from one Gmail account, so it reaches any
address without a domain.

Setup and troubleshooting: `docs/reference/gmail-api-email-setup.md`.
Why: spec `docs/specs/M2-11-gmail-api-auth-email.spec.md` and its notes file.
