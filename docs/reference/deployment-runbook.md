# Deployment runbook (dev and production)

This repo deploys to **Google Cloud Run** with a **Neon** Postgres database. M0-07
uses two environments only:

| Environment | Purpose                                    | Cloud Run service | Database                 |
| ----------- | ------------------------------------------ | ----------------- | ------------------------ |
| dev         | Test the real deployment before production | `turaco-api-dev`  | Neon dev database        |
| production  | Live API                                   | `turaco-api`      | Neon production database |

There is no separate staging environment. Automated tests still use the protected
`_test` database from M0-03; dev is the manual test environment.

## Pipelines

| Workflow                                      | Trigger                                      | What it does                                                                                                                                                                     |
| --------------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/dev-ci.yml`                | Every push and pull request                  | Lint, format check, typecheck, unit tests, migrate a fresh test database, HTTP tests, OpenAPI drift check, production-dependency audit, Docker image build and health smoke test |
| `.github/workflows/dev-ci.yml` → `deploy-dev` | Push to `dev` when `DEV_DEPLOY_ENABLED=true` | Applies migrations, builds and pushes the image, deploys `turaco-api-dev`, checks the live health URL                                                                            |
| `.github/workflows/prod-deploy.yml`           | Manual (`Run workflow`) from `main`          | Repeats the quality gates, applies production migrations, builds and pushes the image, deploys `turaco-api`, checks the live health URL                                          |

The OpenAPI drift check is a step in the dev pipeline, not a separate workflow.
It only verifies that `openapi.json` matches the backend code; it never forces the
frontend to integrate a new endpoint.

Migrations run automatically in the deploy pipelines. **Seeding is always manual.**

## One-time setup

> Run the `gcloud` commands below in **Google Cloud Shell** (bash). They create
> billable resources; the Cloud Run services themselves stay within the free
> tier when idle.

### 1. Google Cloud project

```bash
gcloud projects create turaco-ventures --name="Turaco Ventures"
gcloud config set project turaco-ventures
gcloud services enable \
  run.googleapis.com \
  artifactregistry.googleapis.com \
  secretmanager.googleapis.com \
  iamcredentials.googleapis.com
gcloud artifacts repositories create turaco-api \
  --repository-format=docker \
  --location=asia-south1
```

`asia-south1` (Mumbai) is the closest Cloud Run region to Pakistan. Change it in
one place (`GCP_REGION`) if you prefer Singapore to match a Neon project there.

### 2. Deployer service account

```bash
gcloud iam service-accounts create github-deployer \
  --display-name="GitHub deployer"

PROJECT=turaco-ventures
SA=github-deployer@$PROJECT.iam.gserviceaccount.com

gcloud projects add-iam-policy-binding "$PROJECT" \
  --member="serviceAccount:$SA" --role="roles/run.admin"
gcloud projects add-iam-policy-binding "$PROJECT" \
  --member="serviceAccount:$SA" --role="roles/artifactregistry.writer"
gcloud projects add-iam-policy-binding "$PROJECT" \
  --member="serviceAccount:$SA" --role="roles/iam.serviceAccountUser"

gcloud iam service-accounts keys create github-deployer.json \
  --iam-account="$SA"
```

Store the contents of `github-deployer.json` as the GitHub secret `GCP_SA_KEY`,
then delete the local file. A service-account key is the simplest option for now;
move to Workload Identity Federation when the workflow warrants it.

### 3. Runtime access to secrets

Cloud Run reads the database URLs from Secret Manager. The runtime service
account (the default compute service account unless you set another one) needs
read access:

```bash
gcloud projects add-iam-policy-binding "$PROJECT" \
  --member="serviceAccount:$PROJECT-compute@developer.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```

Create the four secrets (repeat for production):

```bash
printf '%s' 'postgresql://...dev-pooled...'  | gcloud secrets create turaco-dev-db-url --data-file=-
printf '%s' 'postgresql://...dev-direct...'  | gcloud secrets create turaco-dev-direct-url --data-file=-
printf '%s' 'postgresql://...prod-pooled...' | gcloud secrets create turaco-db-url --data-file=-
printf '%s' 'postgresql://...prod-direct...' | gcloud secrets create turaco-direct-url --data-file=-
```

