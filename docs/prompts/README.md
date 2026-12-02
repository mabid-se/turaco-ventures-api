# Prompts for the agent (turaco-api)

Copy a prompt into a **fresh chat** in VS Code (Copilot agent mode or Antigravity). Fill the `<...>` parts. One prompt, one task, one chat. After the agent answers, read its reply, fix the spec or the prompt if something is off, and only then move on.

## The order of work in M0 (both repos)

| Step | Repo      | What                                                              | Why this order                                           |
| ---- | --------- | ----------------------------------------------------------------- | -------------------------------------------------------- |
| 1    | api       | Prompt 0, then Prompt 1 (M0-01 verification)                      | Proves the setup works                                   |
| 2    | web       | Prompt 0, then Prompt 1 (M0-01 verification)                      | Proves the setup works                                   |
| 3    | api       | M0-02, M0-03, M0-04 (config, database, errors)                    | Independent of the web repo                              |
| 4    | web       | M0-02 (format helpers) and M0-07 (design system, mockups)         | Independent of the API; can run while step 3 runs        |
| 5    | api       | M0-05 (Swagger and OpenAPI export), M0-06 (health endpoint)       | Produces `openapi.json`                                  |
| 6    | web       | M0-03 (API client)                                                | Needs `openapi.json` and the health endpoint from step 5 |
| 7    | web       | M0-04 (layouts), M0-05 (shared components), M0-06 (Maestro spike) | Need the design system from step 4                       |
| 8    | api + web | API M0-07, web M0-08 (CI and deploy)                              | Last, because they check everything                      |

The general rule for every later milestone is in `docs/milestones/README.md` under "Which repo first".

## Prompt 0: orientation (read-only, run once per repo)

This tells the agent what the project is and what we will do. It changes no files.

```
You are working on turaco-api, the NestJS REST API for Turaco Ventures, a domestic tourism company in Pakistan (school, college and university trips, family, honeymoon and corporate trips, plus transport and hotel bookings). I am the owner and a frontend developer, new to backend work.
Read in this order: AGENTS.md, docs/PROGRESS.md, docs/milestones/README.md, docs/milestones/M0-foundations.md, docs/specs/README.md, docs/reference/overview-and-decisions.md. Skim docs/STANDARDS.md.
Do not change any file and do not write code.
Reply with:
1. Five lines: what the product is, who uses it, and how the two repos (turaco-api and turaco-web) work together.
2. The milestones M0 to M7 in one line each, and the one we are in.
3. Our working rules in five bullets.
4. The M0 slices in the order you would do them, marking those that depend on the other repo.
5. Anything in this repo that differs from docs/SETUP-M0.md. Check by running: node -v, npm -v, npm run lint, npm run typecheck, npm test, and by reading package.json scripts.
6. At most five questions you need answered before M0-02.
```

## Prompt 1: verify the manual setup (slice M0-01)

```
Read AGENTS.md, docs/STANDARDS.md, docs/SETUP-M0.md and docs/specs/_TEMPLATE.spec.md. Use skill write-spec.
Draft docs/specs/M0-01-scaffold-and-tooling.spec.md. I did this setup by hand, so the spec is a verification spec with "Tests: n/a (configuration)". Its acceptance criteria are the checks in section "Proof checklist" of docs/SETUP-M0.md. I approve this spec now: set Status to approved and write today's date as the approval date.
Then run every check and paste the real output under Test evidence. For the bad-commit checks, create the bad file, try to commit, record the message, then remove the file and run git reset. Never use --no-verify.
Fix only configuration problems you find, and list each fix. Do not add dependencies or features.
Set Status to implemented only if every check passes; otherwise leave it approved and list what failed. Update docs/PROGRESS.md and commit on a branch named chore/m0-01-scaffold with a Conventional Commit message.
```

## Prompt A, B and C (every other slice)

**Prompt A: write the spec**

