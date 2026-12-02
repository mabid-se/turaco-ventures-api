---
name: tdd-cycle
description: Strict red-green-refactor workflow for the API. Use for every task that adds or changes behavior, after the spec is approved.
---

# TDD cycle (API)

## When to use

Every task with an approved spec in docs/specs/. Exempt only when the spec says
"Tests: n/a" (config, dependencies, generated code, docs).

## Steps

1. Read the spec. List one test per acceptance criterion, plus one allowed and
   one forbidden test per role for every endpoint, under "Test evidence" in the
   spec, before writing any test code.
2. Choose the level:
   - rules and calculations: unit tests on the pure *.logic.ts file
   - endpoints: Supertest HTTP tests against the test database
   - permissions: one allowed and one forbidden case per role
3. RED: write the tests only. Run them (`npm run test:unit` or
   `npm run test:e2e -- <file>`). Confirm every new test fails because the
   behavior is missing, not because of a typo or bad import. Paste the failing summary under "Test evidence"; after GREEN paste the passing one.
4. GREEN: write the least code that passes (migration, DTOs, service, controller).
5. REFACTOR: tidy with tests green; apply docs/STANDARDS.md (thin controllers,
   pure logic extracted, file size limits).
6. Repeat per acceptance criterion. Then run `npm run lint`, `npm run typecheck`,
   `npm test` and `npm run openapi:export`.
   Full run (M4-09): `npm test` runs against the local test database
   (docs/SETUP-LOCAL-TEST-DB.md). If the local Postgres is not running (the
   HTTP tests cannot connect), run `npm run test:unit` plus the slice's own
   HTTP files (`npm run test:e2e -- <files>`) and say in the summary that the
   full HTTP suite is left to CI.

## Rules / Do not

- Never write production code that no failing test demands.
- Never edit a test to make it pass unless the spec changed. If the spec is
  wrong, stop and report.
- Use the real test database for data rules. Mock only external services
  (storage, email, Turnstile) and time.
- Tests must refuse to run if the database name does not end in "_test".
- Each test creates its own data with factories; no test depends on another.
- A bug fix starts with a test that reproduces the bug.
- No it.skip, no .only.

## Checklist before finishing

- Each acceptance criterion maps to a passing test; every role is covered
- New tests were seen failing first
- Lint, typecheck, tests and the OpenAPI export are done
