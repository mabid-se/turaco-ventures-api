# M7-05 Security review

Status: implemented
Approved: December 12th, 2026 (owner, in chat: "1 a, 2 a, 3 A - approved").
Repo: api
Related spec: none (no web change; `openapi.json` stays the same)
Drafted: December 12th, 2026. Notes: `m7-05-security-review.notes.md` (the first pass, item by item).
Implemented: December 12th, 2026 (branch `M7-05-SecurityReview`)

## Goal

Check the API against the security checklist (requirements section 11) and close the gaps found, so M7's
"no critical findings" criterion holds. The checklist file ends with every item ticked, with its evidence.

## Non-goals

- No paid scanner or outside penetration test.
- No refused-request log or IP blocks (M7-09) and no visitor log (M7-08).
- No change to roles or permissions: the M7-03 role matrix already covers every `/admin` and `/me` route.
- No review of the web repo; it has its own.
- No new dependency.

## First-pass findings

The full walk through the checklist is in the notes file. Most items already hold. Gaps:

| #   | Found                                                                                               | Plan       |
| --- | --------------------------------------------------------------------------------------------------- | ---------- |
| F1  | `/api/auth/*` log lines keep the query string and path: email and reset tokens reach the Render log | AC-1       |
| F2  | Quotation share tokens (`/public/quotes/<token>`) reach the Render log                              | AC-2       |
| F3  | Production accepts any `CORS_ORIGINS` text, including `*` or `http://`                              | AC-3       |
| F4  | The running API connects as the database owner, which can drop tables                               | Q1, AC-4/5 |
| F5  | Swagger UI in production lists every admin route to anyone                                          | Q2, AC-6   |
| F6  | Floods and DDoS: the `onrender.com` address is public, so traffic can skip Vercel                   | Q3, AC-9   |

## Acceptance criteria

- AC-1 Given a request to `/api/auth/*` (for example `verify-email?token=…` or `reset-password/<token>`), when
  it is logged, then the line has no query string and the reset token shows as `[token]`.
- AC-2 Given a request to `/api/v1/public/quotes/<token>`, when it is logged, then the token shows as `[token]`,
  as staff invite tokens do today.
- AC-3 Given `NODE_ENV=production`, when `CORS_ORIGINS` holds `*` or an origin not starting with `https://`,
  then the API refuses to start, naming `CORS_ORIGINS`. Development and tests still accept `http://localhost`.
- AC-4 (Q1) Given the app role script run on a database, when connected as `turaco_app`, then rows can be read and
  written, but creating or dropping a table, editing or deleting an audit entry, and deleting a payment,
  expense or quotation all fail.
- AC-5 (Q1) Given a later migration adds a table, then `turaco_app` can read and write it with no new grant.
- AC-6 (Q2) Given `NODE_ENV=production`, when anyone opens `/api/docs` or `/api/docs-json`, then `404`.
  Development and tests serve them as today; `npm run openapi:export` writes the same file.
- AC-7 Given the review is done, then `docs/reference/security-checklist.md` shows each item ticked, or marked
  "owner action" with the step, each with one line of evidence (a test, a setting or a runbook section) and the date.
- AC-8 Given the runbook, then it lists the owner's steps after the merge: create `turaco_app`, point Render's
  `DATABASE_URL` at it, keep `DIRECT_URL` on the owner for migrations, open `/api/v1/health`.
- AC-9 (Q3) Given the decision on floods, then `docs/reference/open-items.md` records it in one line with when to
  revisit it.

## Affected modules

- `src/common/logging/` (masking rules), `src/auth/auth.routes.ts` (auth log line).
- `src/config/` (production CORS rule). `src/common/swagger.ts` (Q2).
- New `src/tools/db-roles/`: the app role SQL script (Q1).
- Docs: `docs/reference/security-checklist.md`, `deployment-runbook.md`, `open-items.md`, `docs/PROGRESS.md`.

## API contract

No endpoint is added or changed; `openapi.json` stays the same.

| Change                   | Where                              | Seen by           |
| ------------------------ | ---------------------------------- | ----------------- |
| `404` in production (Q2) | `/api/docs`, `/api/docs-json`      | anyone            |
| Refuses to start (AC-3)  | start-up with a bad `CORS_ORIGINS` | owner, Render log |

