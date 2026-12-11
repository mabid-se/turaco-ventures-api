# M0-13 Dev tooling audit cleanup

Status: implemented
Repo: api
Related spec: API `M0-10-production-install-without-tooling` (the production audit this slice keeps clean)
Drafted: December 12th, 2026
Approved: December 12th, 2026 (owner in chat: Q1 A)
Implemented: December 12th, 2026
Tests: n/a (dependency change only; checked by the commands in Test evidence)

## Goal

Clear the `npm audit` issues in build and test tooling that a safe update or an unused package causes. Production is already clean; this tidies the tools on the owner's machine and in CI.

## Non-goals

- No downgrades. `npm audit fix --force` proposes Prisma 6 and `@nestjs/mau` 0.0.6; both are refused.
- No fix for `effect` (inside the Prisma CLI). The newest Prisma 7 (7.10.1) still pins the affected version, so it waits for a Prisma update.
- No fix for the newer `minimatch` advisory GHSA-3924-r96c-gp9w (low, found during the build). The newest Nest CLI (12.0.15) pins `minimatch` 11.0.9 exactly, so it waits for a Nest CLI update.
- No npm `overrides` to force a version Prisma or the Nest CLI did not choose.
- No CI change. CI keeps auditing production only (M0-10).
- No app code, schema or endpoint change.

## Acceptance criteria

AC-1 Safe updates applied
Given `npm audit fix` without `--force`
When it runs
Then `cross-spawn` (critical, Windows only) and `minimatch` (moderate) are updated inside their current version ranges, and only `package-lock.json` changes.

AC-2 Unused package removed
Given `@nestjs/mau` (Nest's paid AWS deploy service), which nothing in `src/` or `test/` imports
When it is removed from `devDependencies`
Then `undici`, `tmp`, `inquirer` and `external-editor` leave the install, with their 6 audit entries.

AC-3 Only upstream-pinned issues are left
Given the install after AC-1 and AC-2
When `npm audit` runs
Then it lists only `effect`, `@prisma/config` and `prisma` (high, one cause) and `minimatch` with `@nestjs/cli` (low, one cause): 5 entries, down from 11. No critical or moderate issue remains.

AC-4 Nothing else breaks
Given the updated install
When `npm run ci:local` and the production audit (`npm audit --omit=dev --omit=optional --audit-level=high`) run
Then both pass, and `npm run build` and `npx prisma generate` still work.

## Affected modules

`package.json` (one dev dependency removed), `package-lock.json`, and the known-issues line in `docs/PROGRESS.md`.

## API contract

Not applicable: no endpoint changes; `openapi.json` is unchanged.

## Data and transaction behavior

Not applicable: no schema or data change.

## Authorization behavior

Not applicable: no route or permission changes.

## Error behavior

Not applicable: no runtime change. If AC-4 fails, the update is undone (`git checkout package.json package-lock.json`, then `npm ci`) and the cause is reported.

## Observability behavior

Not applicable: no log changes.

## Assumptions

- `@nestjs/mau` came with the Nest scaffold and was never used (the host is Render).
- When Prisma releases a 7.x that updates `effect`, or the Nest CLI one that updates `minimatch`, a later `npm update` of that package closes the item.

## Decisions

- Q1 A: `@nestjs/mau` is removed.

## Test evidence

Tests: n/a (dependency change). Planned checks:

| AC   | Check                                                                                          |
| ---- | ---------------------------------------------------------------------------------------------- |
| AC-1 | `npm ls cross-spawn minimatch` shows fixed versions; `git diff --stat` shows only the lockfile |
| AC-2 | `npm ls @nestjs/mau undici tmp` finds none                                                     |
| AC-3 | `npm audit` lists only the 5 entries in AC-3                                                   |
| AC-4 | `npm run ci:local` passes; the production audit exits `0`; `npm run build` passes              |

Results (December 12th, 2026):

| AC   | Result                                                                                                                          |
| ---- | ------------------------------------------------------------------------------------------------------------------------------- |
| AC-1 | `cross-spawn` 7.0.6 to 7.1.2; Nest CLI 12.0.8 to 12.0.15 brought `minimatch` 11.0.9; only the lockfile changed                  |
| AC-2 | `@nestjs/mau` removed; `npm ls` finds no `undici`, `tmp`, `inquirer` or `external-editor`                                       |
| AC-3 | `npm audit`: 5 entries (3 high `effect`/`@prisma/config`/`prisma`, 2 low `minimatch`/`@nestjs/cli`), from 11; none critical     |
| AC-4 | `npm run ci:local` exit `0` (unit 1105, HTTP 693, OpenAPI unchanged); production audit 0 issues; `npx prisma generate` exit `0` |
