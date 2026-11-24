<!-- Extracted from section 16 of docs/requirements-full.md. Numbering is kept (for example 16.5). -->

## 16. Engineering standards (mandatory)

This file is the full set of engineering standards. `AGENTS.md` holds the short version.. The rules the owner set for the project (npm, strict TDD, pre-commit hooks, spec-first) apply here. Items marked **(suggested)** are proposals for the backend that the owner can accept or change.

### 16.1 Package manager: npm

- npm is the only package manager. Commit `package-lock.json`. Do not commit `pnpm-lock.yaml` or `yarn.lock`.
- CI installs with `npm ci`. Pin the Node version in `.nvmrc` and `package.json` `engines`.
- One-off tools run with `npx` (for example `npx prisma migrate dev`, `npx nest g resource hotels`).
- Add dependencies only with the owner's approval, and say why in the spec.
- Scripts every repo must have:

| Script                    | Command (idea)                                                                                        | Used by                             |
| ------------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `start:dev`               | `nest start --watch`                                                                                  | developer                           |
| `build` / `start:prod`    | `nest build` / `node dist/main`                                                                       | CI, hosting                         |
| `lint`                    | `oxlint -c oxlint.json src/ test/ --deny-warnings`                                                    | hook, CI                            |
| `format` / `format:check` | `prettier --write .` / `prettier --check .`                                                           | hook, CI                            |
| `typecheck`               | `tsc --noEmit`                                                                                        | hook, CI                            |
| `test:unit`               | `vitest run` (files named `*.spec.ts`; pure logic, no database)                                       | hook (related), pre-push, CI        |
| `test:e2e`                | `vitest run --config ./vitest.config.e2e.ts` (files named `*.e2e-spec.ts`; HTTP tests, test database) | CI, slice end                       |
| `test`                    | runs both                                                                                             | CI, slice end                       |
| `test:coverage`           | `vitest run --coverage`                                                                               | CI                                  |
| `openapi:export`          | writes `openapi.json`                                                                                 | after endpoint changes, CI check    |
| `db:migrate:test`         | `prisma migrate deploy` against the test database                                                     | test setup                          |
| `prepare`                 | `husky`                                                                                               | installs git hooks on `npm install` |

### 16.2 Strict test-driven development

**The rule:** no production code exists unless a failing test demanded it. Every task follows red, green, refactor (skill `tdd-cycle`), and every task starts from an approved spec (section 17).

| Level       | Tool               | What it covers                                                                                | Database           | Mocks allowed                                          |
| ----------- | ------------------ | --------------------------------------------------------------------------------------------- | ------------------ | ------------------------------------------------------ |
| Unit        | Vitest             | `*.logic.ts` (pricing, rate selection, summaries, formatting)                                 | none               | none                                                   |
| HTTP (e2e)  | Vitest + Supertest | Endpoints through the real Nest app: validation, guards, roles, services, Prisma              | real test database | external services (storage, email, Turnstile) and time |
| Permissions | Vitest + Supertest | One allowed and one forbidden case per role per endpoint                                      | real test database | same                                                   |
| Migrations  | CI                 | A fresh database migrates from zero with `prisma migrate deploy` and the HTTP tests then pass | fresh database     | n/a                                                    |

Rules:

1. **Acceptance criteria become tests.** Each `AC-n` has at least one test, and the spec's Test evidence section lists them.
2. **See it fail first,** for the right reason (missing behavior, not a typo).
3. **Minimum code to pass,** then refactor with tests green.
4. **Do not mock Prisma for data rules (suggested).** Mocked database tests pass while real queries fail. Use the real test database and keep the pure logic in `*.logic.ts` files so most rules are tested without any database.
5. **The test database is separate and protected.** Use a Neon branch (or local Postgres) named with a `_test` suffix. The test setup refuses to run if the database name does not end in `_test`, so a wrong connection string can never wipe real data.
6. **Isolation:** each test file resets the tables it uses (truncate in the setup) and builds its own data with factories. No test depends on another.
7. **Fakes for outside services:** storage presigner, email sender, Turnstile verifier and the clock are replaced by fakes in the test module. PDF generation runs for real; tests check it returns a PDF containing the quote or receipt number and the formatted date.
8. **Auth helper:** a test helper signs in as each role (`super_admin`, `sales`, `operations`, `accounts`, `customer`) so permission tests stay short.
9. **Bug fix = reproduce first.** Write the failing test, then fix.
10. **No `it.skip` and no `.only`.**
11. **Coverage as a floor (suggested):** 90% on `*.logic.ts` files, 80% overall. Coverage never replaces review of test quality.
12. **Exempt from test-first** (spec says "Tests: n/a"): config and dependency changes, generated code, documentation.
13. **Money and sequence numbers need concurrency tests:** two simultaneous payments must get different receipt numbers (`RC-2026-0001`, `RC-2026-0002`).

