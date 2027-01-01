# M9-13 Faster HTTP tests

Status: approved (January 1st, 2027; Q1 A, Q2 A)
Repo: api
Related spec: `M4-09-fast-local-e2e` (the local Postgres), `M7-03` (coverage in CI)
Drafted: December 31st, 2026

## Goal

The full HTTP test run finishes much sooner, with every test still run. It always uses this project's own test databases, never another project's.

## Non-goals

- No test is removed, skipped or made weaker, and no test file is merged with another.
- No change to the API, its endpoints or the development database on Neon.
- The Windows setting that points at `ejaab_test` stays as it is, and nothing in `ejaab_test` is touched.

## Why it is slow

- 91 test files run one after another, because each one empties the same database. The last full run took 23 minutes.
- Each file also loads the whole app again. Four files at once need four databases.

## Acceptance criteria

AC-1 Four at once
Given the local Postgres, when the full HTTP suite runs, then four files run at the same time, each group on its own database (`turaco_1_test` to `turaco_4_test`).

AC-2 Nothing to prepare
Given one of these databases is missing or has pending migrations, when the tests start, then it is created and migrated first. Nobody has to run `db:migrate:test` before the tests.

AC-3 The right database (Q1)
Given a Windows setting that names another test database, when the tests or `db:migrate:test` run, then the address in this project's `.env` is used.

AC-4 Never a wrong database
Given an address whose name does not end in `_test`, when the tests start, then they stop before anything is created or emptied, as today.

AC-5 Same results
Given the same code, when the suite runs in four groups, then it runs the same number of files and tests as one at a time, and all pass three times in a row.

AC-6 One at a time still works
Given `TEST_GROUPS=1`, or an address that is not on this computer (Neon), when the tests run, then they run one after another on that one database, as today.

AC-7 CI (Q2)
Given a pull request, when CI runs, then it uses the same groups, and the coverage result does not drop.

## Affected modules

- `vitest.config.e2e.ts`, `prisma.test.config.ts`, `test/setup/`, `test/helpers/`.
- `test/app-db-role.e2e-spec.ts`: it makes a database user, which all databases share, so its name gets the group's number.
- `docs/SETUP-LOCAL-TEST-DB.md`, `README.md`, `AGENTS.md` (the test commands). No new package.

## API contract

Not applicable: no endpoint changes.

## Data and transaction behavior

- Four new, empty databases on the local Postgres (six were made, for the measurement). They are only created, never dropped.
- `turaco_test` stays, for `TEST_GROUPS=1`. No migration.
- Each test file still empties its own group's database, and only that one.

## Authorization behavior

Not applicable. The Postgres user in `.env` must be allowed to create a database; the `postgres` user from the setup guide is.

## Error behavior

| Case                                  | What you see                                                        |
| ------------------------------------- | ------------------------------------------------------------------- |
| Postgres is not running               | one clear message, before any test starts                           |
| The user may not create a database    | a message that names the database and says how to create it by hand |
| `TEST_GROUPS` is not a number, 1 to 8 | the run stops and says so                                           |

## Observability behavior

At the start, the run prints the number of groups and the database names, never the password.

## Assumptions

- Four groups is a safe start for this computer (12 processor threads). The measured times are under Test evidence.

## Decisions (January 1st, 2027)

- Q1 A: the address in this project's `.env` always wins over the Windows setting.
- Q2 A: CI runs in groups too, with two, because GitHub's computers are smaller.

## Test evidence

| AC         | Level       | File                                                   | Test                                      |
| ---------- | ----------- | ------------------------------------------------------ | ----------------------------------------- |
| AC-1, AC-6 | unit        | `test/helpers/test-groups.spec.ts`                     | database names, group count, one group    |
| AC-2       | HTTP        | `test/test-databases.e2e-spec.ts`                      | each group has every migration            |
| AC-3, AC-4 | unit + HTTP | `test/helpers/test-groups.spec.ts`, the same HTTP file | `.env` wins, wrong names refused          |
| AC-5       | full runs   | one run with one group, three with four groups         | same counts, all pass, times written here |
| AC-7       | CI          | the pull request                                       | coverage floors pass                      |

Red first: both new test files failed because the code did not exist, and the reset test failed because empty tables were recreated.

| Full run (January 1st, 2027)   | Time                               | Result               |
| ------------------------------ | ---------------------------------- | -------------------- |
| Before (December 31st, 2026)   | 23 min 3 s                         | 91 files, 949 passed |
| 4 groups, old reset            | 12 min 11 s                        | 92 files, 953 passed |
| **4 groups, three times**      | 5 min 35 s, 4 min 34 s, 4 min 31 s | 92 files, 956 passed |
| 6 groups                       | 3 min 58 s                         | 92 files, 956 passed |
| 1 group (computer partly busy) | 20 min 16 s                        | 92 files, 956 passed |

## Implementation notes

- Four databases alone gave only half the gain. Before almost every test all 55 tables were recreated, also the empty ones. `resetDatabase` now empties only tables that hold rows, and restarts the vendor numbers. The result is the same.
- Four groups stay the default: six save about half a minute, but leave less of the computer for other work.
- The databases share one Postgres. With six groups, the old reset and another project's tests at the same time, it ran out of lock memory and tests failed. The new reset needs far fewer locks.
- Tests with no time limit of their own now get 30 seconds, and their setup 60 (before: 5 and 10). On a busy computer good tests failed on the old limits. Unit tests get 30 seconds too: two PDF tests failed on the old limit when coverage was on.
- `turaco_5_test` and `turaco_6_test` were made for the measurement and stay, empty.
