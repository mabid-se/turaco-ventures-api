# M0-01 Scaffold and tooling

Status: implemented
Approved: October 19th, 2026
Repo: api
Related spec: none (web counterpart: its own M0-01 scaffold spec)
Plan: docs/specs/M0/M0-01-scaffold-and-tooling.plan.md

## Goal

Create the NestJS project in this repo (npm, strict TypeScript, ESM) with the quality tooling from `docs/SETUP-M0.md`: oxlint limits, Prettier, Vitest, Husky, lint-staged, commitlint, a Prisma 7 setup connected to the dev database, and a working `openapi:export`. The owner and later M0 slices get a verified base where bad code and bad commits are blocked.

## Non-goals

- No config module or env validation (M0-02), no `PrismaService`, models, migrations, seed or test-database guard (M0-03).
- No global pipes, error filter, logging, CORS, helmet or throttling (M0-04).
- No Swagger UI route and no CI drift check (M0-05), no health endpoint (M0-06), no Dockerfile, CI or deploy (M0-07).
- No Better Auth, PDF, storage, email or logger packages.
- No change to the existing `docs/` content except `docs/PROGRESS.md`.

## Acceptance criteria

- AC-1 Given a clean checkout, when `npm ci` runs, then it succeeds, `package-lock.json` is the only lockfile, and `package.json` has `engines` (node >=22) and `.nvmrc` exists.
- AC-2 Given the scaffold is complete, when `npm run format:check`, `npm run lint`, `npm run typecheck` and `npm test` run, then all exit with code 0.
- AC-3 Given `npm run start:dev` is running, when `GET http://localhost:4000` is requested, then the response body is `Hello World!`.
- AC-4 Given no database connection, when `npm run openapi:export` runs, then it exits 0 and writes a valid `openapi.json` in the project root.
- AC-5 Given a staged file `src/bad.ts` containing `console.log(1 as any)`, when `git commit -m "feat: bad"` runs, then the pre-commit hook fails and reports `no-console` and `no-explicit-any`.
- AC-6 Given valid staged changes, when `git commit -m "added stuff"` runs, then the commit-msg hook fails with `type may not be empty`.
- AC-7 Given valid staged changes, when `git commit -m "chore(setup): add project scaffold and tooling"` runs, then the commit succeeds without `--no-verify`.
- AC-8 Given a `.env` with `DIRECT_URL` pointing to the Neon `turaco_dev` database, when `npx prisma migrate status` runs, then it connects and reports that no migrations exist yet.
- AC-9 Given the repo, then `.env` and `src/generated` are git-ignored, `.env.example` lists `PORT`, `DATABASE_URL`, `DIRECT_URL` and `TEST_DATABASE_URL` with placeholders only, and `.husky/pre-push` runs `npm run test:unit`.
- AC-10 Given the repo, then `AGENTS.md`, `.agents/skills/write-spec/SKILL.md`, `docs/STANDARDS.md`, `docs/specs/_TEMPLATE.spec.md`, `docs/milestones/M0-foundations.md`, `docs/prompts/README.md` and the folder skeleton (`src/common`, `src/config`, `src/prisma`, `src/auth`, `src/public`, `prisma`, `test/helpers`, `test/factories`) exist.

## Affected modules

- New at repo root: `package.json`, `package-lock.json`, `.nvmrc`, `tsconfig*.json`, `nest-cli.json`, `vitest.config.ts`, `vitest.config.e2e.ts`, `oxlint.json`, `.prettierrc`, `.gitignore`, `commitlint.config.mjs`, `.lintstagedrc.json`, `.husky/*`, `prisma.config.ts`, `.env.example`, `README.md`, `openapi.json`.
- `src/main.ts` (port 4000), `src/app.module.ts`, `src/app.controller.ts` and `src/app.service.ts` (scaffold defaults).
- New: `src/common/swagger.ts`, `src/tools/export-openapi.ts`, `prisma/schema.prisma` (generator and datasource only, no models), folder skeleton.
- `test/app.e2e-spec.ts` (remove the `supertest/types` import).
- `docs/PROGRESS.md` (updated at the end). No Nest feature modules, no Prisma models.

## API contract

Not applicable: no new endpoints. Only the scaffold's `GET /` ("Hello World!") exists and is replaced by the health endpoint in M0-06. `openapi.json` is generated and committed (it contains only that one route).

## Data and transaction behavior

Not applicable: no tables, migrations or transactions. `prisma/schema.prisma` has the generator and datasource blocks only; `prisma migrate status` is read-only. The Neon `dev` branch with `turaco_dev` and `turaco_test` databases is created by the owner. Production (the default Neon branch) is never used.

## Authorization behavior

Not applicable: no guarded routes yet and no roles exist before M2. The only route is the scaffold's public `GET /`.

## Error behavior

