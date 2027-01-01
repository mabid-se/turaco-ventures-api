# Backups and restore (M7-02)

Spec: `docs/specs/M7/M7-02-backups-and-restore-test.spec.md`. Workflow:
`.github/workflows/backup.yml`.

## What runs, and when

Every night at 02:00 Pakistan time (21:00 UTC) GitHub Actions:

1. counts the rows of every production table, then dumps the whole database
   (`turaco-prod-2026-12-07T2100Z.dump`, named by its UTC time);
2. uploads the dump to the private R2 bucket `turaco-backups`;
3. restores it into an empty Postgres 17 inside the job, checks that every
   migration is applied and that no table lost rows;
4. only then deletes old dumps. It keeps the newest 14, plus the first dump of
   each of the last 12 months.

A failed step stops the run: nothing is deleted, and GitHub emails you. The
run history (GitHub → **Actions** → **backup**) is the backup log.

Run it by hand any time, for example before a risky migration:
GitHub → **Actions** → **backup** → **Run workflow** (branch `main`).

## One-time setup

### 1. A read-only database user (Neon)

Neon → production project → **SQL Editor**, on the production database. Use
the role that owns the tables (the user in production's `DIRECT_URL`, often
`neondb_owner`) and your database name (often `neondb`). Choose a long random
password (a password manager can make one):

```sql
CREATE ROLE backup_reader WITH LOGIN PASSWORD '<long random password>';
GRANT CONNECT ON DATABASE neondb TO backup_reader;
GRANT USAGE ON SCHEMA public TO backup_reader;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO backup_reader;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO backup_reader;
-- Tables added by later migrations are readable too:
ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public
  GRANT SELECT ON TABLES TO backup_reader;
ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public
  GRANT SELECT ON SEQUENCES TO backup_reader;
```

Build its connection string from production's **direct** one (no `-pooler`
in the host), with `backup_reader` and its password as the user. This user can
read but never change data.

### 2. A private R2 bucket

1. Cloudflare → **R2** → **Create bucket** → name `turaco-backups`. Leave
   public access **off** (no r2.dev address, no custom domain).
2. R2 → **Manage API tokens** → **Create API token**: permission **Object Read
   & Write**, **Apply to specific buckets only** → `turaco-backups`.
3. Copy the **Access Key ID**, the **Secret Access Key** (shown once) and the
   S3 endpoint `https://<account id>.r2.cloudflarestorage.com`.

The dumps hold customer contacts and password hashes: never make this bucket
public and never reuse this token elsewhere.

### 3. GitHub secrets

GitHub → repo **Settings** → **Secrets and variables** → **Actions** → **New
repository secret**, five times:

| Secret                             | Value                                           |
| ---------------------------------- | ----------------------------------------------- |
| `BACKUP_DATABASE_URL`              | the `backup_reader` connection string           |
| `BACKUP_STORAGE_ENDPOINT`          | `https://<account id>.r2.cloudflarestorage.com` |
| `BACKUP_STORAGE_BUCKET`            | `turaco-backups`                                |
| `BACKUP_STORAGE_ACCESS_KEY_ID`     | the token's access key id                       |
| `BACKUP_STORAGE_SECRET_ACCESS_KEY` | the token's secret access key                   |

### 4. First run

After the merge to `main`, press **Run workflow** once. A good run ends with
`Row check passed for <n> tables` and `Kept 1 files, deleted 0`, and the dump
appears in the bucket.

GitHub emails failed scheduled runs to the person who last changed the
schedule line in `backup.yml`. Check that the email arrives once (for example
by running the workflow before the secrets are set).

## Which way to restore

| Situation                        | Use                                                              |
| -------------------------------- | ---------------------------------------------------------------- |
| A mistake noticed within 6 hours | Neon instant restore (below)                                     |
| Older, or Neon itself is lost    | a dump from R2 (below)                                           |
| One record needs its old values  | a dump, restored to a new database, then copy the values by hand |

### Neon instant restore (last 6 hours, free plan)

Neon → production project → **Backup & Restore** (or **Branches** → production
→ **Restore**) → pick a time before the mistake. Everything after that time is
replaced, including good changes; Neon keeps the replaced state as a backup
branch for a while. Render needs no change.

### Restore a dump into a new database

This is also the restore drill (do it once before launch, then once a year).
It needs PostgreSQL 17 on your laptop (`docs/SETUP-LOCAL-TEST-DB.md`).

1. Cloudflare → R2 → `turaco-backups` → download the dump you want.
2. Neon → production project → **Databases** → **New database**, for example
   `restore_drill`, owned by the same role as production. Copy its **direct**
   connection string.
3. In PowerShell, in the API folder (the string is typed at a hidden prompt and
   never stored):

   ```powershell
   $secret = Read-Host 'Direct connection string of the new database' -AsSecureString
   $env:DIRECT_URL = [System.Net.NetworkCredential]::new('', $secret).Password
   pg_restore --no-owner --no-privileges --exit-on-error --dbname="$env:DIRECT_URL" .\turaco-prod-2026-12-07T2100Z.dump
   npx prisma migrate status
   ```

   Expected: `pg_restore` prints nothing, then `Database schema is up to date!`.

4. Drill only: start the API against it (`$env:DATABASE_URL = $env:DIRECT_URL`,
   then `npm run start:dev`), open `http://localhost:4000/api/v1/health` and a
   public list, and sign in as staff. Then delete the `restore_drill` database,
   run `Remove-Item Env:DIRECT_URL, Env:DATABASE_URL`, delete the downloaded
   file, and tick "Backups run automatically and a restore has been tested" in
   `docs/reference/security-checklist.md` with the date.
5. Real recovery: point Render's `DATABASE_URL` (pooled) and `DIRECT_URL`
   (direct) at the restored database (Render → service → **Environment**; saving
   redeploys). Changes made after the dump's time are not in it.

Delete every downloaded dump from your laptop when you are done: it holds
customer data.