## Data and transaction behavior

- No migration and no table change. The app role (Q1) is a database user, set up once by the owner with the
  script, like `backup_reader` in M7-02.
- Migrations keep running as the owner through `DIRECT_URL`; only the running API uses `turaco_app`.

## Authorization behavior

Not applicable: no route permission changes. Guests and all six roles (`super_admin`, `admin`, `sales`,
`operations`, `accounts`, `customer`) keep today's access; AC-6 hides the docs from everyone in production.

## Error behavior

- AC-3 start-up error: "CORS_ORIGINS: in production every origin must start with https://". The value is not printed.
- AC-4: a refused database write is an unexpected error, so the client gets the usual safe `500` and Sentry a report.
- AC-6: `404 Not found` in the shared error shape.

## Observability behavior

- Log lines keep method, path, status, request id and duration; tokens show as `[token]` (AC-1, AC-2).
- No new audit entries. No secrets or connection strings in any log or doc.

## Decisions (owner, December 12th, 2026)

- Q1 A: the running API uses a new `turaco_app` user: rows only, no table changes, no audit log edits, no deletes
  of payments, expenses or quotations.
- Q2 A: Swagger UI and `/api/docs-json` are off in production (`404`).
- Q3 A: nothing in front of Render for now; revisit Cloudflare when the site gets its own domain.

## Assumptions

- The script test creates and drops `turaco_app` in the test database only (local or CI Postgres).
- No API code deletes payment, expense or quotation rows today (checked; quotation items are replaced, not kept).

## Test evidence

Plan:

| AC   | Level  | File                                       | Test                                             |
| ---- | ------ | ------------------------------------------ | ------------------------------------------------ |
| AC-1 | Unit   | `src/common/logging/logging.logic.spec.ts` | auth path: query dropped, reset token masked     |
| AC-1 | HTTP   | `test/global-platform.e2e-spec.ts`         | reset link logged as `[token]`, no query         |
| AC-2 | Unit   | `src/common/logging/logging.logic.spec.ts` | share token masked                               |
| AC-3 | Unit   | `src/config/config.logic.spec.ts`          | production refuses `*` and `http://` origins     |
| AC-4 | HTTP   | `test/app-db-role.e2e-spec.ts`             | app role: rows yes; DDL, audit, money deletes no |
| AC-5 | HTTP   | `test/app-db-role.e2e-spec.ts`             | new table usable without a new grant             |
| AC-6 | HTTP   | `test/swagger-openapi.e2e-spec.ts`         | production: docs 404; test mode: docs 200        |
| AC-7 | Manual | `docs/reference/security-checklist.md`     | owner reads the ticked list                      |
| AC-8 | Manual | `docs/reference/deployment-runbook.md`     | owner follows the steps after the merge          |
| AC-9 | Manual | `docs/reference/open-items.md`             | decision line present                            |

Red (December 12th, 2026):

- Unit: AC-1, AC-2 (token kept in the path) and AC-3 (no CORS rule in production) failed; 46 others passed.
- HTTP: AC-1 (auth log line still had the token), AC-6 (`200` instead of `404`); `app-db-role` failed to load
  (`app-role.sql` did not exist).
- Later: the AC-6 test saw a plain `404` without the shared shape; the docs paths now answer it themselves.

Green (December 12th, 2026, `npm run test:coverage`, local test database):

- New: unit 4, HTTP 8. Full run: unit 1155 of 1155 (86 files); HTTP 713 of 713 (72 files).
- Merged coverage: lines 97.25%, branches 90.04%; "Coverage floors met".
- Lint, format check and typecheck clean; `openapi.json` unchanged after `npm run openapi:export`.

## Implementation notes

- The auth log line now uses the same builder as every other request, so the masking rules live in one place.
- Outside `/api/v1`, Nest leaves unknown paths to Express's HTML page, so in production the two docs paths
  answer the shared `404` shape themselves.
- The CORS reader moved to `src/config/config.cors.ts` to keep `config.readers.ts` under 250 lines.
- `app-role.sql` uses the production names (`neondb`, `neondb_owner`, `turaco_app`); the test swaps them for the
  test database and a `turaco_app_e2e` role, which it drops afterwards.
