# M7-09 Refused requests and IP blocks

Status: implemented
Approved: December 12th, 2026 (owner, in chat: "approved, mark all four specs approved").
Repo: api
Related spec: API `M7-08-visitor-log` (location lookup, built first), `M7-05-security-review` Q3 A (no Cloudflare
for now); web `M7-09-refused-requests-and-ip-blocks` (not drafted).
Drafted: December 12th, 2026. Owner's answers the same day: Q1 A, Q2 B, Q3 A ("keep the suggestions"). Notes: `m7-08-visitor-log.notes.md` (shared with M7-08).

## Goal

The API records every request it refuses, blocks an address that is refused too often for a limited time, and lets
`super_admin` and `admin` see refusals and blocks and block or unblock an address by hand.

## Non-goals

- Large attacks (DDoS): protection in front of Render, revisited with the own domain (open items).
- Blocking address ranges, countries or user accounts; an allow list. Charts or CSV export.
- Changing today's throttle limits or Turnstile rules.

## Acceptance criteria

- AC-1 Given a request refused with `429` (Nest throttle or Better Auth's sign-in limiter, Q2 B) or a failed
  Turnstile check, then one refusal is saved: time, IP, location (M7-08), method, path without query, reason.
- AC-2 Given an IP refused 20 times in 10 minutes (Q1 A), then it is blocked automatically for 1 hour.
- AC-3 Given a blocked IP, when it sends any request (`/api/auth/*` too), then it gets `403` "Access from this
  address is blocked for now. Try again later." before any other work, and no refusal row is added.
- AC-4 Given a private or Render-internal IP (for example `10.27.173.133`), then refusals are saved but it is never
  blocked automatically, so the whole website is never locked out by its own proxy address.
- AC-5 Given `POST /admin/ip-blocks` with an IP, a reason and an optional end time, then the IP is blocked until then
  (no end time: until unblocked); a private IP or an IP already blocked gets `409`.
- AC-6 Given `DELETE /admin/ip-blocks/:id`, then the block ends at once; it stays in the list as "ended" with who
  ended it.
- AC-7 Given `GET /admin/refused-requests`, then refusals come newest first, 20 a page, filtered by `from`, `to`
  (Pakistan days), `ip` and `reason`.
- AC-8 Given `GET /admin/ip-blocks`, then blocks come newest first with `status` (`active`, `ended`), kind
  (`automatic`, `manual`), reason, start, end, who made or ended it, and how many requests it stopped.
- AC-9 Given a manual block or unblock, then an audit entry records it (M7-01), in the same transaction.

## Affected modules

- New `src/ip-blocks/`: admin controllers, service, `ip-blocks.logic.ts` (counting window, private ranges, status).
- A request check at the front of the app (before Better Auth) and a hook where requests are refused.
- `src/auth/permissions.ts`: `ip-blocks:read`, `ip-blocks:update`. `src/audit/`: new entity `ip_block`.

## API contract

| Method and path                                       | Request                                       | Responses                         |
| ----------------------------------------------------- | --------------------------------------------- | --------------------------------- |
| `GET /admin/refused-requests` (`listRefusedRequests`) | AC-7 filters, `page`, `pageSize`              | `200` paged; `401`; `403`         |
| `GET /admin/ip-blocks` (`listIpBlocks`)               | `status`, `kind`, `ip`, `page`, `pageSize`    | `200` paged; `401`; `403`         |
| `POST /admin/ip-blocks` (`createIpBlock`)             | `ip`, `reason` (3 to 200), `endsAt?` (future) | `201` block; `400`; `409`         |
| `DELETE /admin/ip-blocks/:id` (`endIpBlock`)          | none                                          | `204`; `404`; `409` already ended |

`reason` on a refusal: `rate_limit`, `auth_rate_limit`, `turnstile`. `openapi.json` gains 3 paths.

## Data and transaction behavior

- Migration `m7_09_refused_requests_and_ip_blocks`: two new tables and one new audit entity value (additive).
- Refusals and blocks are kept permanently, like visits; a block is ended, never deleted.
- The automatic block is created once per IP even when several refusals arrive at the same moment.
- A block takes effect on the next request; the stopped-request count is updated without slowing the answer.

## Authorization behavior

| Route             | Allowed                                     | Refused                                                          |
| ----------------- | ------------------------------------------- | ---------------------------------------------------------------- |
| both lists        | `super_admin`, `admin` (`ip-blocks:read`)   | `sales`, `operations`, `accounts`, `customer` `403`; guest `401` |
| block and unblock | `super_admin`, `admin` (`ip-blocks:update`) | the same                                                         |

The `403` of AC-3 applies to everyone from that IP, signed in or not.

## Error behavior

| Case                          | Status    | Message                                                              |
| ----------------------------- | --------- | -------------------------------------------------------------------- |
| Blocked IP                    | 403       | AC-3                                                                 |
| Not a valid IP, past `endsAt` | 400       | validation message (section 8)                                       |
| Private IP, already blocked   | 409       | "This address cannot be blocked" / "This address is already blocked" |
| Unknown block, already ended  | 404 / 409 | "Block not found" / "This block has already ended"                   |

## Observability behavior

- One warning per automatic block: the IP, the count and the end time. No line per refusal (the table is the record).
- Audit entries as AC-9; automatic blocks have no actor and no audit entry.

## Decisions (owner, December 12th, 2026)

- Q1 A: 20 refusals in 10 minutes block the address for 1 hour.
- Q2 B: Better Auth's sign-in limiter (`auth_rate_limit`) counts too, besides this API's `429` and Turnstile failures.
- Q3 A: released with M7-08, after the web's part of M2-12 is live; AC-4 keeps the website safe until then.

## Test evidence

Plan:

| AC         | Level | File                                    | Test                                      |
| ---------- | ----- | --------------------------------------- | ----------------------------------------- |
| AC-2, AC-4 | Unit  | `src/ip-blocks/ip-blocks.logic.spec.ts` | 20 in 10 min blocks; private never blocks |
| AC-1       | HTTP  | `test/refused-requests.e2e-spec.ts`     | `429` and Turnstile failure are recorded  |
| AC-2, AC-3 | HTTP  | `test/refused-requests.e2e-spec.ts`     | 20th refusal blocks; next request `403`   |
| AC-5, AC-6 | HTTP  | `test/ip-blocks-admin.e2e-spec.ts`      | manual block, `409` cases, unblock        |
| AC-7, AC-8 | HTTP  | `test/ip-blocks-admin.e2e-spec.ts`      | lists, filters, statuses                  |
| AC-9       | HTTP  | `test/ip-blocks-admin.e2e-spec.ts`      | audit entry for block and unblock         |
| roles      | HTTP  | `test/role-matrix.e2e-spec.ts`          | only `super_admin` and `admin`            |

Red (December 13th, 2026):

- The unit file failed to load (`ip-blocks.logic` did not exist); `permissions.spec` missed the two new keys; HTTP
  files failed with no `refused_request` and `ip_block` tables and `404` on the admin routes.

Green (December 13th, 2026, `npm run test:coverage`, local test database):

- New: unit 41 (`ip-blocks.logic`); HTTP 38 (`refused-requests` 8, `ip-blocks-admin` 30).
- Full run: unit 1256 of 1256 (92 files); HTTP 793 of 793 (76 files). Merged coverage lines 97.22%, branches 89.98%.
- Lint, format check and typecheck clean; `openapi.json` exported (3 new paths; the audit filters gain `ip_block`
  and `ended`, nothing removed).

## Implementation notes

- Migration `20261213180000_m7_09_refused_requests_and_ip_blocks`, applied to the test database only; no drift.
- The check runs right after the client-IP middleware, before Better Auth. Blocks in force are kept in memory
  (read again every minute and updated at once by block and unblock), so no request waits for the database.
- A refusal is recorded after the answer is sent; a recording failure is one warning line, never an error.
- A failed Turnstile check now throws `TurnstileFailedException` (same `400` body); the error filter marks the
  response so the recorder can tell it from other `400`s.
- One automatic block per IP: a per-address database lock (`pg_advisory_xact_lock`) around "already blocked?".
- Better Auth's limiter is off in tests, so `auth_rate_limit` is checked in the unit tests (`/api/auth` + `429`).
- Unblock writes the new audit action `ended`; the block reason is free text, shown as "changed" in the audit.
