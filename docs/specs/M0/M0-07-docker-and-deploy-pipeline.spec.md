# M0-07 Docker and deploy pipeline

Status: implemented
Implemented: October 21st, 2026 (revision 1, Render: November 1st, 2026)
Approved: October 21st, 2026
Repo: api
Related spec: none
Tests: n/a for test-first (configuration and CI/deploy workflow); command and pipeline checks listed in Test evidence

## Goal

Package the API as a production Docker image, add two GitHub Actions pipelines (dev CI/deploy and prod deploy), and deploy automatically to a budget-first host so `GET /api/v1/health` is reachable on a live URL.

## Non-goals

- No new business endpoints, DTOs, or Prisma schema changes.
- No frontend (`turaco-web`) pipeline work (that is web M0-08).
- No multi-region, blue/green, or zero-downtime rollout strategy in this slice.
- No long-term observability stack (APM, external tracing) beyond host/app logs and health checks.
- No dependency additions unless a host adapter is strictly required and approved first.

## Acceptance criteria

- AC-1 Given a clean checkout, when the Docker build runs, then it produces a production image that starts with `npm run start:prod` and serves `GET /api/v1/health` on the configured `PORT`.
- AC-2 Given the Docker context, when the image is built, then dev-only files are excluded via `.dockerignore` and the final image does not copy `.env` files.
- AC-3 Given a push or pull request to the development branch, when the dev CI pipeline runs, then it executes in this order: `npm ci`, lint, format check, typecheck, unit tests, HTTP tests, migration-from-empty-database check, OpenAPI drift check, and `npm audit --omit=dev --audit-level=high`.
- AC-4 Given CI runs in GitHub Actions without local hooks, when jobs execute, then they set `HUSKY=0` and still fail on the first non-zero step.
- AC-5 Given the migration check in CI, when it runs against an empty database, then `prisma migrate deploy` succeeds from zero before HTTP tests complete.
- AC-6 Given OpenAPI is a committed contract file, when CI runs, then stale `openapi.json` fails the workflow.
- AC-7 Given production deployment is configured, when the production pipeline is triggered (manual first, branch/tag later), then the pipeline deploys the latest image, runs `prisma migrate deploy` on production automatically, and does not require manual database migration commands.
- AC-8 Given deployment completes, when the health URL is called, then it returns HTTP 200 with `{ status: "ok", database: "up", timestamp }`.
- AC-9 Given deployment or migration fails, when the pipeline reports status, then failure is visible in GitHub Actions with logs that do not expose secrets.
- AC-10 Given this slice is complete, when docs are reviewed, then `docs/PROGRESS.md` records M0-07 implementation details and the selected host/runbook notes are linked.

## Affected modules

- `Dockerfile` (new, multi-stage production build for NestJS app).
- `.dockerignore` (new, excludes `node_modules`, `dist`, git metadata, env files, and local artifacts).
- `.github/workflows/dev-ci.yml` (new dev pipeline: full quality + migration + OpenAPI + audit + dev deploy).
- `.github/workflows/prod-deploy.yml` (new production pipeline draft, initially manual trigger).
- `package.json` scripts (only if small CI helper scripts are needed; no behavior changes to API runtime).
- `docs/PROGRESS.md` (mark M0-07 done after implementation).
- `docs/reference/deployment-runbook.md` (new) for the live URL pattern, required secrets/variables, first-time GCP setup, seed policy and rollback command.

## API contract

Not applicable: this slice adds deployment and CI only; no new endpoint, request DTO, or response DTO is introduced.

The existing public health contract remains the deployment verification contract:

- `GET /api/v1/health` returns `200` with `{ status: "ok", database: "up", timestamp }` when healthy.

## Data and transaction behavior

- No Prisma schema or migration files are added in this slice.
- CI must verify existing migrations can be applied to an empty database using `prisma migrate deploy`.
- Production deploy pipeline must run `prisma migrate deploy` automatically before/with app rollout (never manual production migration commands).
- Seed execution is manual and intentional (`npm run db:seed` when needed), not automatic on every deploy.
- No money writes, sequence numbers, or business transactions are introduced.

