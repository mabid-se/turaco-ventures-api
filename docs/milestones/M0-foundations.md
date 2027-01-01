# M0 - Foundations

| Field              | Value                                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------------------------- |
| Repo               | `turaco-api`                                                                                                  |
| State              | Built and live                                                                                                |
| Previous milestone | none                                                                                                          |
| Counterpart        | `turaco-web` milestone M0 (this repo goes first: build the endpoint and export `openapi.json`)                |
| Standards          | `docs/STANDARDS.md`                                                                                           |
| Also read          | `docs/reference/project-structure.md`, `docs/reference/deployment-runbook.md`, `docs/reference/tech-stack.md` |

> Section numbers below are explained in `docs/milestones/README.md`.
> Every task in this milestone starts with an approved spec (`docs/specs/<milestone>/<id>-<slug>.spec.md`), then strict TDD. One spec per slice.

## Slices

All built and merged. Open hand checks are in `docs/PROGRESS.md`.

- [M0-01](../specs/M0/M0-01-scaffold-and-tooling.spec.md): Scaffold and tooling
- [M0-02](../specs/M0/M0-02-config-and-env-validation.spec.md): Config and env validation
- [M0-03](../specs/M0/M0-03-prisma-and-test-database.spec.md): Prisma and test database
- [M0-04](../specs/M0/M0-04-global-validation-errors-logging.spec.md): Global validation, errors and logging
- [M0-05](../specs/M0/M0-05-swagger-and-openapi-export.spec.md): Swagger and OpenAPI export
- [M0-06](../specs/M0/M0-06-health-endpoint.spec.md): Health endpoint
- [M0-07](../specs/M0/M0-07-docker-and-deploy-pipeline.spec.md): Docker and deploy pipeline
- [M0-08](../specs/M0/M0-08-requirements-alignment-with-web.spec.md): Requirements alignment with the web mockups
- [M0-09](../specs/M0/M0-09-requirements-alignment-with-web.spec.md): Requirements alignment with the web (November 2026)
- [M0-10](../specs/M0/M0-10-production-install-without-tooling.spec.md): Production install without build and test tooling
- [M0-11](../specs/M0/M0-11-prisma-transaction-wait.spec.md): Prisma transaction wait
- [M0-12](../specs/M0/M0-12-render-auth-variables.spec.md): Auth variables in render.yaml
- [M0-13](../specs/M0/M0-13-dev-tooling-audit.spec.md): Dev tooling audit cleanup
- [M0-14](../specs/M0/M0-14-production-audit-es-toolkit.spec.md): Production audit fix (es-toolkit)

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
- Dockerfile (optional fallback for a host that runs Docker images; Render does not need it) and a deployment pipeline; production installs without build and test tooling (M0-10)
- One shared database transaction limit (M0-11)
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
