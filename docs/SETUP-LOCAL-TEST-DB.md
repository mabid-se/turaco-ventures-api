# Local test database (Windows)

Spec: `docs/specs/M4/M4-09-fast-local-e2e.spec.md`.

## Why a local Postgres

- Each HTTP (e2e) test file empties the database it runs on, so files that run at the same time need their own databases (below).
- Against Neon every query crosses the internet, so a full `npm test` took about 1.5 hours.
- Against a Postgres on this machine it took 6.4 minutes (December 3rd, 2026: 885 unit and 466 HTTP tests, all passing).
- CI already tests against a Postgres 17 on the runner, so local runs now match CI.
- Chosen over Docker (lighter on Windows, no WSL2) and over running only part of the suite. The options weighed are in `docs/specs/M4/m4-09-fast-local-e2e.notes.md`.

## Test groups (M9-13)

- Against a Postgres on this computer, four test files run at the same time, on `turaco_1_test` to `turaco_4_test`.
- The run makes these databases from your `TEST_DATABASE_URL`, and applies new migrations to them. There is nothing to prepare.
- A full HTTP run takes about 5 minutes this way, and about 20 one file at a time (January 1st, 2027: 956 tests).
- The address in this project's `.env` always wins over a Windows setting with the same name, so another project's database is never used.
- To choose the number of groups (1 to 8), in PowerShell: `$env:TEST_GROUPS = '1'; npm run test:e2e`. It stays set until you close the terminal or run `Remove-Item Env:TEST_GROUPS`. With 1, the tests run one file at a time on `turaco_test`.
- On Neon the tests always run one file at a time.
- Start only one HTTP test run at a time: two runs would empty each other's databases.

## What this guide does

This guide installs PostgreSQL 17 (the same version as CI) as a Windows service, creates `turaco_test` and points the tests at it. Do it once; it takes about 15 minutes.

What does **not** change: the development database (`DATABASE_URL`, `DIRECT_URL`) stays on Neon. Only `TEST_DATABASE_URL` moves.

## 1. Install PostgreSQL 17

1. Open <https://www.postgresql.org/download/windows/> and choose **Download the installer** (it is made by EDB).
2. Pick version **17.x** for **Windows x86-64**. Do not take 18: CI uses 17.
3. Run the installer and answer:

| Screen                | Answer                                                                                        |
| --------------------- | --------------------------------------------------------------------------------------------- |
| Installation folder   | keep the default (`C:\Program Files\PostgreSQL\17`)                                           |
| Components            | tick **PostgreSQL Server** and **Command Line Tools**; pgAdmin optional; untick Stack Builder |
| Data directory        | keep the default                                                                              |
| Password (`postgres`) | `postgres` (the same throwaway value as CI; this server only ever holds test data)            |
| Port                  | `5432`                                                                                        |
| Locale                | keep the default                                                                              |

4. Finish. If it offers to launch Stack Builder at the end, untick it.

The server now runs as the Windows service `postgresql-x64-17` and starts with Windows.

Alternative from a terminal (same result, same answers): `winget install PostgreSQL.PostgreSQL.17`.

## 2. Let the terminal find `psql`

`psql` is the Postgres command-line client. The installer does not add it to `PATH`.

1. Press Start, type **environment variables**, open **Edit the system environment variables**, then **Environment Variables…**.
2. Under **User variables**, select `Path`, **Edit…**, **New**, and add `C:\Program Files\PostgreSQL\17\bin`.
3. Close every terminal and VS Code window, then open a new terminal and check:

```powershell
psql --version
# psql (PostgreSQL) 17.x
```

## 3. Check the server is running

```powershell
Get-Service postgresql-x64-17
# Status should be: Running
```

If it says `Stopped`, start it from an **administrator** PowerShell:

```powershell
Start-Service postgresql-x64-17
```

Optional: to save memory when you are not coding, open **Services** (`services.msc`), double-click `postgresql-x64-17` and set **Startup type** to **Manual**. Then start it before you run tests.

## 4. Create the test database

