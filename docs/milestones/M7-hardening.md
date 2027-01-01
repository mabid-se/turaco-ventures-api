# M7 - Hardening

| Field              | Value                                                                                          |
| ------------------ | ---------------------------------------------------------------------------------------------- |
| Repo               | `turaco-api`                                                                                   |
| State              | Built and live                                                                                 |
| Previous milestone | M6                                                                                             |
| Counterpart        | `turaco-web` milestone M7 (this repo goes first: build the endpoint and export `openapi.json`) |
| Standards          | `docs/STANDARDS.md`                                                                            |
| Also read          | `docs/reference/security-checklist.md`, `docs/reference/deployment-runbook.md`                 |

> Section numbers below are explained in `docs/milestones/README.md`.
> Every task in this milestone starts with an approved spec (`docs/specs/<milestone>/<id>-<slug>.spec.md`), then strict TDD. One spec per slice.

## Slices

All built and merged. Open hand checks are in `docs/PROGRESS.md`.

- [M7-01](../specs/M7/M7-01-audit-log.spec.md): Audit log
- [M7-02](../specs/M7/M7-02-backups-and-restore-test.spec.md): Backups and restore test
- [M7-03](../specs/M7/M7-03-test-coverage-review.spec.md): Test coverage review
- [M7-04](../specs/M7/M7-04-monitoring-and-error-tracking.spec.md): Monitoring and error tracking
- [M7-05](../specs/M7/M7-05-security-review.spec.md): Security review
- [M7-06](../specs/M7/M7-06-notification-module-scaffold.spec.md): Notification module scaffold
- [M7-07](../specs/M7/M7-07-docs-and-readme.spec.md): Docs and README
- [M7-08](../specs/M7/M7-08-visitor-log.spec.md): Visitor log
- [M7-09](../specs/M7/M7-09-refused-requests-and-ip-blocks.spec.md): Refused requests and IP blocks
- [M7-10](../specs/M7/M7-10-e2e-test-seed.spec.md): End-to-end test seed
- [M7-11](../specs/M7/M7-11-rich-text-html.spec.md): Rich text saved as clean HTML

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
- Visitor log (owner, November 21st, 2026): one row per visit session, by a guest or a logged-in user. One session covers every tab of the same browser; it ends when the browser is closed or after 30 minutes with no page opened (the usual analytics rule), so staying 20 minutes is still one session, and coming back later starts a new one. Visits from known bots (search engine crawlers, found by their user agent) are stored and marked as bots; the stats leave them out unless an admin asks to see them. Each row stores the start time (UTC), IP address, location from the free DB-IP City Lite database, read on the API's own server (country, province, city, latitude and longitude), the first page, referrer, ad campaign tags (`utm_source`, `utm_medium`, `utm_campaign`) and user agent. A logged-in visit also stores the `user_id`, so admins can open that user's details. Purpose: show the owner where traffic comes from while ads run, and spot one IP flooding the site. Visits are kept permanently. The website reports each new session to a public, throttled endpoint; the API reads the IP itself (never from the request body), looks up its location in the database file and reads the user from the session cookie (never a `userId` from the client). An IP the database does not know still stores the visit, with an empty location. The database file is downloaded fresh at every deploy; its licence needs a link to db-ip.com on the page that shows visits (details in `docs/reference/open-items.md`). `super_admin` and `admin` read the log through an endpoint with filters (dates, guest or registered, country, city, campaign, user). Needs `M2-12-client-ip-behind-proxies` first.
- Consent: visitors from the EU, the EEA, the UK and Switzerland see a consent banner (web `M7-10-region-consent-banner`, built in M7 with the visitor log), and the website reports no visit for them before they accept. The API needs no change for it, but the visitor log does not go live before the banner.
- It is a normal module of this API. The owner may later move analytics for all of the owner's apps into a separate project (a year or more away, not decided); that is not a design rule for now.
- Refused requests and IP blocks (owner asked for the usual practice, November 21st, 2026): someone flooding the system calls the API directly and never opens a page, so the visitor log cannot see them. (1) The API records every request it refuses (`429` too many requests, including Better Auth's sign-in limiter, failed Turnstile check) with the time, IP, location, path and reason. (2) An IP refused too often in a short time is blocked automatically for a limited time (set in the spec: 20 refusals in 10 minutes blocks it for 1 hour; an internal or private address is never blocked automatically); a blocked IP gets `403` before any other work is done. (3) `super_admin` and `admin` see refused requests and blocks, and can block an IP by hand (with a reason and an optional end date) or unblock it. Blocks are temporary by default because many Pakistani mobile users share one IP address, so a permanent block can lock out real customers. (4) This stops a noisy client, not a large attack (DDoS): that needs protection in front of the server, for example Cloudflare's free plan, and the API's own `onrender.com` address is public, so traffic can skip Vercel. Decide that in `M7-05-security-review`.

**Acceptance criteria**

- Restore from a backup into a fresh database succeeds
- Core flows pass automated HTTP tests in CI: quote request, login, quotation creation, expense add, payment record
- Every endpoint has an allowed and a forbidden test per role
- No critical findings in the security checklist
