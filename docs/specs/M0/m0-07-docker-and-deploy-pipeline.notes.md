# m0-07 notes: Q&A and deployment instructions

These notes capture the owner Q&A decisions and the practical run instructions for
`M0-07-docker-and-deploy-pipeline.spec.md`.

## 1) Host decision (budget-first)

Decision: **Google Cloud Run** for now.

Why this was kept:

- Runs the Docker image directly (no platform-specific rewrite).
- Good for low budget: `min-instances=0` (scales to zero when idle).
- Easy to add production hardening later without replacing the whole pipeline.

## 2) Two pipelines (dev + production)

Decision: **keep two pipelines now**.

- **Dev pipeline**: `.github/workflows/dev-ci.yml`
  - Runs on every push/PR.
  - Executes checks and can deploy the `dev` service when enabled.
- **Production pipeline**: `.github/workflows/prod-deploy.yml`
  - Manual trigger only (for now).
  - Runs full checks again, then deploys production.

Why this was kept:

- Keeps the release flow simple: test in dev first, then promote to production.
- Matches separation of concerns: release control is independent from coding pace.

## 3) OpenAPI drift check (what, why, when)

### What it is

A CI step that fails if backend code and committed `openapi.json` are out of
sync.

### Why it is required

The frontend client is generated from `openapi.json`. If that file is stale,
frontend generation can be wrong.

### When it runs

Inside the **dev pipeline** on every push/PR.

### Your separation-of-concerns scenario (important)

If backend adds a new endpoint and frontend is not ready yet:

- Backend still works.
- Frontend still works for existing endpoints.
- CI still passes **as long as** backend code and `openapi.json` match.

So this check does **not** force immediate frontend integration. It only enforces
contract correctness on the backend side.

## 4) Seeding decision

Decision: **seeding is manual**.

What/why/how:

- `prisma migrate deploy` (schema changes) is automatic in deploy pipelines.
- `npm run db:seed` (starter data) is run manually, intentionally.
- This avoids accidental data writes on every deploy.

When it acts:

- First setup of a new DB (dev/prod), or when you intentionally add new seed
  logic later.

## 5) Environment model decision

Decision: **dev + prod only**, no separate staging for M0-07.

Why this was kept:

- Lower cost and lower ops overhead right now.
- You already test changes in dev before promoting to prod.

Clarification:

- This does not remove automated testing safety.
- CI/e2e still uses the protected `_test` database flow from M0-03.

## 6) When each thing performs its action

- **On push/PR**: `dev-ci.yml` runs checks (lint, format, typecheck, tests,
  migrate-test-db, OpenAPI drift, production-only audit, Docker smoke test).
- **On push to `dev` + `DEV_DEPLOY_ENABLED=true`**: `deploy-dev` job deploys dev.
- **On manual production release**: run `prod-deploy.yml` from `main` and type
  `deploy`.
- **During deploy jobs**: `prisma migrate deploy` runs before service rollout.
- **After deploy**: pipeline calls `/api/v1/health`; non-200 fails the job.

## 7) Owner checklist (first live run)

1. Complete GCP + secrets setup from `docs/reference/deployment-runbook.md`.
2. Set repo vars/secrets (GCP ids, CORS values, direct DB URLs, service account key).
3. Create/push `dev` branch.
4. Set `DEV_DEPLOY_ENABLED=true` and push again.
5. Confirm live dev `/api/v1/health` and `/api/docs`.
6. Merge to `main`, run `prod-deploy` manually when ready.