```
Read AGENTS.md, docs/STANDARDS.md, docs/milestones/<milestone file> and docs/specs/_TEMPLATE.spec.md.
Use skill write-spec. Draft docs/specs/<id>-<slug>.spec.md for: <one slice, one sentence>.
Fill every required section of the template (same headings, same order). Add extra sections when useful.
Put unknowns under "Open questions" and ask me about them in your reply instead of guessing.
Do not write tests or code.
```

Read the draft, answer the questions, then change `Status: draft` to `Status: approved` yourself.

**Prompt B: implement (after the spec is approved)**

```
Read AGENTS.md and docs/specs/<file>. Use skills tdd-cycle and new-nest-feature-module (plus <others>).
Implement strictly test first: failing tests, then minimum code, then refactor.
Only change <folders>. No new dependencies. Follow the pattern in <example file>.
Before replying run npm run lint, npm run typecheck, npm test and npm run openapi:export.
Full run (M4-09): npm test runs against the local test database (docs/SETUP-LOCAL-TEST-DB.md). If the local Postgres is not running (the HTTP tests cannot connect), run npm run test:unit plus the slice's own HTTP files (npm run test:e2e -- <files>) and say in the summary that the full HTTP suite is left to CI.
Reply with: a 5-line summary in plain words (explain any non-obvious backend choice), the endpoints now available to the frontend, the tests (red then green) and anything you assumed.
```

**Prompt C: change or fix**

```
Read docs/specs/<file>. Change: <one thing>. Update the spec first, then the tests, then the code.
```

If the agent goes wrong: revert to the last commit, tighten the spec or the prompt, start a fresh chat. If the same mistake happens twice, add one line to `AGENTS.md` or the relevant skill.

## The M0 slices for Prompt A (API)

| Slice                                  | One sentence for Prompt A                                                                                                                                                                                                                                                    | Needs                 |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| M0-02-config-and-env-validation        | A config module that validates environment variables with zod at startup (PORT, DATABASE_URL, DIRECT_URL, TEST_DATABASE_URL, CORS_ORIGINS, NODE_ENV); the app refuses to start when something is missing or wrong; .env.example documents every variable                     | nothing               |
| M0-03-prisma-and-test-database         | PrismaService using the @prisma/adapter-pg adapter, a first small model with its migration, seed.ts, test helpers, a test setup that throws when the database name does not end in _test, and the db:migrate:test script                                                     | M0-02, Neon databases |
| M0-04-global-validation-errors-logging | Global ValidationPipe (whitelist: true), one exception filter that produces the single error shape from the requirements, request logging, helmet, CORS from config, and throttling defaults                                                                                 | M0-02                 |
| M0-05-swagger-and-openapi-export       | Swagger UI at /api/docs, JSON at /api/docs-json, the openapi:export script writing openapi.json, and a CI check that fails when openapi.json is out of date                                                                                                                  | M0-04                 |
| M0-06-health-endpoint                  | GET /api/v1/health that checks the database and returns a small JSON status, documented in Swagger, with HTTP tests including a database-down case                                                                                                                           | M0-03, M0-05          |
| M0-07-docker-and-deploy-pipeline       | A Dockerfile, a GitHub Actions workflow (npm ci, lint, format check, typecheck, unit and HTTP tests, migration from an empty database, openapi drift check, npm audit) and deploy to the host we choose together (ask me; see docs/reference/environments-and-deployment.md) | everything above      |

Prompt B for the API uses `new-nest-feature-module`; for example "Use skills tdd-cycle and new-nest-feature-module".

Every API reply ends with the endpoints that are now ready for the frontend and the reminder to run `npm run api:sync` and `npm run api:generate` in turaco-web.

## After M0: starting M1 (API)

```
Read AGENTS.md, docs/PROGRESS.md and docs/milestones/M1-public-api-and-lead-capture.md.
Propose the order of the M1 slices as a table (id, one sentence, needs). Mark which ones the web app needs first.
Do not write specs, tests or code.
```
