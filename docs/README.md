# Start here (turaco-api docs)

Documents about the whole product (project document, setup, test flow, checklist) are in the shared project, the folder
`turaco-ventures-docs` next to this repo. Paths starting `shared:` are there; `web:` means the website repo.

## Reading order for a newcomer

1. `README.md`: what the API is, how to run, test, export the OpenAPI spec and deploy it.
2. `AGENTS.md`: the code rules (one feature per folder, thin controllers, money on the server, soft delete).
   The coding agent reads it first; `.agents/skills/` holds its step-by-step skills.
3. `docs/STANDARDS.md`: the engineering standards behind those rules.
4. `docs/milestones/`: what each milestone delivers, M0 to M7; M9 is in `shared: milestones/`. `docs/milestones/README.md` says which repo
   goes first.
5. `docs/specs/`: one approved spec per slice, plus its notes, in a folder per milestone (`M0` to `M9`). New specs start from
   `docs/specs/_TEMPLATE.spec.md`; the writing rules are in `docs/specs/README.md`.
6. `docs/PROGRESS.md`: the state of every slice and what is next. Decisions are in `docs/reference/decisions-and-known-issues.md`. Update it at the end of every
   slice.

Also useful: `docs/reference/` (requirements extracts, conventions, roles, glossary and the guides below) and
`docs/prompts/README.md` (the prompts the owner gives the agent).

## Owner guides

One-time setup and operations, step by step:

| Task                                          | Guide                                              |
| --------------------------------------------- | -------------------------------------------------- |
| Deploy (Render and Neon), rollback, logs      | `docs/reference/deployment-runbook.md`             |
| Backups and restore                           | `docs/reference/backup-and-restore.md`             |
| Error reports (Sentry)                        | `docs/reference/deployment-runbook.md`, section 5  |
| App database user (`turaco_app`)              | `docs/reference/deployment-runbook.md`, section 6  |
| Seed data and the first super admin           | `docs/reference/seed-guide.md`                     |
| Auth email (Gmail API)                        | `docs/reference/gmail-api-email-setup.md`          |
| Google and Facebook sign-in (OAuth)           | `docs/reference/oauth-setup.md`                    |
| Photo storage (Cloudflare R2)                 | `docs/reference/storage-setup.md`                  |
| Public form protection (Cloudflare Turnstile) | `docs/reference/public-form-setup.md`              |
| Local test database (Windows)                 | `docs/SETUP-LOCAL-TEST-DB.md`                      |
| E2E test seed for the website's tests         | `docs/SETUP-LOCAL-TEST-DB.md`, "The e2e test seed" |
| Launch security checklist                     | `docs/reference/security-checklist.md`             |
| Test every role and module by hand            | `shared: TEST-FLOW.md`                             |
| Google Contacts setup (M9-03)                 | `docs/reference/google-contacts-setup.md`          |
| Company stamp (M9-11)                         | `docs/design/stamp/README.md`                      |
