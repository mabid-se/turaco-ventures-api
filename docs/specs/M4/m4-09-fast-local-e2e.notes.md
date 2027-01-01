# M4-09 Fast local HTTP tests: notes

Drafted December 3rd, 2026.

## Why it is slow

- The HTTP tests run one file at a time (`fileParallelism: false` in `vitest.config.e2e.ts`), because every file truncates the shared test database.
- Locally they reach Neon over the internet, so every query pays the network round trip. CI uses a Postgres on the runner (`ci.yml`), which is why CI is fast.
- The reset is already one `TRUNCATE` statement, so speeding up the tests themselves gains little.

## Options weighed (logged December 2nd, 2026, in PROGRESS.md)

- A: locally run unit tests plus the slice's own HTTP files; leave the full suite to CI. Rule change only; a break in another module shows up only in CI.
- B: a local Postgres for `TEST_DATABASE_URL` (Windows installer or Docker). Full suite in minutes; one-time setup.
- C: tag tests by milestone and run only the tagged groups. Upkeep is high and every file starts the whole app, so groups miss cross-module breaks.
- D: run files in parallel, one database per worker. Fastest, but the most complex (migrations per database, guard changes). Only if B is not fast enough.
- E: B plus A as the fallback when the local database is not running.

## Owner choice

- December 3rd, 2026: E.
- December 3rd, 2026, Q1 A: the Windows installer, not Docker. Lighter on Windows (no WSL2); the version is pinned to 17 by hand to match CI.