## Authorization behavior

Not applicable: no route authorization logic changes in this slice.

- Existing roles and guards remain unchanged.
- `GET /api/v1/health` stays public.

## Error behavior

- CI quality failures (lint/typecheck/tests/openapi/audit/migration) must fail the workflow with explicit step names.
- Deployment failures must fail the deploy job and keep previous live version behavior according to host defaults (rollback mechanism documented).
- Migration failures during deploy must stop rollout and surface a non-secret error summary in logs.
- Runtime API error shape is unchanged; this slice does not alter controller/service error handling.

## Observability behavior

- Pipeline logs must include each gate result (`lint`, `format:check`, `typecheck`, `test:unit`, `test:e2e`, migration check, `openapi:check`, `npm audit`).
- No secrets printed in CI or deploy logs (database URLs, tokens, host secrets).
- Post-deploy verification records one successful health check against the live URL.
- Keep host/app logs accessible for at least 7 days (per deployment reference) using host defaults or documented setting.

## Decisions (owner confirmed October 21st, 2026)

- **Hosting (budget-first): use Google Cloud Run first.**
  - Reason: fits a low initial budget, works directly with Docker, and can scale with traffic later.
- **Use two pipelines now: one for development, one for production.**
  - Reason: keeps promotion flow clear (`dev` first, then `prod`) without coupling day-to-day testing to production release.
- **OpenAPI drift check stays required, but runs inside the dev pipeline (not as a separate workflow).**
  - Reason: simpler maintenance with one main dev workflow.
  - Clarification: this check does **not** force frontend integration of new endpoints; it only guarantees the API contract file matches backend code.
- **Seeding is manual.**
  - Reason: safer for business data; `migrate deploy` is automatic in pipelines, but `db:seed` is run intentionally when needed (typically first setup).
- **Environment model for M0-07: dev + prod only (no separate staging).**
  - Reason: lower cost and operational overhead while still preserving a safe promotion path.
  - Note: automated tests still use the dedicated test database flow from M0-03; “no staging” does not remove test-database protections.
- **CI audits only production dependencies (`npm audit --omit=dev --audit-level=high`).**
  - Reason: the only high advisories today come from the dev-only `@nestjs/mau` → `undici` chain, which is never installed in the runtime image; production dependencies report zero vulnerabilities. Revisit when `@nestjs/mau` is updated or removed.

## Revision 1: host moved to Render (owner, November 1st, 2026)

Status of this revision: approved (owner, November 1st, 2026). Requirements are unchanged; only the host and pipelines change.

**Why.** Google Cloud Run was not free in practice (billing account, image registry and Secret Manager charges) and the one-time setup was long. Oracle Cloud's always-free VM could not be created (capacity) and would have needed server upkeep (OS updates, reverse proxy, TLS, firewall, process manager). Render builds the API straight from GitHub with no Docker, cloud console or service-account keys. The web app goes to Vercel (web M0-08).

**Decisions**

- Host: Render web service, Node runtime, region Singapore, plan `free` now; switch to a paid always-on plan once the business earns (no code change). Config lives in `render.yaml`.
- One environment: production (`main`). Local development replaces the dev service; there is no `dev` branch.
- Render deploys `main` only after the GitHub checks pass (`autoDeployTrigger: checksPass`). Migrations run in the Render build command (`prisma migrate deploy`), so a failed migration fails the deploy and the previous version keeps serving.
- One workflow, `.github/workflows/ci.yml`, keeps the quality gates (lint, format check, typecheck, unit tests, migration from an empty database, HTTP tests, OpenAPI drift check, production-dependency audit). `dev-ci.yml` and `prod-deploy.yml` (Docker smoke test, Cloud Run deploys) are removed. The `Dockerfile` stays as a portable fallback but is no longer built in CI.
- New public liveness endpoint `GET /api/v1/health/live`: answers `{ status: "ok" }` without touching the database and is not throttled. Render's health check and the free uptime ping use it, so they keep the API awake without keeping Neon awake (Neon's free plan has a monthly compute limit, and a database probe every few seconds would use it up). `GET /api/v1/health` (with the database probe) is unchanged.