### 16.3 Git hooks (Husky + lint-staged + Prettier)

Same base as the frontend, adapted to the backend.

| Hook         | What runs                                                                                                                            | Why                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| `pre-commit` | `lint-staged` (Prettier, oxlint, related unit tests, Prisma format and validate when the schema is staged), then `npm run typecheck` | Fast feedback; typecheck needs the whole project                                 |
| `commit-msg` | `commitlint` with the conventional config                                                                                            | Readable history (`feat(leads): add create endpoint`)                            |
| `pre-push`   | `npm run test:unit`                                                                                                                  | Catches logic bugs before CI. HTTP tests need the test database, so CI runs them |

```
# .husky/pre-commit
npx lint-staged
npm run typecheck

# .husky/commit-msg
npx --no -- commitlint --edit "$1"

# .husky/pre-push
npm run test:unit
```

```
// .lintstagedrc.json
{
  "*.ts": [
    "prettier --write",
    "oxlint -c oxlint.json --deny-warnings",
    "vitest related --run --passWithNoTests"
  ],
  "prisma/schema.prisma": ["npx prisma format", "npx prisma validate"],
  "*.{js,json,md,yml,yaml}": ["prettier --write"]
}
```

Rules:

- **Never bypass with `--no-verify`.** A failing hook is fixed, not skipped.
- Keep `pre-commit` under about 30 to 60 seconds.
- **CI repeats every check** and adds what hooks cannot do: HTTP tests against the test database, migration from an empty database, `npm audit --audit-level=high` **(suggested)**, and a check that `openapi.json` matches the code (run `npm run openapi:export`, then fail if `git diff` is not empty). Set `HUSKY=0` in CI.
- Never commit `.env` files; only `.env.example`. **(suggested)** Add a secret scan such as gitleaks to CI (verify current setup).

### 16.4 Dates in generated text

- **API JSON** always uses UTC ISO 8601 strings (for example `2026-05-12T09:30:00Z`); dates without a time (departure date) use a plain `YYYY-MM-DD` date type.
- **Human-readable text generated by the API** uses the same format as the web app: **`May 12th, 2026`**, Pakistan time. This covers quotation PDFs, payment receipts, WhatsApp highlight text and emails.
- One helper only: `formatDate()` in `src/common/format/`, with the same test cases as the frontend (section 13.4 of the frontend document): ordinal suffixes (1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st, 22nd, 23rd, 31st), a timestamp near midnight UTC that falls on the next day in Pakistan, a date-only value that does not shift.
- Companion formats (assumptions): time `3:30 PM`; range `May 12th, 2026 - May 17th, 2026`.
- **Open question:** Urdu WhatsApp text and Urdu PDF content. Assumed for now: dates stay in the English format inside Urdu text. Confirm before M4.

### 16.5 Layering and size limits **(suggested)**

| Layer      | File                      | Contains                                                                     | Must not contain                                                  |
| ---------- | ------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Controller | `<feature>.controller.ts` | Routes, DTO validation, `@Roles`, Swagger decorators, one service call       | Business rules, Prisma                                            |
| Service    | `<feature>.service.ts`    | Orchestration: load data with Prisma, call logic, save, map to response DTOs | Long calculations (move to logic)                                 |
| Logic      | `<feature>.logic.ts`      | Pure functions: pricing, rate selection, status transitions, summaries       | Nest, Prisma, I/O, dates from the system clock (pass the date in) |
| DTOs       | `dto/*.ts`                | Request and response shapes, validation, Swagger metadata                    | Logic                                                             |

This mirrors the frontend's UI and logic split: the rules that matter (money, statuses) sit in pure functions that are fast to test and easy for an agent to get right.

Size limits (oxlint, adjustable): controller 150 lines, service 300, any other file 250, function 50 lines, cyclomatic complexity 10, at most 4 parameters (use an object), no nested ternaries.

