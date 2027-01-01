# M0-14 Production audit fix (es-toolkit)

Status: implemented
Repo: api
Related spec: API `M0-10-production-install-without-tooling` (the CI audit that fails), `M0-13-dev-tooling-audit` (same kind of update)
Drafted: December 27th, 2026
Approved: December 27th, 2026 (owner in chat; AC-4 revised and approved the same day)
Implemented: December 27th, 2026
Tests: n/a (dependency change only; checked by the commands in Test evidence)

## Goal

Make the CI production audit pass again. It fails on a new high advisory in `es-toolkit` (GHSA-mc5p-3gj7-h877), which `@nestjs/config` and `@nestjs/swagger` bring in. Fixed versions exist inside our current version ranges.

## Non-goals

- No `npm audit fix --force`: it would install Prisma 8, a breaking change.
- No fix for `effect` and `mysql2`. Both come with the Prisma 7 CLI, are not in the production audit, and wait for a Prisma update.
- No npm `overrides`, and no change to the CI audit command or its level.
- No app code, schema or endpoint change.

## Acceptance criteria

AC-1 Safe updates applied
Given `npm audit fix` without `--force`
When it runs
Then `es-toolkit` is 1.53.2 or newer, `@nestjs/config` and `@nestjs/swagger` are updated inside their ranges, and `package-lock.json` is the only dependency file that changes.

AC-2 Production audit is clean
Given the updated install
When `npm audit --omit=dev --omit=optional --audit-level=high` runs
Then it reports 0 vulnerabilities and exits `0`.

AC-3 Tooling issues reduced
Given the updated install
When `npm audit` runs
Then `vite` (critical), `semver` (moderate) and `minimatch` (low) are gone, and only the Prisma CLI issues remain (`effect`, `mysql2`, `@prisma/config`, `prisma`).

AC-4 Nothing else breaks
Given the updated install
When `npm run ci:local` runs
Then lint, format check, typecheck and all tests pass, and `openapi.json` differs only in the documentation of 8 list filters (see API contract).

## Affected modules

`package-lock.json`, `openapi.json` (regenerated), `docs/PROGRESS.md` and `docs/milestones/M0-foundations.md`.

## API contract

No endpoint or behaviour change. `@nestjs/swagger` 12.2.0 describes list filters more accurately than 12.0.2:

- 7 filters now show the example already written in our code (booking requests 2, trips 2, reviews, vehicles and trip runs 1 each).
- The vendor `city` filter puts `maxLength: 100` on each city instead of on the list, which matches the validation.

The web repo runs `npm run api:sync` and `npm run api:generate` after the merge.

## Data and transaction behavior

Not applicable: no schema or data change.

## Authorization behavior

Not applicable: no route or permission changes.

## Error behavior

Not applicable: no intended runtime change. If AC-4 fails, the lockfile change is undone and the cause is reported.

## Observability behavior

Not applicable: no log changes.

## Test evidence

Tests: n/a (dependency change). Planned checks:

| AC   | Check                                                                     |
| ---- | ------------------------------------------------------------------------- |
| AC-1 | `npm ls es-toolkit @nestjs/config @nestjs/swagger`; `git diff --stat`     |
| AC-2 | The production audit exits `0`                                            |
| AC-3 | `npm audit` lists only the Prisma CLI issues                              |
| AC-4 | The steps of `npm run ci:local`; review of the `openapi.json` differences |

Results (December 27th, 2026):

| AC   | Result                                                                                                                      |
| ---- | --------------------------------------------------------------------------------------------------------------------------- |
| AC-1 | `es-toolkit` 1.53.2, `@nestjs/config` 12.1.2, `@nestjs/swagger` 12.2.0; `package.json` unchanged                            |
| AC-2 | 0 vulnerabilities, exit `0`                                                                                                 |
| AC-3 | 4 high entries left, all from the Prisma CLI                                                                                |
| AC-4 | Lint, format check and typecheck pass; unit 1281 and HTTP 825 pass; `openapi.json` has only the 8 documentation differences |
