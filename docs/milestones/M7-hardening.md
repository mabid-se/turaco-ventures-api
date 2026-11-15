# M7 - Hardening

| Field              | Value                                                                                          |
| ------------------ | ---------------------------------------------------------------------------------------------- |
| Repo               | `turaco-api`                                                                                   |
| Previous milestone | M6                                                                                             |
| Counterpart        | `turaco-web` milestone M7 (this repo goes first: build the endpoint and export `openapi.json`) |
| Standards          | `docs/STANDARDS.md`                                                                            |
| Also read          | `docs/reference/security-checklist.md`, `docs/reference/environments-and-deployment.md`        |

> Section numbers below refer to `docs/requirements-full.md`; see `docs/milestones/README.md` for the matching files.
> Every task in this milestone starts with an approved spec (`docs/specs/<id>-<slug>.spec.md`), then strict TDD. One spec per slice.

## Suggested spec slices

Suggestions only; split or merge as the work shows. Each line becomes one spec.

- `M7-01-audit-log`
- `M7-02-backups-and-restore-test`
- `M7-03-test-coverage-review`
- `M7-04-monitoring-and-error-tracking`
- `M7-05-security-review`
- `M7-06-notification-module-scaffold`
- `M7-07-docs-and-readme`

---

**Features covered**

- Audit log for sensitive actions (role changes, payments, expense edits and deletes, quotation status changes), read by `super_admin` and `admin` through `GET /admin/audit-log` (filters: entity, actor, dates)
- Automated database backups and a documented restore test
- Review tests against the coverage floors and the list of critical flows (section 16.2); fill any gap in money rules, permissions and concurrency
- Error tracking (Sentry free tier) and uptime check on `/health`
- CORS `exposedHeaders: ["x-request-id"]`, so the website can attach the request id to its error reports
- Security review (section 11)
- Final API documentation and a README for deploying and restoring
- Notification module scaffold (email now, WhatsApp automation later)

**Acceptance criteria**

- Restore from a backup into a fresh database succeeds
- Core flows pass automated HTTP tests in CI: quote request, login, quotation creation, expense add, payment record
- Every endpoint has an allowed and a forbidden test per role
- No critical findings in the security checklist
