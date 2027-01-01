# M0-11 notes: Prisma transaction wait

## How the cause was found (November 24th, 2026)

- The owner's full HTTP run: 315 of 318 passed. The 3 failures were `500` in `public-hotel-by-destination` (AC-2, AC-8) and `public-lead-capture` (AC-7), the same 3 tests as on November 20th and twice on November 23rd (once in the full run, once with their files alone).
- The tests start the app with `logger: false`, so the `500` hid its cause. A temporary test (deleted afterwards) sent the same hotel request with logging on. The logged error was `PrismaClientKnownRequestError: Transaction API error: Unable to start a transaction in the given time.` from `PublicLeadsService.createQuoteRequest`, after 2,025 ms.
- Prisma's defaults (generated client, `transactionOptions`): `maxWait` 2,000 ms, `timeout` 5,000 ms.

## Why only these 3 tests

- Each test in those files builds a new app (`beforeEach` → `createApp()`), so the connection pool starts empty.
- With a `destinationId`, `hotels` or `tripId`, `LeadReferencesService.validate` queries the database before the transaction, so a connection is already open when the transaction starts.
- With only `destinationText`, nothing runs before `saveQuote`'s `$transaction`, so the transaction itself waits for the first connection (a new TLS connection from Pakistan to the Neon test database in `us-east-2`) and passes the 2-second limit.

## Live impact

Production is Render and Neon both in Singapore, so a normal first connection is fast there. The risk is a cold start: the Neon free plan suspends compute when idle, and `/api/v1/health/live` never touches the database, so the uptime ping does not keep it awake. Not observed live yet; the first quote request after a quiet spell, with a typed destination, is the case most exposed to it.

## Today's per-call limits (removed by this slice)

| File                                        | Limit                                                     |
| ------------------------------------------- | --------------------------------------------------------- |
| `src/public/leads/public-leads.service.ts`  | `{ timeout: 10_000 }`                                     |
| `src/staff/staff-invites.service.ts`        | `{ timeout: 10_000 }`                                     |
| `src/hotels/hotel-rates.service.ts` (M3-03) | `RATE_TRANSACTION` `{ maxWait: 10_000, timeout: 20_000 }` |

The hotel rate value of 20 seconds becomes 15; the rate save is a lock, one read and one write, far below that.
