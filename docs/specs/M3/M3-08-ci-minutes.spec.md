# M3-08 Fewer CI minutes

Status: implemented
Implemented: November 30th, 2026 (merged in PR #58)
Repo: api
Related spec: API `M0-07-docker-and-deploy-pipeline` (one `ci.yml`, Render deploys after it); web `M2-16-ci-minutes` (same changes in the web repo)
Drafted: November 30th, 2026
Approved: November 30th, 2026 (owner in chat, web session: "go for implementation")
Tests: n/a (CI configuration). Evidence is GitHub Actions runs and their durations.

## Goal

Cut the GitHub Actions minutes that `ci.yml` uses on each pull request and merge, without losing any check that guards the Render deploy of `main`.

## Non-goals

- No change to what the checks test: lint, format check, typecheck, unit tests, migration from an empty database, HTTP tests, the `openapi.json` drift check and `npm audit` stay.
- No change to Render: `main` still deploys only after `ci` passes (`autoDeployTrigger: checksPass`).
- No new caches: npm is already cached, and nothing else in the job is slow to install.
- No change to the Husky hooks, and no new package.

## Owner checks (before the build)

| #   | Where                                   | What to tell me                                                                              |
| --- | --------------------------------------- | -------------------------------------------------------------------------------------------- |
| 1   | API repo, Settings, Branches or Rules   | Any rule on `main` that requires a status check. AC-5 needs none (Error behavior).           |
| 2   | API repo, Actions tab, pull request #56 | How long "Quality gates" took, and whether each push ran twice. This is the "before" number. |

## Acceptance criteria

- AC-1 Given a branch with an open pull request, when the owner pushes to it, then CI starts one run (the pull request run), not two. Today the push and the pull request each start a run.
- AC-2 Given a branch with no pull request yet, when the owner pushes to it, then CI does not run; the Husky hooks have already checked each commit.
- AC-3 Given a merge to `main`, when CI runs, then the quality gates run, and Render deploys after they pass, as today.
- AC-4 Given a run that hangs, when it passes 20 minutes, then GitHub stops it. Today the job has no limit (GitHub's default is 6 hours).
- AC-5 Given a pull request or a merge that only changes Markdown files, `docs/` or `.claude/`, when it is pushed, then CI does not run.
- AC-6 Given a newer push to the same pull request, when the older run is still going, then the older run is cancelled (kept from today).
- AC-7 Given the docs, when they describe CI, then they say "pull requests and `main`", not "every push".

## Affected modules

- `.github/workflows/ci.yml`
- Docs that say "every push": `docs/requirements-full.md` (section 15.7)
- `docs/PROGRESS.md`, `docs/milestones/M3-content-management.md`

## API contract

Not applicable: no endpoint changes, and `openapi.json` stays the same.

## Data and transaction behavior

Not applicable: no data changes. CI still migrates a fresh throwaway test database on each run.

## Authorization behavior

Not applicable: no routes or roles change. The workflow keeps `permissions: contents: read`.

## Error behavior

- A failing step fails the run with its step name, and Render does not deploy, as today.
- A required status check on `main` would block every docs-only pull request, because the skipped run never reports (AC-5). If owner check 1 finds one, the owner removes it before this slice merges.

## Observability behavior

- Each run shows its steps and timings in the Actions tab.
- The pull request for this slice records the before and after minutes (Test evidence).
- No secrets are printed. The test database values are throwaway CI values, as today.

## Decisions (owner, November 30th, 2026, in the web `M2-16` review)

- Q1 A: CI runs only for pull requests and `main`, not for branch pushes without a pull request.
- Q2 A: docs-only changes skip CI.
- Q4 A: the API repo gets the same changes as the web, in this slice.

## Assumptions

- A docs-only merge to `main` may not deploy on Render, because no check runs. That is fine: the running API does not change, and the next code merge deploys everything.
- Markdown stays formatted without CI, because lint-staged runs Prettier on each commit.

## Test evidence

Tests: n/a (CI configuration, test-first exempt). Planned checks:

| AC   | Check                                                           | Where                      |
| ---- | --------------------------------------------------------------- | -------------------------- |
| AC-1 | One push to this slice's pull request starts one run            | Actions tab                |
| AC-2 | A push to a branch with no pull request starts no run           | Actions tab                |
| AC-3 | The merge to `main` runs the quality gates, then Render deploys | Actions tab, Render events |
| AC-4 | The job shows `timeout-minutes: 20`                             | `ci.yml` review            |
| AC-5 | A docs-only commit on the pull request starts no run            | Actions tab                |
| AC-6 | Two quick pushes: the first run shows "cancelled"               | Actions tab                |
| AC-7 | No "every push" left in the listed docs                         | `grep`                     |
| All  | Before (owner check 2) and after minutes for one pull request   | Pull request text          |

Local checks (November 30th, 2026): lint exit 0; format check clean; typecheck exit 0; `npm run test:unit` 48 files, 779 tests passed; `openapi:check` exit 0; `ci.yml` parses as YAML (`timeout-minutes: 20`). The HTTP tests need the local test database and were not run (only `ci.yml` and docs changed); CI runs them on the pull request. The Actions checks in the table wait for this slice's pull request.

## Implementation notes

- The path filter lists `.*` and `.*/**` as well as `**`. GitHub's docs do not say whether `**` matches dot folders such as `.github` or `.husky`.
