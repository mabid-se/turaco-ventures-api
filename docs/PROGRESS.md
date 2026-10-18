# Progress (turaco-api)

## Done

- M0-01 scaffold and tooling: project, tooling, hooks and Neon dev database connection verified. Spec `docs/specs/M0-01-scaffold-and-tooling.spec.md`, branch `app-setup`.
- M0-02 config and env validation: startup validates `NODE_ENV`, `PORT` and the database/CORS variables with Zod (pure logic in `src/config`), the app refuses to start on a bad value without printing secrets, `main.ts` listens on the validated port, and `.env.example` documents every variable. Unit tests: 19 passing; e2e: 1 passing. Spec `docs/specs/M0-02-config-and-env-validation.spec.md`, branch `app-setup`.

## Next

- Start M0-03 Prisma and test database with Prompt A in `docs/prompts/README.md`.
- Then M0-04 global validation, errors and logging.

## Decisions and known issues

- Neon project `turaco-ventures` is in `us-east-2` (far from Pakistan); consider recreating it in Singapore while it is empty.
- Node 24.13.1 is slightly older than the Nest CLI wants (`^24.15.0`); everything works, update when convenient.
- `npm audit` shows 5 dev-only findings from `@nestjs/mau` (Nest scaffold); runtime dependencies have none.
- Env validation (M0-02) requires `NODE_ENV`, and in development/production also `DATABASE_URL`, `DIRECT_URL` and `CORS_ORIGINS`; the app refuses to start if any is missing or invalid. `.env` was updated by the owner and `.env.example` now documents all six variables.
- `openapi:export` still runs without a database: the config module treats the `openapi:export` npm script as a relaxed "openapi-export" mode, detected through `npm_lifecycle_event`. This is a temporary heuristic; M0-05 replaces it with an explicit flag.
- `openapi.json` drifts from the export command's output: `npm run openapi:export` writes expanded JSON while the committed file is Prettier-collapsed. Left untouched here; M0-05's CI drift check must settle the formatting (run Prettier after exporting, or commit the raw export output).
