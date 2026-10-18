---
name: api-tests
description: Write Supertest HTTP tests against the real test database with per-role sign-in helpers and factories. Use for every endpoint from M2 onward.
---

# API tests

## When to use
Any test that goes through the Nest app over HTTP. Files are named `*.e2e-spec.ts` in test/ and run with `npm run test:e2e`.

## Setup facts
- Tests use the database whose URL is TEST_DATABASE_URL. The test setup throws if the database name does not end in `_test`.
- Mock only external services (storage, email, Turnstile) and time.
- Source files use ESM imports with `.js` extensions, also in tests.

## Steps
1. Use the shared helpers in test/helpers: `createTestApp()`, `signInAs(role)` (returns a supertest agent with a valid session), and factories in test/factories (`makeHotel()`, `makeLead()`, ...). Each factory writes through Prisma and returns the row.
2. Reset data between tests with the helper that truncates tables in the test database only (never anywhere else).
3. Each test creates its own data; no test depends on another.
4. Cover per endpoint: happy path, validation error, 401, each role allowed or forbidden, 404, and the business rule of the spec.
5. Assert the response shape against the documented DTO: `{ data, meta }` for lists, the single error shape for errors.
6. Run one file with `npm run test:e2e -- test/<file>`.

## Do not
- Mock Prisma for data rules.
- Share state between tests or rely on test order.
- Use it.skip or .only.

## Checklist before finishing
- Every role is covered on every new endpoint
- The suite passes twice in a row (no order dependence)
