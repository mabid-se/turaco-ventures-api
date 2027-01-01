# M0-11 Prisma transaction wait

Status: implemented
Repo: api
Related spec: API `M0-03-prisma-and-test-database` (the `PrismaService` this changes), `M1-04` and `M1-09` (the quote request that fails today), `M2-03` and `M3-03` (their own transaction timeouts are removed)
Drafted: November 24th, 2026
Approved: November 24th, 2026 (owner, in chat: "specs approved, run prompt b")
Implemented: November 24th, 2026
Tests: first (HTTP e2e; 3 existing tests already reproduce the bug), see Test evidence
Notes: `docs/specs/M0/m0-11-prisma-transaction-wait.notes.md`

## Goal

A database transaction no longer fails because the first connection to the database is slow to open. One set of transaction limits applies everywhere, set once in the Prisma client.

## Non-goals

- No change to endpoints, response shapes, `openapi.json` or the database schema.
- No change to the connection pool size or the database host (moving Neon to Singapore stays a separate item).
- No retry of failed transactions, and no new `503` answer: a transaction that still cannot start answers `500`, as today.
- No new environment variable; the limits are fixed in code.

## Background

- Prisma gives a transaction 2 seconds to start. Starting needs a database connection.
- Opening the first connection can take longer: from the owner's machine to the test database in `us-east-2` (every time), and possibly live when Neon's free plan wakes from sleep (not seen yet).
- A quote request that names a destination only as text (for example "Fairy Meadows") runs no query before its transaction. So the transaction has to open the first connection itself, waits past 2 seconds and fails with `500`.
- Proof (November 24th, 2026): the 3 destination-text tests fail in every full run since November 20th. With logging on, the error is "Transaction API error: Unable to start a transaction in the given time" after 2,025 ms.

## Acceptance criteria

AC-1 A slow first connection no longer fails a quote request
Given a fresh app with no open database connection
When a visitor sends a hotel or trip quote request that names a destination only as text
Then the answer is `201` and the lead is saved (the 3 tests in Test evidence pass).

AC-2 One set of limits for every transaction
Given any transaction in the API
When it runs
Then it may wait up to 10 seconds to start and run up to 15 seconds, unless it sets its own limits.

AC-3 A long transaction finishes
Given a transaction that takes 6 seconds (longer than Prisma's usual 5-second limit)
When it runs
Then it commits.

AC-4 No transaction keeps its own copy of the limits
Given the three transactions that set their own limits today (quote request, staff invite accept, hotel rate save)
When this slice ships
Then they use the shared limits and behave as before (their existing tests stay green).

## Affected modules

- `src/prisma/prisma.service.ts`: passes the shared limits when it builds the Prisma client.
- `src/prisma/prisma.logic.ts`: the two limits as one named constant.
- `src/public/leads/public-leads.service.ts`, `src/staff/staff-invites.service.ts`, `src/hotels/hotel-rates.service.ts`: their own limits removed.
- `test/prisma-database.e2e-spec.ts`: one new test (AC-3).
- `docs/PROGRESS.md`: the "slow remote test database" note gets the real cause and this fix.
- `docs/milestones/M0-foundations.md` (slice list), `docs/STANDARDS.md` 16.6 and the same lines in `docs/requirements-full.md`: the shared limit is the rule.

## API contract

Not applicable: no endpoint, request or response changes; `openapi.json` is unchanged.

## Data and transaction behavior

- No migration. Every transaction keeps its isolation level and its all-or-nothing behavior.
- New limits: wait to start 10 seconds (was 2), run time 15 seconds (was 5, or 10 where a route set its own).
- The M3-03 rate save keeps its row lock; only its own limits are removed.

## Authorization behavior

Not applicable: no route or role changes.

## Error behavior

No new answers. A transaction that cannot start within 10 seconds, or runs past 15, still answers `500` in the standard error shape with the fixed message "Internal server error".

## Observability behavior

No new log lines. The existing error log for a `500` keeps the Prisma message, which never contains a connection string.

## Assumptions

- 10 seconds covers a cold first connection and a Neon wake-up; 15 seconds is above every per-route limit set today (10 seconds).
- Prisma's client setting `transactionOptions` applies to every `$transaction` call, including the list reads that run `count` and `findMany` together.

## Rollout

Deploy as usual; nothing to set in Render. Live check: after the API has been idle for 15 minutes, send a quote request from the website with a typed destination; it saves.

## Test evidence

Plan:

| AC   | Level | File                                   | Test                                                             |
| ---- | ----- | -------------------------------------- | ---------------------------------------------------------------- |
| AC-1 | e2e   | `public-hotel-by-destination.e2e-spec` | AC-2 and AC-8 (destination text), red today                      |
| AC-1 | e2e   | `public-lead-capture.e2e-spec`         | AC-7 (trip destination by text), red today                       |
| AC-2 | e2e   | AC-1 and AC-3 rows                     | both pass only with the shared limits                            |
| AC-3 | e2e   | `prisma-database.e2e-spec`             | a 6-second transaction commits                                   |
| AC-4 | e2e   | existing files                         | `staff-invites`, `hotel-rates`, `public-lead-capture` stay green |

Red evidence already on record: full runs on November 20th, 23rd and 24th, 2026 (3 of 318 failing, the same 3 tests).

Results (November 24th, 2026):

- Red: the 2 destination-text tests in `public-hotel-by-destination` answered `500`; the new 6-second test failed with "A commit cannot be executed on an expired transaction. The timeout for this transaction was 5000 ms".
- Green: `prisma-database`, `public-hotel-by-destination`, `public-lead-capture`, `staff-invites` and `hotel-rates`: 5 files, 75 of 75 passed (the 3 former failures included). `npm run test:unit` 722 passed. Lint, format check and typecheck clean; `openapi.json` unchanged.
- The full HTTP suite passed in CI on PRs #45 and #46.
- Live (November 25th, 2026): a hotel quote request with the typed destination "Fairy Meadows" saved on the live site.

## Implementation notes

- The limits are one constant, `TRANSACTION_LIMITS` in `src/prisma/prisma.logic.ts`, passed as Prisma's `transactionOptions` in `PrismaService`.
- The three per-route limits are gone; the quote and staff-invite diffs are mostly re-indentation.
