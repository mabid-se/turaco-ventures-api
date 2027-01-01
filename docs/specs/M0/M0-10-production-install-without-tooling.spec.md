# M0-10 Production install without build and test tooling

Status: implemented
Repo: api
Related spec: API `M0-07-docker-and-deploy-pipeline` (the Dockerfile, `render.yaml` and the CI audit step this slice changes)
Drafted: November 18th, 2026
Approved: November 18th, 2026 (owner, in chat: "do the actual fix")
Implemented: November 18th, 2026
Tests: n/a (configuration: build commands and CI; checked by the commands in Test evidence)

## Goal

Make the CI audit `npm audit --omit=dev --audit-level=high` pass by removing the vulnerable code from production, not by hiding it. Advisory GHSA-fc5q-39xc-vjpf (high, ReDoS) affects every published `picomatch` (`<=4.0.7`, the latest), and no fixed version exists. `picomatch` reaches the "production" tree only through test tooling: `better-auth` (a production dependency) lists `vitest` as an optional peer, so npm marks `vitest`, `vite`, `tinyglobby`, `fdir` and `picomatch` as "dev or optional" (`devOptional`) instead of dev-only. In plain words: npm thinks production might want vitest, so it keeps it and audits it.

After this slice, neither production install contains those packages, and CI audits exactly what production installs.

## Non-goals

- No dependency added, removed or upgraded. No upgrade can fix this today: `vitest` 5.1.0, `vite` 8.3.8 and `tinyglobby` 0.2.17 (all latest) still need `picomatch`, and `better-auth` 1.7.25 (latest) and 1.8.0 beta still list `vitest` as an optional peer.
- No downgrade of `vitest` to 3.x (what `npm audit fix --force` proposes).
- No ignore list for advisories.
- Local development and CI test runs still install everything (`npm ci`); test tooling there keeps the advisory until `picomatch` is patched.

## Acceptance criteria

AC-1 Render serves without tooling
Given the Render build command
When a deploy runs
Then it installs everything, generates the Prisma client, builds, runs `prisma migrate deploy`, and only then runs `npm prune --omit=dev --omit=optional`, so the server starts from a `node_modules` without `vitest`, `vite`, `picomatch` or the Prisma CLI. A failing prune fails the deploy, and the previous version keeps serving.

AC-2 The Docker runtime image installs without tooling
Given the Dockerfile `runtime` stage
When the image is built
Then it runs `npm ci --omit=dev --omit=optional --ignore-scripts`, and `picomatch`, `vitest` and `vite` are not in `/app/node_modules`.

AC-3 The app boots without those packages
Given a production-style install (full install, build, then `npm prune --omit=dev --omit=optional`)
When `node dist/main.js` starts
Then the app starts with no "Cannot find module" error and `GET /api/v1/health/live` answers `200`.

AC-4 CI audits what production installs
Given `.github/workflows/ci.yml`
When the audit step runs `npm audit --omit=dev --omit=optional --audit-level=high`
Then it passes today, and it still fails for any high advisory in a package production installs.

## Affected modules

- `render.yaml` (build command)
- `Dockerfile` (runtime stage install line)
- `.github/workflows/ci.yml` (audit step and its comment)
- No `src/`, `prisma/` or test changes.

## API contract

Not applicable: no endpoint changes; `openapi.json` is unchanged.

## Data and transaction behavior

Not applicable: no schema or data change. `prisma migrate deploy` still runs during the Render build, before the prune, because it needs the Prisma CLI, which the prune removes.

## Authorization behavior

Not applicable: no route or permission changes.

## Error behavior

- A failed prune on Render fails the deploy; the previous version keeps serving (same as a failed migration today).
- If a runtime file ever imports a dev-only or optional-only package, the app fails at start with "Cannot find module". AC-3 checks this before merging.

## Observability behavior

Not applicable: no log changes. The Render build log shows the prune step.

## Assumptions

- Every package the running app imports is a direct production dependency or a required (non-optional) dependency of one. AC-3 proves this for today's code.
- When `picomatch` releases a fix, `npm update picomatch` patches local and CI test tooling too. That is a later one-line task.

## Test evidence

Tests: n/a (configuration). Checks, run on November 18th, 2026 (results below the table):

| AC   | Check                                                                                                                                                      |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-1 | `render.yaml` build command ends with `npm prune --omit=dev --omit=optional`, after `prisma migrate deploy`                                                |
| AC-2 | Dockerfile runtime line uses `--omit=dev --omit=optional`; a clean install with the same flags has no `picomatch`, `vitest` or `vite`                      |
| AC-3 | In a scratch copy: full `npm ci`, `npm run build`, `npm prune --omit=dev --omit=optional`, then `node dist/main.js` and `GET /api/v1/health/live` is `200` |
| AC-4 | `npm audit --omit=dev --omit=optional --audit-level=high` exits `0`; the same command without `--omit=optional` exits `1` (the advisory is real)           |

Results (November 18th, 2026; Docker is not installed on the development machine, so both installs were replayed in a scratch copy of the repository):

| AC   | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-1 | Render build replayed: `npm ci --include=dev` added 592 packages; Prisma generate and `npm run build` passed; before the prune `vitest` and `picomatch` were present; `npm prune --omit=dev --omit=optional` removed 426 packages (exit `0`). After it: `vitest`, `vite`, `picomatch`, `tinyglobby`, `fdir`, `prisma`, `@nestjs/cli`, `typescript` absent, and `find node_modules -name picomatch` finds `0`; `@prisma/client`, `better-auth`, `pg` present |
| AC-2 | `npm ci --omit=dev --omit=optional --ignore-scripts` from the lockfile alone added 166 packages; `vitest`, `vite`, `picomatch`, `prisma` absent; `@prisma/client`, `better-auth` present. The image build itself was not run (no Docker locally); CI or Render will be the first real build                                                                                                                                                                 |
| AC-3 | The pruned copy started with `node dist/main.js` (port 4099, local development `.env`): no "Cannot find module" or other error in the start log; `GET /api/v1/health/live` `200 {"status":"ok"}`; `GET /api/v1/health` (with the database check) `200`                                                                                                                                                                                                      |
| AC-4 | `npm audit --omit=dev --omit=optional --audit-level=high` exit `0`; `npm audit --omit=dev --audit-level=high` exit `1` (the advisory is still real in local and CI test tooling until `picomatch` is patched)                                                                                                                                                                                                                                               |