**Acceptance criteria (revision 1)**

- R1-AC-1 Given the API is running, when `GET /api/v1/health/live` is called, then it returns 200 with exactly `{ status: "ok" }`.
- R1-AC-2 Given the database is unreachable, when `GET /api/v1/health/live` is called, then it still returns 200 (no database query).
- R1-AC-3 Given many quick calls from one IP, when `GET /api/v1/health/live` is called, then it is never throttled (no rate-limit headers, no 429).
- R1-AC-4 Given the OpenAPI document, when it is read, then `/api/v1/health/live` is documented with a 200 response and `openapi.json` is regenerated.
- R1-AC-5 Given a push or pull request, when `ci.yml` runs, then it runs the quality gates listed above with `HUSKY=0`, and no workflow references Google Cloud.
- R1-AC-6 Given `render.yaml`, when the Blueprint is created on Render, then it defines one web service (Node, Singapore, `main`, build runs `prisma migrate deploy`, start `node dist/main.js`, health check `/api/v1/health/live`, deploy after checks pass) and asks for every secret instead of storing it.
- R1-AC-7 Given the docs, when they are reviewed, then `docs/reference/deployment-runbook.md` describes the Render setup, the uptime ping, rollback and seeding, and `docs/PROGRESS.md` records the change.

**Affected modules (revision 1)**: `src/health/` (controller, service, new response DTO), `test/health.e2e-spec.ts`, `openapi.json`, `.github/workflows/ci.yml` (new), `.github/workflows/dev-ci.yml` and `prod-deploy.yml` (removed), `render.yaml` (new), `docs/reference/deployment-runbook.md`, `docs/reference/open-items.md`, `docs/reference/tech-stack.md`, `docs/PROGRESS.md`.

## Dependencies

- Depends on M0-02 to M0-06 being implemented (config, Prisma, validation/error pipeline, OpenAPI export/check, health endpoint).
- Depends on owner-managed credentials/secrets for dev and production environments.

## Assumptions

- Existing scripts in `package.json` are sufficient for CI gates, so no new npm dependency is needed.
- A dedicated CI test database URL can be provided in GitHub Secrets and is safe to reset/migrate in CI.

## Open questions

None.

## Migration and rollout notes

- No database structure migration is introduced by M0-07 itself.
- Rollout risk is mainly CI/deploy configuration correctness and secret wiring.
- First live verification is `GET /api/v1/health` plus Swagger page load at `/api/docs`.

## Test evidence

This slice is configuration and CI/deploy work, so it is exempt from test-first
(`Tests: n/a`). The checks below are the acceptance evidence.

Verified locally on October 21st, 2026:

```text
npm run lint                                exit 0
npm run format:check                        All matched files use Prettier code style!
npm run typecheck                           exit 0
npm test                                    unit: 10 files, 56 passed; e2e: 5 files, 31 passed
npm run openapi:check                       exit 0 (no diff in openapi.json)
npm audit --omit=dev --audit-level=high     found 0 vulnerabilities
npx yaml valid dev-ci.yml / prod-deploy.yml exit 0 (both workflows parse)
npx dockerfilelint Dockerfile               No issues found
```

Docker is not installed on the owner's machine, so the image build and container
health check are verified by the `docker` job in `.github/workflows/dev-ci.yml`
on the first push. That job fails if the image does not start or
`GET /api/v1/health` does not return 200.

Live deployment (AC-7/AC-8) needs the one-time GCP setup in
`docs/reference/deployment-runbook.md`. Until then `deploy-dev` stays skipped
(`DEV_DEPLOY_ENABLED` unset) and `prod-deploy` remains manual-only.