The app requires both `DATABASE_URL` and `DIRECT_URL` at startup in production,
even though the running app only uses `DATABASE_URL`. `DIRECT_URL` is the
non-pooled connection used by migrations.

### 4. GitHub configuration

Repository **variables** (Settings → Secrets and variables → Actions → Variables):

| Variable                                      | Example                           | Required                            |
| --------------------------------------------- | --------------------------------- | ----------------------------------- |
| `GCP_PROJECT_ID`                              | `turaco-ventures`                 | yes                                 |
| `GCP_REGION`                                  | `asia-south1`                     | yes                                 |
| `GCP_ARTIFACT_REPOSITORY`                     | `turaco-api`                      | optional (default `turaco-api`)     |
| `DEV_CLOUD_RUN_SERVICE`                       | `turaco-api-dev`                  | optional (default `turaco-api-dev`) |
| `PROD_CLOUD_RUN_SERVICE`                      | `turaco-api`                      | optional (default `turaco-api`)     |
| `DEV_CORS_ORIGINS`                            | `http://localhost:3000` initially | yes for dev deploy                  |
| `PROD_CORS_ORIGINS`                           | `https://your-web-domain`         | yes for production deploy           |
| `DEV_DEPLOY_ENABLED`                          | `true`                            | set when dev is ready               |
| `DEV_DATABASE_SECRET` / `DEV_DIRECT_SECRET`   | Secret Manager names              | optional overrides                  |
| `PROD_DATABASE_SECRET` / `PROD_DIRECT_SECRET` | Secret Manager names              | optional overrides                  |

Repository **secrets**:

| Secret            | Value                                           |
| ----------------- | ----------------------------------------------- |
| `GCP_SA_KEY`      | JSON key for `github-deployer`                  |
| `DEV_DIRECT_URL`  | Neon **direct** URL for the dev database        |
| `PROD_DIRECT_URL` | Neon **direct** URL for the production database |

`CORS_ORIGINS` may hold several comma-separated origins. The workflows pass it to
Cloud Run with a custom `^@^` delimiter so gcloud keeps the commas inside the
value instead of splitting it.

The production credentials in Secret Manager and the GitHub secrets must never be
printed in a workflow log.

### 5. Branch and environment protection

1. Create the long-lived `dev` branch (the dev deploy triggers on pushes to it).
2. In Settings → Environments, create `production` and add yourself as a required
   reviewer. The `prod-deploy` job waits for that approval.
3. Keep `main` protected and merge only after the dev pipeline is green.

## First deploy

Dev:

```bash
git checkout -b dev
git push -u origin dev
```

Set `DEV_DEPLOY_ENABLED=true`, then push again. The pipeline deploys
`turaco-api-dev`. Open the service URL from the Cloud Run console plus
`/api/v1/health` and `/api/docs`.

Production:

1. Merge `dev` into `main`.
2. Actions → `prod-deploy` → **Run workflow** → branch `main` → type `deploy`.
3. Approve the `production` environment if prompted.
4. The last step calls the live `/api/v1/health`; a failed check fails the job.

## Seed data (manual)

Seeding inserts starter rows and is intentionally not part of a deploy. Run it
once per database, from a machine that can reach Neon:

```powershell
$env:DIRECT_URL = "postgresql://...direct..."
npm run db:seed
```

The seed is idempotent, so running it twice is safe. Never run it automatically on
every deploy.

## Rollback

List revisions and send all traffic back to the previous one:

```bash
gcloud run revisions list --service turaco-api --region asia-south1
gcloud run services update-traffic turaco-api \
  --region asia-south1 \
  --to-revisions turaco-api-00002-abc=100
```

For dev, replace the service name with `turaco-api-dev`.

Database migrations are forward-only. If a release must be undone, restore the
Neon branch or backup and then redeploy the earlier revision. Do not edit an
applied migration.

## Logs and cost

- Logs: `gcloud run services logs read turaco-api --region asia-south1 --limit 50`
  (or Cloud Logging). Keep at least 7 days.
- Both services use `--min-instances 0`, so the first request after idle is a cold
  start. `--max-instances` caps runaway cost (dev 2, production 3).
- Neon free-tier compute can pause when idle; expect a slower first query after a
  pause.
- Create a GCP budget alert (Billing → Budgets and alerts) before the first
  production deploy.
