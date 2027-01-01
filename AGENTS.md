# AGENTS.md - turaco-api (NestJS API)

## What this is

REST API for Turaco Ventures (domestic tourism, Pakistan): content, leads,
quotations, bookings, trip expenses and offline payments. Requirements:
docs/milestones/. Standards: docs/STANDARDS.md. Specs: docs/specs/.
Progress: docs/PROGRESS.md.
The owner is a frontend developer new to backend work. In your final summary,
explain any non-obvious backend choice in one or two plain sentences, and
prefer simple, conventional solutions over clever ones.

## Project map (read once)

Two repos, no monorepo: `turaco-api` (NestJS) and `turaco-web` (Next.js), side by side on the owner's machine. For every slice the API is built first; the web repo then syncs `openapi.json` and generates its client.
Milestones: M0 foundations; M1 public website and lead capture (go-live #1); M2 authentication, roles and admin shell; M3 content (destinations, trips, hotels, transport, vendors); M4 leads and quotations (PDF, share link, WhatsApp text); M5 customer account and booking requests; M6 trip operations and finance (expenses, payments, receipts, profit and loss); M7 hardening and launch; M8 interactive experience (web only, on hold); M9 owner requests (built; shared: milestones/M9-owner-requests.md).
The current milestone and next task are in docs/PROGRESS.md. Prompts the owner uses: docs/prompts/README.md.

## Documents (owner, January 2nd, 2027)

Three folders side by side: this repo, the other repo and `turaco-ventures-docs` (shared). In documents, paths start with
`api:`, `web:` or `shared:`. Each fact is written in one place: what only this app needs stays here, what both need is shared.
When a slice is finished, in the same turn:

- its line in `docs/PROGRESS.md` (one line, no history) and its spec in `docs/specs/M<number>/`;
- `shared: TEST-FLOW.md` when a person can see or do something new;
- `shared: MY-CHECKLIST.md` when something must be done by hand;
- `shared: PROJECT.md` or `shared: SETUP.md` for a new module, role, service or important decision.

## Commands (npm only, never pnpm or yarn)

- Install: `npm install` (CI uses `npm ci`)
- Dev server: `npm run start:dev`
- Lint: `npm run lint` Format check: `npm run format:check`
- Typecheck: `npm run typecheck`
- Unit tests: `npm run test:unit` All tests: `npm test`
- HTTP (e2e) tests: `npm run test:e2e` Coverage: `npm run test:coverage`
- New migration: `npx prisma migrate dev --name <short_name>`
- Generate Prisma client: `npx prisma generate`
- Seed: `npx prisma db seed` Browse data: `npx prisma studio`
- Export OpenAPI spec to openapi.json: `npm run openapi:export`
- Full local gate before pushing: `npm run ci:local` (lint, format check, typecheck, all tests, OpenAPI drift check)

Lint, typecheck and tests must pass before you say a task is done.

## Workflow (mandatory)

1. No spec, no work. Every task needs docs/specs/<milestone>/<id>-<slug>.spec.md with
   "Status: approved". If it is missing, draft it from
   docs/specs/_TEMPLATE.spec.md (all required sections; extras allowed) and
   stop for approval.
   Keep specs short and plain (60 to 120 lines, say each thing once, what not
   how): the writing rules in docs/specs/README.md.
2. Strict TDD: write the failing test, run it and confirm it fails for the
   right reason, write the minimum code to pass, then refactor. Skills:
   tdd-cycle, new-nest-feature-module. A bug fix starts with a test that
   reproduces it.
3. Test-first exemptions (spec says "Tests: n/a"): config and dependency
   changes, generated code, docs.
4. Never use `--no-verify`. If a git hook fails, fix the cause.
5. Commit messages: Conventional Commits, for example `feat(hotels): add admin endpoints`.

## Stack

NestJS, TypeScript strict, PostgreSQL (Neon), Prisma, Better Auth,
class-validator DTOs, @nestjs/swagger, @nestjs/throttler, Vitest + Supertest.

## Code rules

- This is an ESM project: relative imports end in `.js` (`import { X } from './x.js'`), even in `.ts` files and tests.
- The Prisma client is generated into src/generated/prisma (git-ignored, never edit it). Import it from there.
- Lint is oxlint (`oxlint.json`); tests are Vitest + Supertest.
- One feature = one module folder: module, controller, service, dto/,
  and a pure <feature>.logic.ts when there are rules or calculations.
- Controllers are thin: validate, authorize, call one service method, return a
  response DTO. No business logic and no Prisma in controllers.
- *.logic.ts files are pure: no Nest, no Prisma, no I/O. Unit test them first.
- Return response DTOs, never Prisma models.
- Every request body uses a DTO with validation. Global ValidationPipe uses
  whitelist: true.
- Every non-public route has a guard and @Roles(...). Permissions live only in
  src/auth/permissions.ts. Every role gets an allowed or forbidden test.
- /me routes always filter by the logged-in user. Never accept a userId from
  the client.
- Money is whole PKR integers. Totals are always calculated on the server in
  src/quotations/pricing.ts. Never trust a total from the client. Quotation
  items store a snapshot of name and price.
- Money-changing writes and sequence numbers (QT-, RC-) run inside a
  database transaction.
- Dates are stored and returned as UTC ISO strings. Human-readable text (PDFs,
  WhatsApp text, receipts, emails) shows dates like "May 12th, 2026" through
  the one formatDate helper in src/common/format.
- Soft delete (deletedAt) for business data. Never hard delete payments,
  expenses or quotations.
- Use the response, error and pagination shapes from the requirements doc
  (section 8).
- Every controller method has Swagger decorators so the frontend client
  generates cleanly. Run npm run openapi:export after endpoint changes.
- Public endpoints: throttled, validated, never return unpublished data.
- Schema changes only through Prisma migrations. Never edit an applied migration.
- Size limits (oxlint): controllers 150 lines, services 300, other files 250,
  functions 50 lines, complexity 10, no nested ternaries.

## Tests

- Co-locate unit tests: x.logic.spec.ts next to x.logic.ts.
- HTTP tests live in test/ and run against the test databases only: four files
  at once, each on its own database, made by the run itself (M9-13). Never
  start two HTTP runs at the same time. `TEST_GROUPS=1` runs one at a time.
- Full run (M4-09): before saying a task is done, run the full `npm test`
  against the local test database (docs/SETUP-LOCAL-TEST-DB.md). If the local
  Postgres is not running (the HTTP tests cannot connect), run
  `npm run test:unit` plus the slice's own HTTP files
  (`npm run test:e2e -- <files>`) and say in the summary that the full HTTP
  suite is left to CI.
- Test the real database; do not mock Prisma for data rules. Mock only
  external services (storage, email, Turnstile) and time.
- No it.skip, no .only.

## Boundaries

- Never run destructive database commands (migrate reset, db push --force-reset,
  DROP, TRUNCATE) against anything except the local development or test database.
- Never connect to or print production credentials. Use the config module and
  .env.example; no secrets in code.
- Do not add dependencies without asking.
- Do not change files outside the module named in the task.
- If the Prisma schema must change, state the migration name and its impact
  before applying it.

## Working style

- Give a short plan first for changes that touch more than one module.
- Finish with a 5-line summary: what changed, tests added, what you assumed,
  and which endpoints the frontend can now use.
