# M4-09 Fast local HTTP tests

Status: implemented
Repo: api
Related spec: none (CI test database from `M0-07-docker-and-deploy-pipeline`)
Drafted: December 3rd, 2026
Approved: December 3rd, 2026 (owner)
Notes: `docs/specs/M4/m4-09-fast-local-e2e.notes.md` (options weighed, owner choice)

## Goal

A full local `npm test` takes minutes instead of about 1.5 hours, by running the HTTP tests against a Postgres on the owner's machine. When that Postgres is not running, a written fallback rule says which tests are enough before pushing.

## Non-goals

- No change to app code, tests, the Prisma schema or CI.
- No parallel test files and no one-database-per-worker setup (option D in the notes).
- No tagging or grouping of HTTP tests (option C).
- The development database (`DATABASE_URL`) stays on Neon.

## Acceptance criteria

AC-1 Local test database
Given the steps in `docs/SETUP-LOCAL-TEST-DB.md`
When the owner follows them once
Then a Postgres 17 runs locally with a `turaco_test` database, the same version as CI.

AC-2 Pointing the tests at it
Given the local database is running
When the owner sets `TEST_DATABASE_URL` in `.env` as `.env.example` shows
Then `npm run db:migrate:test` applies every migration and the `_test` guard accepts it.

AC-3 Full suite is fast
Given AC-2
When `npm test` runs locally
Then every unit and HTTP test passes, and the time is recorded in Test evidence (target: under 10 minutes).

AC-4 Neon still works
Given `TEST_DATABASE_URL` set back to the Neon `turaco_test`
When `npm test` runs
Then it behaves as today; nothing forces the local database.

AC-5 Fallback rule
Given the local database is not running
When an agent finishes a slice
Then it runs lint, typecheck, all unit tests and the slice's own HTTP files, and says in its summary that the full HTTP suite is left to CI.

AC-6 Rule in every place the agent reads
Given AGENTS.md, the `tdd-cycle` skill and Prompt B
When an agent reads any of them
Then each says the same: full `npm test` with the local database, else the AC-5 fallback.

## Affected modules

- `docs/SETUP-LOCAL-TEST-DB.md` (new): the full local Postgres setup; `docs/SETUP-M0.md` section 5 points to it.
- `.env.example`: a commented local `TEST_DATABASE_URL` example next to the Neon one.
- `AGENTS.md` (Tests and Commands), `.agents/skills/tdd-cycle/SKILL.md`, `docs/prompts/README.md` (Prompt B).
- `docs/PROGRESS.md` after the build.

## API contract

Not applicable: no endpoint changes, `openapi.json` unchanged.

## Data and transaction behavior

- Local `turaco_test` only, filled by `npm run db:migrate:test` (existing script, no new migration).
- The HTTP tests keep truncating it between files, as today. It holds no real data.

## Authorization behavior

Not applicable: no routes or roles change.

## Error behavior

- Postgres not running: the tests fail fast with a connection error; the setup doc says how to start it.
- A database name not ending in `_test`: the existing guard still stops the run.

## Observability behavior

Not applicable: no runtime logging changes.

## Assumptions

- The owner edits `.env`; the agent only edits `.env.example`.
- Local user and password are throwaway test values (`postgres` / `postgres`, as CI), never production ones.
- `sslmode=require` is dropped for the local URL; a local Postgres has no SSL by default.

## Decisions (owner, December 3rd, 2026)

- Q1 A: Postgres 17 from the Windows installer, running as a Windows service. No Docker, no compose file.

## Test evidence

Tests: n/a (docs and config only, no app code). Evidence is the timed runs below, filled after the build.

| AC         | Check                                                       | Result                                                                 |
| ---------- | ----------------------------------------------------------- | ---------------------------------------------------------------------- |
| AC-1, AC-2 | `npm run db:migrate:test` on the local database             | all migrations applied (December 3rd, 2026)                            |
| AC-3       | full local `npm test`: pass count and minutes               | unit 885 of 885, HTTP 466 of 466 (46 files); 6.4 min (was about 1.5 h) |
| AC-4       | one HTTP file against Neon `turaco_test` still passes       | `health.e2e-spec.ts`: 12 of 12, 24 s (December 3rd, 2026)              |
| AC-5, AC-6 | the rule text reads the same in the three files             | same wording in `AGENTS.md`, `tdd-cycle`, Prompt B                     |
| gate       | `npm run lint`, `npm run typecheck`, `npm run format:check` | all pass; unit tests 885 of 885                                        |