| AC    | Level               | File / workflow                                            | Check                                                                 | Result |
| ----- | ------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------- | ------ |
| AC-1  | CI/runtime check    | `Dockerfile` + `dev-ci.yml` `docker` job                   | image starts and `/api/v1/health` returns 200                         | CI     |
| AC-2  | Build context check | `.dockerignore`                                            | no `.env*`, `.git`, `node_modules`, `dist` or `src/generated` copied  | pass   |
| AC-3  | CI workflow         | `.github/workflows/dev-ci.yml`                             | all gates run in order, including migration and production-only audit | CI     |
| AC-4  | CI workflow         | `.github/workflows/dev-ci.yml`                             | `HUSKY=0` set; a failed step fails the job                            | pass   |
| AC-5  | CI migration check  | `dev-ci.yml` + `postgres:17-alpine` service                | `npm run db:migrate:test` applies migrations to an empty database     | CI     |
| AC-6  | CI contract check   | `npm run openapi:check` in `dev-ci.yml`                    | stale `openapi.json` fails `git diff --exit-code`                     | pass   |
| AC-7  | Deploy workflow     | `.github/workflows/prod-deploy.yml`                        | manual deploy runs `prisma migrate deploy` before Cloud Run rollout   | CI     |
| AC-8  | Post-deploy check   | deploy workflow smoke step                                 | live `/api/v1/health` must return 200 or the job fails                | CI     |
| AC-9  | Failure path        | workflow logs                                              | failed gate/migration stops the job; no secret values are echoed      | pass   |
| AC-10 | Docs check          | `docs/PROGRESS.md`, `docs/reference/deployment-runbook.md` | M0-07 recorded with host, secrets and rollback steps                  | pass   |

### Test evidence (revision 1, November 1st, 2026)

Red: the four new tests in `test/health.e2e-spec.ts` failed (`/api/v1/health/live` returned 404 and was missing from the OpenAPI document): `Tests 4 failed | 8 passed (12)`.

Green and full gate:

```text
npm run lint                                exit 0
npm run format:check                        All matched files use Prettier code style!
npm run typecheck                           exit 0
npm test                                    unit: 10 files, 56 passed; e2e: 5 files, 35 passed
npm run openapi:export                      /api/v1/health/live added; a second export is byte-identical
npm audit --omit=dev --audit-level=high     found 0 vulnerabilities
npx yaml valid render.yaml / ci.yml         both parse
```

| AC      | Level       | File                       | Test or check                                               | Result |
| ------- | ----------- | -------------------------- | ----------------------------------------------------------- | ------ |
| R1-AC-1 | HTTP        | `test/health.e2e-spec.ts`  | returns 200 with exactly { status: "ok" }                   | pass   |
| R1-AC-2 | HTTP        | `test/health.e2e-spec.ts`  | still returns 200 when the database is unreachable          | pass   |
| R1-AC-3 | HTTP        | `test/health.e2e-spec.ts`  | is never throttled (70 calls, no rate-limit headers)        | pass   |
| R1-AC-4 | HTTP        | `test/health.e2e-spec.ts`  | is documented with a 200 response in the OpenAPI document   | pass   |
| R1-AC-5 | CI workflow | `.github/workflows/ci.yml` | gates run with `HUSKY=0`; no Google Cloud references remain | CI     |
| R1-AC-6 | Host config | `render.yaml`              | first Blueprint deploy on Render                            | pass   |
| R1-AC-7 | Docs        | runbook, `PROGRESS.md`     | Render setup, ping, rollback and seeding documented         | pass   |

Live verification (November 1st, 2026): the Render Blueprint deployed `main` to `https://turaco-api.onrender.com`. `GET /api/v1/health` returned `{ "status": "ok", "database": "up" }` against the Neon production project, `GET /api/v1/health/live` returned `{ "status": "ok" }`, `/api/docs` returned 200, and a request with `Origin: https://turacoventures.vercel.app` received `access-control-allow-origin: https://turacoventures.vercel.app`. This also closes the original AC-7 and AC-8 (automatic migration on deploy and a live health URL), now on Render instead of Cloud Run.