Not applicable: no error shape yet (M0-04). Tooling failures are the expected "errors" here: oxlint rule violations, TypeScript errors and commitlint messages are shown in the terminal and block the commit.

## Observability behavior

Not applicable: no logging yet (M0-04). Rule: secrets (`.env`, connection strings) are never printed, pasted into the spec or committed. Test evidence masks credentials.

## Assumptions

- The project lives in this repo's root folder (`turaco-ventures-api`); the npm package name is `turaco-api`.
- Dependencies are exactly those listed in section 3 of `docs/SETUP-M0.md`; the owner's approval of this spec counts as the approval to add them.
- Prisma stays on version 7, as the guide says (Prisma 8 is not used).
- `npm` is 11.x here (guide mentions 10.9 and 12); the "install scripts blocked" step applies only if npm blocks them.
- Files are committed with LF line endings so Prettier checks pass on Windows.

## Decisions (from the owner, October 19th, 2026)

- `AGENTS.md` is restored and stays.
- `.claude/` is ignored as local tool settings. Keep the 12 project-maintained skills in `.agents/skills/` tracked; ignore the 10 imported generic Prisma skill directories by exact path. Do not ignore `.agents/` as a whole.
- The Neon `dev` branch with `turaco_dev` and `turaco_test` exists, and the owner has created `.env` by hand. The agent never prints its values.
- A `.gitattributes` with `* text=auto eol=lf` is added (the machine has `core.autocrlf=true`, which would break Prettier checks).
- The scaffold is generated in a temporary folder and copied into the repo root.

## Test evidence

Tests: n/a (configuration, dependency changes and generated code). The checks below are the verification, run on October 19th, 2026 (Node 24.13.1, npm 11.8.0). Connection strings are never shown.

| AC    | Result     | Evidence                                                                                                                                                                                                                                            |
| ----- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-1  | pass       | `npm ci` exit 0; only `package-lock.json` exists; `.nvmrc` = `24`; `engines.node` = `>=22`                                                                                                                                                          |
| AC-2  | pass       | `format:check` "All matched files use Prettier code style!"; `lint` and `typecheck` exit 0 with no output; `npm test`: unit 1 passed, e2e 1 passed                                                                                                  |
| AC-3  | pass       | `npm run start:dev`, then `GET http://localhost:4000` returned `Hello World!`                                                                                                                                                                       |
| AC-4  | pass       | `DATABASE_URL` unset in the shell; `npm run openapi:export` exit 0; `openapi.json` is valid JSON (`openapi: 3.0.0`, one path `/api/v1`)                                                                                                             |
| AC-5  | pass       | Pre-commit failed on `src/bad.ts:1:1 no-console` and `src/bad.ts:1:18 no-explicit-any`; `husky - pre-commit script failed (code 1)`. File deleted and unstaged                                                                                      |
| AC-6  | pass       | `git commit -m "added stuff"` failed: `subject may not be empty [subject-empty]`, `type may not be empty [type-empty]`; `husky - commit-msg script failed (code 1)`                                                                                 |
| AC-7  | see commit | The commit `chore(setup): add project scaffold and tooling` passes the hooks without `--no-verify` (it is the commit that contains this file)                                                                                                       |
| AC-8  | pass       | `npx prisma migrate status` connected to `turaco_dev`; it reports `The current database is not managed by Prisma Migrate` and `No migration found in prisma/migrations`. Exit code 1 is Prisma's expected result before the first migration exists. |
| AC-9  | pass       | `git check-ignore` matches `.env`, `src/generated` and `.claude/`; `.env.example` has the four keys with placeholders only; `.husky/pre-push` = `npm run test:unit`                                                                                 |
| AC-10 | pass       | `Test-Path` is True for `AGENTS.md`, the `write-spec` skill, `docs/STANDARDS.md`, the spec template, the M0 milestone file, the prompts file and all eight skeleton folders                                                                         |

### Configuration fixes and side effects

1. Added `.gitattributes` (`* text=auto eol=lf`) and `.claude/` to `.gitignore` (owner decisions).
2. Scaffold generated in a temp folder and copied without `node_modules`; `package.json` scripts and `engines` replaced as in the guide.
3. `npx prisma init` also created `prisma7.config.ts`, `.windsurf/` and `skills-lock.json` (it installs Prisma agent skills). These were deleted; `prisma.config.ts` was written by hand as in the guide. It left the existing `.env` unchanged.
4. `npm audit` reports 5 issues (2 low, 1 moderate, 2 high), all dev-only through `@nestjs/mau` from the Nest scaffold. `npm audit --omit=dev` reports 0. Not fixed here (CI audit policy belongs to M0-07).
5. `npm` warns `EBADENGINE`: Nest CLI's Angular packages want Node `^22.22.3 || ^24.15.0`; this machine has 24.13.1. Everything works, but updating Node is recommended.
6. Vitest prints a notice about `vite-tsconfig-paths` (harmless, from the scaffold).
