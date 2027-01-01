# M7-02 Backups and restore test

Status: implemented
Repo: api
Related spec: none (no web counterpart); research in `docs/specs/M7/m7-02-backups-and-restore-test.notes.md`
Drafted: December 6th, 2026
Approved: December 6th, 2026 (owner)
Implemented: December 6th, 2026 (first real run and the AC-8 drill wait for the merge)

## Goal

The production database is copied to a private store every night, and every copy is restored into an empty database and checked. A short runbook lets the owner bring the data back after a mistake or an outage.

## Non-goals

- No API endpoint and no admin page for backups.
- No backup of uploaded files in Cloudflare R2 (images, receipt photos); R2 keeps them itself. Later slice if asked.
- No automatic restore into production; a restore is always a person's decision.
- No change to Neon's own 6-hour instant restore; the runbook just explains when to use it.

## Acceptance criteria

AC-1 Nightly backup
Given the schedule (02:00 Pakistan time)
When the backup job runs
Then a full dump of production is saved in the private backup store (Q1), named by its UTC time, for example `turaco-prod-2026-12-07T2100Z.dump`.

AC-2 Backup on demand
Given the owner is about to apply a risky migration
When they press "Run workflow" on the backup job in GitHub
Then it does the same as AC-1 at once.

AC-3 Restore test on every run
Given a new dump
When the job restores it into a fresh, empty Postgres 17 database
Then the restore finishes without errors and Prisma reports every migration as applied.

AC-4 Row check
Given production had 120 payments just before the dump
When the restored copy is checked
Then each business table has at least as many rows as before; a missing table or fewer rows fails the run (nothing is hard deleted, decision 38).

AC-5 Keep policy
Given dumps from the last 40 days
When a run succeeds
Then the newest 14 dumps and the first dump of each of the last 12 months are kept (Q2); older ones are deleted.

AC-6 Failure is loud and safe
Given the dump, upload, restore or row check fails
When the run ends
Then it is marked failed, GitHub emails the owner, and nothing is deleted.

AC-7 Least access
Given the job's secrets
When it runs
Then it reads production through a read-only database user and writes only to the backup store; logs show no connection string and no row data.

AC-8 Restore drill
Given the runbook
When the owner restores a chosen dump into a new Neon database, by hand, once before launch
Then the API runs against it, and the date is ticked in the security checklist.

## Affected modules

- New `.github/workflows/backup.yml` (scheduled and manual; separate from `ci.yml`).
- New `src/tools/backup/`: `backup.logic.ts` (pure: file names, keep policy, row comparison), upload-and-prune and row-check scripts.
- `package.json`: scripts to run the two tools. No new dependency (`@aws-sdk/client-s3` is already used for R2).
- Docs: new `docs/reference/backup-and-restore.md`; links from `deployment-runbook.md` (Rollback), `security-checklist.md`, `open-items.md` (Neon line), `.env.example` (backup variables, commented).

## API contract

Not applicable: no endpoint changes; `openapi.json` stays the same.

## Data and transaction behavior

- No schema change and no migration.
- The dump is one consistent snapshot of the whole database, taken by Postgres' standard dump tool.
- Production is only read. Writes go to the backup store and to the throwaway database inside the job, which is gone when the job ends.
- Row check compares against counts read from production just before the dump. Tables whose rows can legitimately go away only need to exist: auth sessions, verification codes and linked accounts, and the lists an edit replaces (quotation items, trip days and stops, inclusions, trip destinations).

## Authorization behavior

- No app roles involved; nothing in `permissions.ts` changes.
- Who can run or change the job: people with write access to the GitHub repo (today, the owner).
- Secrets live only in GitHub Actions secrets: a read-only Neon user, and an R2 token limited to the backup bucket (AC-7).
- Dumps contain customer contacts and password hashes, so the store is private: no public link, ever.

## Error behavior

| Case                                | Result                                             |
| ----------------------------------- | -------------------------------------------------- |
| Production asleep or unreachable    | Job retries once, then fails (AC-6)                |
| Restore error or migrations missing | Run fails; the dump stays stored for inspection    |
| Row check finds fewer rows          | Run fails; message names the table and both counts |
| Upload or delete in the store fails | Run fails; nothing else is deleted                 |

## Observability behavior

- Each run logs: dump size, file name, tables checked, rows per table (numbers only), files kept and deleted.
- Never logged: connection strings, keys, row contents.
- Failed scheduled runs email the owner (GitHub's default). The run history in GitHub Actions is the backup log.

## Assumptions

- Neon production runs Postgres 17 (as CI); the job uses the matching dump tool.
- A nightly run takes about 3 minutes, about 90 of GitHub's free 2,000 minutes a month.
- Scheduled jobs only run from `main`, so the first real run happens after the merge (rollout below).

## Migration and rollout notes

1. Owner creates the read-only Neon user and the private R2 bucket and token (runbook steps), and adds the GitHub secrets.
2. After the merge, press "Run workflow" once and check AC-1, AC-3, AC-4 in the run.
3. Do the AC-8 drill and tick the checklist.

## Decisions (owner, December 6th, 2026)

- Q1 A: dumps go to a private R2 bucket `turaco-backups`, separate from the images bucket.
- Q2 A: keep the newest 14 nightly dumps plus the first of each of the last 12 months (AC-5).
- Q3 A: no passphrase; the bucket is private and R2 encrypts stored files.

## Implementation notes

- Steps live in `src/tools/backup/` and run as `npm run backup -- <step>`: `name`, `count`, `upload`, `check`, `prune`. The dump and restore use the `postgres:17-alpine` image, so their version always matches Neon's.
- Order in the job: count, dump, upload, restore, migration check, row check, prune. A dump that fails its checks stays in the bucket for inspection (Error behavior).
- Dry run on the local test database (December 6th, 2026): dump, restore, `Database schema is up to date!`, row check passed for 41 tables; an empty database failed both checks.
- `/backup/` and `/counts.json` are git-ignored, so a local run can never commit customer data.

## Test evidence

Red (tests before the code): unit `backup.logic.spec.ts` and HTTP `backup-row-check.e2e-spec.ts` failed (`backup.logic.js` missing). The R2 helper test (`backup-storage.spec.ts`, R2 calls intercepted) was added after the helper.

Green: full local run, unit 77 files, 1037 tests; HTTP 64 files, 613 of 613. Lint, format check and typecheck clean; `openapi:check` shows no change.

| AC         | Level  | File                                      | Test name                                      |
| ---------- | ------ | ----------------------------------------- | ---------------------------------------------- |
| AC-1       | unit   | `src/tools/backup/backup.logic.spec.ts`   | `file name from UTC time`                      |
| AC-1       | unit   | `src/tools/backup/backup-storage.spec.ts` | `uploads a dump under its own name`            |
| AC-4       | unit   | `src/tools/backup/backup.logic.spec.ts`   | `fewer rows or missing table fails`            |
| AC-4       | e2e    | `test/backup-row-check.e2e-spec.ts`       | `test database checked against its counts`     |
| AC-5       | unit   | `src/tools/backup/backup.logic.spec.ts`   | `keeps 14 newest and first of each month`      |
| AC-6       | unit   | `src/tools/backup/backup.logic.spec.ts`   | `nothing deleted when the new dump is missing` |
| AC-7       | unit   | `src/tools/backup/backup.logic.spec.ts`   | `names the missing settings, never a value`    |
| AC-2, AC-3 | manual | first workflow run after merge            | run link and log summary                       |
| AC-8       | manual | `docs/reference/backup-and-restore.md`    | drill date in the security checklist           |
