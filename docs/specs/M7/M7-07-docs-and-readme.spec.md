# M7-07 Docs and README

Status: implemented
Approved: December 12th, 2026 (owner, in chat: "approved, mark all four specs approved").
Repo: api
Related spec: web `M7-07-docs-and-readme` (the web's own README); `M7-02` and `M7-04` runbooks
Drafted: December 12th, 2026. Owner's answers the same day: Q1 A, Q2 A, Q3 A, Q4 A ("keep the suggestions"). Notes: `m7-07-docs-and-readme.notes.md`.
Implemented: December 13th, 2026 (branch `M7-07-DocsReadme`).

## Goal

A developer (or the owner on a new laptop) can set up, run, test, export the OpenAPI spec, deploy and restore the API
from the README and the guides alone, and every command, variable and path those docs name really exists.

## Non-goals

- Rewriting specs, notes, milestones or PROGRESS: they are history and stay as written.
- The web repo's README (web `M7-07`).
- New features, new packages, or changing any endpoint (Q3).

## Acceptance criteria

- AC-1 Given a fresh clone, Node 22 or newer and a local Postgres, when someone follows "Run it locally", then
  `npm run start:dev` starts and `GET http://localhost:4000/api/v1/health` answers `200` (corrected while building:
  the API listens on 4000; 3000 is the website).
- AC-2 Given `package.json`, when the guard test reads the README's scripts table, then every script is listed once
  with its purpose, and the table names no script that does not exist.
- AC-3 Given the living docs (Scanned docs), when the guard test finds `npm run <name>`, then `<name>` is a script.
- AC-4 Given the config's list of variables, when the guard test reads it, then each one is in `.env.example` and in
  `docs/reference/deployment-runbook.md`, and those two name no variable the config does not read.
- AC-5 Given `README.md` and `docs/README.md`, when the guard test checks each backticked repo path, then it exists, except paths inside a root folder `.gitignore` lists as `/name/` (made by a script, such as `data/geoip/`, so absent in CI).
- AC-6 Given the README's "Deploy and restore" section, then it links the runbook's first deploy steps, the backup
  and restore guide, the Sentry and `turaco_app` setup, and says what to do when a deploy fails (roll back on Render).
- AC-7 Given `docs/README.md`, then it gives a newcomer's reading order (README, AGENTS, STANDARDS, milestones,
  specs, PROGRESS) and one "Owner guides" table (deploy, backups, Sentry, app database user, Gmail, OAuth, storage,
  Turnstile, local test database, e2e seed).
- AC-8 Given `docs/reference/project-structure.md`, then its tree matches `src/` today (for example `audit/`,
  `monitoring/`, `tools/`, `notifications/` once M7-06 lands) and its variables line points to `.env.example`.

## README outline

| Section             | Content                                                                              |
| ------------------- | ------------------------------------------------------------------------------------ |
| What this is        | Two lines: the REST API for the site; the web is the separate `turaco-ventures` repo |
| Requirements        | Node 22 or newer, npm only, Postgres 17 for the HTTP tests                           |
| Run it locally      | Clone, `npm install`, `.env`, migrate, seed, `npm run start:dev` (AC-1)              |
| Scripts             | One table, every script (AC-2)                                                       |
| Tests and checks    | Unit, HTTP, coverage floors, `ci:local`; what the git hooks and CI run               |
| OpenAPI for the web | Swagger at `/api/docs` (not in production), `openapi:export`, the web's sync step    |
| Deploy and restore  | AC-6                                                                                 |
| Project map         | Links to `project-structure.md`, `AGENTS.md`, `docs/README.md`                       |

## Scanned docs (AC-3)

`README.md`, `AGENTS.md`, `docs/README.md`, `docs/STANDARDS.md`, `docs/SETUP-LOCAL-TEST-DB.md`, `docs/reference/`,
`.agents/skills/` (project skills only). Not scanned (history): `docs/specs/`, `docs/milestones/`, `docs/PROGRESS.md`,
`docs/prompts/`, `docs/requirements-full.md`, `docs/SETUP-M0.md` (Q2).

## Affected modules

- `README.md`, `docs/README.md`, `docs/reference/project-structure.md`, `docs/reference/deployment-runbook.md`
  (variables list only), `.env.example` (comments only), `docs/SETUP-M0.md` (one history line, Q2).
- New guard test under `test/` (no app code).

## API contract

Not applicable: no endpoint changes; `openapi.json` stays the same.

## Data and transaction behavior

Not applicable: docs and one test; no database change.

## Authorization behavior

Not applicable: no route changes.

## Error behavior

- The guard test fails with the file and the missing script, variable or path, for example
  "README.md names `npm run db:reset`, which is not a script".

## Observability behavior

Not applicable: no runtime change.

## Decisions (owner, December 12th, 2026)

- Q1 A: the README is for a developer; the owner guides are listed in `docs/README.md` (AC-7).
- Q2 A: `docs/SETUP-M0.md` stays, with one line on top saying it is M0 history and pointing to the README.
- Q3 A: Swagger summaries stay as they are; no descriptions added, `openapi.json` unchanged.
- Q4 A: a guard test (AC-2 to AC-5) keeps the docs from drifting, as in the web.

## Test evidence

Plan:

| AC                 | Level  | File                            | Test                                        |
| ------------------ | ------ | ------------------------------- | ------------------------------------------- |
| AC-2               | Unit   | `test/docs-consistency.spec.ts` | README scripts table matches `package.json` |
| AC-3               | Unit   | `test/docs-consistency.spec.ts` | every `npm run` in scanned docs exists      |
| AC-4               | Unit   | `test/docs-consistency.spec.ts` | config variables match example and runbook  |
| AC-5               | Unit   | `test/docs-consistency.spec.ts` | backticked paths exist                      |
| AC-1, AC-6 to AC-8 | Manual | owner's fresh-clone run         | follow the README on a clean folder         |

Results (December 13th, 2026):

- Red: `npx vitest run test/docs-consistency.spec.ts`: 2 failed, 4 passed. AC-2 failed with 22 "README.md does not
  list the script" lines; AC-4 failed with 27 "deployment-runbook.md does not list" lines. After the README was
  written, AC-5 also caught a bare `.ts` in it.
- Green: the same file 6 passed. Full run: unit 1262 passed (93 files), HTTP 793 passed (76 files); lint, format
  and typecheck clean; `openapi.json` unchanged.

## Revision 1 (December 13th, 2026, owner, Prompt C)

Runbook section 2 said `render.yaml` does not list the sign-in variables; it has since `M0-12`. The Blueprint table now
lists the secrets `render.yaml` asks for, including the sign-in, storage and Sentry ones, and `BETTER_AUTH_URL` joins the
values `render.yaml` sets itself. Tests: n/a (docs only).