```json
// oxlint.json (verified: each rule fires on a deliberately bad file)
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["typescript", "unicorn", "oxc", "import", "node", "vitest"],
  "env": {
    "node": true
  },
  "rules": {
    "typescript/no-explicit-any": "error",
    "typescript/no-floating-promises": "error",
    "no-nested-ternary": "error",
    "no-console": "error",
    "complexity": [
      "error",
      {
        "max": 10
      }
    ],
    "max-lines-per-function": [
      "error",
      {
        "max": 50,
        "skipBlankLines": true,
        "skipComments": true
      }
    ],
    "max-lines": [
      "error",
      {
        "max": 250,
        "skipBlankLines": true,
        "skipComments": true
      }
    ],
    "vitest/no-disabled-tests": "error",
    "vitest/no-focused-tests": "error",
    "max-params": [
      "error",
      {
        "max": 4
      }
    ]
  },
  "overrides": [
    {
      "files": ["**/*.controller.ts"],
      "rules": {
        "max-lines": [
          "error",
          {
            "max": 150,
            "skipBlankLines": true,
            "skipComments": true
          }
        ]
      }
    },
    {
      "files": ["**/*.service.ts"],
      "rules": {
        "max-lines": [
          "error",
          {
            "max": 300,
            "skipBlankLines": true,
            "skipComments": true
          }
        ]
      }
    },
    {
      "files": ["**/*.spec.ts", "**/*.e2e-spec.ts", "test/**"],
      "rules": {
        "max-lines-per-function": "off",
        "max-lines": "off",
        "no-console": "off"
      }
    },
    {
      "files": ["**/*.logic.ts"],
      "rules": {
        "no-restricted-imports": [
          "error",
          {
            "patterns": [
              {
                "group": ["@nestjs/*", "@prisma/*", "**/prisma/*"],
                "message": "Logic files must stay pure."
              }
            ]
          }
        ]
      }
    }
  ]
}
```

Note: `typescript/no-floating-promises` needs type-aware linting in oxlint; if it does nothing in your setup, `tsc --noEmit` and code review cover it. The `$schema` path only works after `npm install`.

### 16.6 Database and naming conventions **(suggested)**

- Prisma models are singular PascalCase (`TripDay`), mapped to snake_case tables with `@@map("trip_day")`, matching section 6.
- Ids are UUIDs. Every table has `createdAt`, `updatedAt` and (for business data) `deletedAt`.
- Timestamps use `@db.Timestamptz(3)` (UTC, with time zone); date-only fields use `@db.Date`.
- Money is `Int` (whole PKR). Statuses and categories are Prisma enums.
- Indexes on every foreign key and on every column used for filtering or sorting; unique constraints for slugs, quotation numbers and receipt numbers.
- Never edit an applied migration; create a new one. A destructive migration (drop column, drop table) needs a line in the spec and an explicit owner OK.
- Seed scripts are idempotent (safe to run twice).
- Money-changing writes run in one `prisma.$transaction`. Sequence numbers (`QT-`, `RC-`) are generated inside the transaction with a unique constraint and a retry on conflict.
- Transactions use the shared limits set once in `PrismaService` (`TRANSACTION_LIMITS`: 10 seconds to start, 15 to run; M0-11). Do not pass `maxWait` or `timeout` to a single `$transaction` unless its spec says why.

### 16.7 API conventions to enforce in tests

- Response, error and pagination shapes from section 8; one test per endpoint checks the shape.
- Error codes live in one constants file; messages never leak internals.
- Every endpoint has Swagger decorators; `openapi.json` is regenerated and committed; CI fails on drift.
- Public endpoints are throttled and never return unpublished data or hidden prices.

### 16.8 Security and dependencies **(suggested)**

- `npm audit --audit-level=high` in CI; update dependencies regularly in small, separate commits.
- No secrets in logs or error messages; no personal data (phone, email) in logs.
- Application database user has only the permissions it needs; production credentials never live on a laptop that runs an agent.
- Environment variables validated at startup; the app refuses to start if any is missing.

### 16.9 Review checklist for every slice

- [ ] An approved spec existed before work started
- [ ] Tests written first and seen failing; each acceptance criterion and each role has a test
- [ ] npm only; the lockfile changed only if dependencies changed (and the spec said why)
- [ ] Controllers thin; rules in `*.logic.ts`; file and function sizes within limits
- [ ] DTO validation, guards and Swagger decorators on every endpoint; `openapi.json` regenerated
- [ ] Money as integers, totals calculated on the server; money writes in transactions
- [ ] Dates in generated text use `May 12th, 2026` through `formatDate`
- [ ] Migration reviewed; no applied migration edited; no destructive command outside local or test
- [ ] Lint, typecheck and tests pass; hooks were not bypassed
- [ ] `docs/PROGRESS.md` updated and spec set to `implemented`
