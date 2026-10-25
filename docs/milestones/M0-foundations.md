# M0 - Foundations

| Field              | Value                                                                                                                  |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Repo               | `turaco-api`                                                                                                           |
| Previous milestone | none                                                                                                                   |
| Counterpart        | `turaco-web` milestone M0 (this repo goes first: build the endpoint and export `openapi.json`)                         |
| Standards          | `docs/STANDARDS.md`                                                                                                    |
| Also read          | `docs/reference/project-structure.md`, `docs/reference/environments-and-deployment.md`, `docs/reference/tech-stack.md` |

> Section numbers below refer to `docs/requirements-full.md`; see `docs/milestones/README.md` for the matching files.
> Every task in this milestone starts with an approved spec (`docs/specs/<id>-<slug>.spec.md`), then strict TDD. One spec per slice.

> **Manual setup first.** The owner creates the project and installs dependencies by hand using `docs/SETUP-M0.md`. That covers the manual half of `M0-01`. The agent then verifies it with Prompt 1 in `docs/prompts/README.md` and builds the remaining slices.

## Suggested spec slices

Suggestions only; split or merge as the work shows. Each line becomes one spec.

- `M0-01-scaffold-and-tooling`: NestJS with npm, oxlint limits, Prettier, Vitest, Husky, lint-staged, commitlint (Tests: n/a for config)
- `M0-02-config-and-env-validation`
- `M0-03-prisma-and-test-database`: first migration, seed, protected test database, test helpers
- `M0-04-global-validation-errors-logging`
- `M0-05-swagger-and-openapi-export`: plus CI drift check
- `M0-06-health-endpoint`
- `M0-07-docker-and-deploy-pipeline`
- `M0-08-requirements-alignment-with-web`: docs only; aligns the requirements with the owner's October 24th and 25th, 2026 decisions and the approved web M1 mockups (Tests: n/a)

---

**Goal:** A running, deployed, documented empty API connected to a database.

**Features covered**

- NestJS project (TypeScript strict) set up with **npm** (`package-lock.json`, `.nvmrc`, `engines`), config module and environment validation (app refuses to start if `DATABASE_URL` is missing)
- Quality tooling: oxlint with the limits from section 16.5, Prettier, Vitest + Supertest with a protected test database, Husky, lint-staged, commitlint (section 16.3)
- `docs/STANDARDS.md`, `docs/specs/_TEMPLATE.spec.md`, `AGENTS.md` and the first four skills (section 15)
- Postgres database (Neon) + Prisma set up, first migration, `seed.ts`
- Global validation, exception filter (the single error shape), logging
- Swagger at `/api/docs` and OpenAPI JSON export
- Health endpoint `GET /api/v1/health` (checks the database)
- CORS, helmet (security headers), throttling
- Dockerfile (needed by most free hosts) and a deployment pipeline
- `.env.example` documenting every setting

**Beginner steps**

1. `nest new turaco-api`; add Prisma (`npx prisma init`).
2. Create a Neon project; paste its connection string into `.env`.
3. Add a first tiny model, migrate, and confirm it appears in Prisma Studio.
4. Add `/health`; deploy; open the live health URL.

**Acceptance criteria**

- Live health URL returns OK
- Swagger page loads in production
- A migration can be applied to a fresh database with one command
- A deliberately bad commit (type error, lint error, failing test) is blocked by the hooks
- The test setup refuses to run against a database whose name does not end in `_test`
- CI runs lint, format check, typecheck, unit and HTTP tests, migration from an empty database, and the `openapi.json` drift check
