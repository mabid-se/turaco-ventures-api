# turaco-api

The REST API for Turaco Ventures, a domestic tourism company in Pakistan: content, leads, quotations,
bookings, trip expenses and payments. Built with NestJS, Prisma and PostgreSQL (Neon). The website is the
separate `turaco-ventures` repo (Next.js); it talks only to this API.

## Requirements

- Node 22 or newer (`.nvmrc` says 24) and npm. Never pnpm or yarn.
- A PostgreSQL database for development (a free Neon project, or any Postgres).
- PostgreSQL 17 on this machine for the HTTP tests: `docs/SETUP-LOCAL-TEST-DB.md` (Windows, about 15 minutes).

## Run it locally

1. Clone the repo and run `npm install` (this also installs the git hooks).
2. Copy `.env.example` to `.env`. In development only these need values:
   - `DATABASE_URL` and `DIRECT_URL`: your development database (Neon gives a pooled and a direct one; for a
     local Postgres use the same address twice).
   - `BETTER_AUTH_SECRET`: run `openssl rand -base64 32` once and paste the result.
   - `CORS_ORIGINS`: keep `http://localhost:3000` (the website's dev server).

   Everything else may stay empty: email, Google and Facebook sign-in, photo uploads and error reports switch
   off in development. Each variable is explained in `.env.example`.

3. Create the Prisma client and the tables: `npx prisma generate`, then `npx prisma migrate deploy`.
4. Optional demo data: `npm run db:seed` (idempotent; the first super admin needs the `SEED_SUPER_ADMIN_*`
   variables, see `docs/reference/seed-guide.md`).
5. Start the API: `npm run start:dev`. Then open <http://localhost:4000/api/v1/health> (answers `200` with
   `"database": "up"`) and the Swagger UI at <http://localhost:4000/api/docs>.

Optional: `npm run build` then `npm run geoip:download` fetches the free DB-IP file into `data/geoip/`, so the
visitor log saves a city and country. Without it visits save without a location.

## Scripts

| Script                 | What it does                                                                                                     |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `build`                | Compiles `src/` into `dist/`                                                                                     |
| `start`                | Starts the API once, without watching files                                                                      |
| `start:dev`            | Starts the API and restarts it on every save (use this while developing)                                         |
| `start:prod`           | Starts the compiled API from `dist/` (run `build` first; Render starts the same file)                            |
| `lint`                 | oxlint over `src/` and `test/`; warnings fail                                                                    |
| `format`               | Prettier formats every TypeScript file in `src/` and `test/`                                                     |
| `format:check`         | Prettier checks the formatting without changing files                                                            |
| `typecheck`            | TypeScript check with no output files                                                                            |
| `test`                 | Unit tests, then the HTTP tests                                                                                  |
| `test:unit`            | Unit tests only (`*.spec.ts`); no database needed                                                                |
| `test:e2e`             | HTTP tests only (`test/*.e2e-spec.ts`) against the `_test` database; add file names to run just those            |
| `test:coverage`        | Unit and HTTP tests with coverage, merged into one report, then `coverage:check`                                 |
| `coverage:check`       | Fails when a `*.logic.ts` file is under 90% or the whole app under 80% (used by `test:coverage`)                 |
| `ci:local`             | The full gate before pushing: lint, format check, typecheck, all tests, OpenAPI drift check                      |
| `openapi:export`       | Writes `openapi.json` from the controllers' Swagger decorators                                                   |
| `openapi:check`        | Exports again and fails if `openapi.json` changed (you forgot to export and commit it)                           |
| `backup`               | The nightly database backup, run by `.github/workflows/backup.yml` (needs `build` first)                         |
| `geoip:download`       | Downloads this month's DB-IP City Lite file into `data/geoip/` (needs `build` first)                             |
| `image-program`        | Adds the photo program for this computer to a production install (needs `build` first)                           |
| `prune:production`     | End of Render's build: removes dev and optional packages, keeps the photo program. Not for your computer         |
| `check:production`     | CI: a production install can prepare photos and has no test tools                                                |
| `db:migrate:test`      | Applies every migration to the `_test` database in `TEST_DATABASE_URL`                                           |
| `db:seed`              | Settings, demo content and the first super admin; safe to run twice                                              |
| `db:seed:e2e`          | Six test accounts for the website's end-to-end tests; refuses any database not ending in `_test`                 |
| `db:convert-rich-text` | Once per database (spec M7-11): turns old Markdown descriptions into HTML; a second run changes nothing          |
| `receipts:move`        | Once (spec M9-09): counts the old receipts in the public bucket; with `-- --apply` moves them to the private one |
| `prepare`              | Runs by itself after `npm install` and installs the git hooks (Husky)                                            |

Database commands go through `npx prisma`: `npx prisma migrate dev --name <short_name>` makes a migration,
`npx prisma studio` opens a data browser.

## Tests and checks

- Unit tests (`npm run test:unit`) sit next to the code they test, for example `src/quotations/pricing.spec.ts`.
- HTTP tests (`npm run test:e2e`) live in `test/` and call the real app against a real Postgres. They refuse
  to run unless `TEST_DATABASE_URL` names a database ending in `_test`. Set it up once with
  `docs/SETUP-LOCAL-TEST-DB.md`, then just run them: four files run at once, each on
  its own database (`turaco_1_test` to `turaco_4_test`), created and migrated by the run itself (spec M9-13).
  `TEST_GROUPS=1` runs one file at a time.
- Coverage floors: 90% for each `*.logic.ts` file and 80% overall (`npm run test:coverage`).
- `npm run ci:local` runs what CI runs, so a green local run means a green pull request.
- Git hooks: each commit formats and lints the staged files and runs their related tests, and the message must
  follow Conventional Commits (`feat(hotels): add admin endpoints`). Each push runs the typecheck, the unit
  tests and the OpenAPI drift check. Never skip them with `--no-verify`.
- CI (`.github/workflows/ci.yml`) runs lint, format check, typecheck, unit tests, every migration on an empty
  Postgres 17, the HTTP tests with coverage, the OpenAPI drift check and a production dependency audit.

## OpenAPI for the web

- Outside production, Swagger UI is at `/api/docs` and the raw document at `/api/docs-json`. In production
  both answer `404`.
- After any endpoint change run `npm run openapi:export` and commit `openapi.json` with the change.
- In the web repo (`turaco-ventures`), run `npm run api:sync` then `npm run api:generate` to copy the file and rebuild the typed client.

## Deploy and restore

- Deploys are automatic: a merge into `main` runs CI, then Render builds, migrates and starts the new version.
  How a release works and the first deploy, step by step: `docs/reference/deployment-runbook.md` ("How a
  release works" and "One-time setup").
- When a deploy fails, the previous version keeps serving. To undo a deploy that went out, roll back on
  Render (service, then **Events**, then **Rollback** on an earlier deploy): the runbook's "Rollback" section.
- Backups and restore (nightly dump, Neon instant restore, the restore drill):
  `docs/reference/backup-and-restore.md`.
- Error reports in Sentry: runbook section 5. The app's own database user `turaco_app`: runbook section 6.

## Project map

- `docs/reference/project-structure.md`: what each folder in `src/` holds.
- `AGENTS.md`: the code rules (also what the coding agent reads first).
- `docs/README.md`: where to read next, and the owner guides (Gmail, sign-in, storage, Turnstile and more).