```powershell
psql -U postgres -h 127.0.0.1 -c "CREATE DATABASE turaco_test;"
# Password for user postgres: postgres
# CREATE DATABASE
```

The name must end in `_test`; the test setup refuses any other name.

## 5. Point the tests at it

Open `.env` (only you edit this file) and change only the `TEST_DATABASE_URL` line. Keep the Neon one as a comment so you can switch back:

```
# Local Postgres (M4-09). The Neon one stays below for switching back.
TEST_DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5432/turaco_test"
# TEST_DATABASE_URL="postgresql://USER:PASSWORD@HOST.REGION.aws.neon.tech/turaco_test?sslmode=require"
```

Two details:

- No `?sslmode=require`: a local Postgres has no SSL, and the connection would fail.
- `127.0.0.1` instead of `localhost`: the same as CI, and it avoids Windows trying IPv6 first.

## 6. Create the tables

```powershell
npm run db:migrate:test
# All migrations have been successfully applied.
```

This uses `prisma.test.config.ts`, which only ever reads `TEST_DATABASE_URL`.

## 7. Run the tests

```powershell
npm test
```

Unit tests run first, then every HTTP file. Expect minutes, not hours. The full local gate works too: `npm run ci:local`.

## Day to day

| When                                           | Do                                                                                        |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------- |
| A new migration was added (yours or from main) | nothing: the tests apply it. Only for Neon: `npm run db:migrate:test`                     |
| Tests fail with `ECONNREFUSED`                 | the service is stopped: step 3                                                            |
| You want Neon again for one run                | swap the two `TEST_DATABASE_URL` lines in `.env`                                          |
| The local database is in a strange state       | start fresh (below)                                                                       |
| Postgres is not running and you must push      | the fallback in `AGENTS.md`: unit tests plus the slice's own HTTP files; CI runs the rest |

### Start fresh

This deletes only the local test database. Never run it against Neon.

```powershell
psql -U postgres -h 127.0.0.1 -c "DROP DATABASE turaco_test WITH (FORCE);"
psql -U postgres -h 127.0.0.1 -c "CREATE DATABASE turaco_test;"
npm run db:migrate:test
```

For a group's database, drop it the same way (for example `turaco_2_test`); the next test run makes it again.

### The e2e test seed (M7-10)

`npm run db:seed:e2e` fills a database whose name ends in `_test` with the starter content and six test
accounts, one per role, all with the password in `E2E_SEED_PASSWORD` (emails in
`docs/specs/M7/M7-10-e2e-test-seed.spec.md`). The web's nightly Maestro workflow runs it on a throwaway Postgres.
It reads `DIRECT_URL` (else `DATABASE_URL`) and refuses any other database name, so on your laptop it refuses
the Neon dev database. The HTTP tests empty their databases before each test, so seeding it by hand does not last.

## Troubleshooting

| Message                                                                   | Cause and fix                                                                                   |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `psql : The term 'psql' is not recognized`                                | `PATH` not set or terminal not reopened: step 2                                                 |
| `connect ECONNREFUSED 127.0.0.1:5432` or Prisma `P1001`                   | service stopped: step 3                                                                         |
| `password authentication failed for user "postgres"`                      | the password in `.env` differs from the one chosen at install; fix the URL, or reset it (below) |
| `database "turaco_test" does not exist` or Prisma `P1003`                 | step 4 was skipped                                                                              |
| `The server does not support SSL connections`                             | remove `?sslmode=require` from the local URL                                                    |
| `TEST_DATABASE_URL must point at a database whose name ends with "_test"` | the URL names another database; use `turaco_test`                                               |
| `relation "..." does not exist` in a test                                 | migrations not applied (Neon): step 6                                                           |
| Installer says port 5432 is in use                                        | pick `5433` and use `127.0.0.1:5433` in the URL                                                 |

Reset the `postgres` password (if you chose another one at install and want `postgres`):

```powershell
psql -U postgres -h 127.0.0.1 -c "ALTER USER postgres PASSWORD 'postgres';"
```
