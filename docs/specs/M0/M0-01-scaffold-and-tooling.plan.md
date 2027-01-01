# M0-01 Implementation plan

Spec: `docs/specs/M0/M0-01-scaffold-and-tooling.spec.md` (start only after its Status is `approved` and the open questions are answered).
Branch: `app-setup`. Shell: PowerShell on Windows (the guide's `mkdir -p` becomes `New-Item -ItemType Directory -Force`).

## Who does what

| Part                                                                                               | Owner | Agent                 |
| -------------------------------------------------------------------------------------------------- | ----- | --------------------- |
| Neon project, `dev` branch, `turaco_dev` and `turaco_test` databases, connection strings in `.env` | You   | never sees the values |
| GitHub remote and first push                                                                       | You   | prepares the commands |
| Scaffold, packages, config files, hooks, folders, verification                                     |       | Agent                 |

## Phase 0: preconditions (you)

1. Node and npm are fine here (Node 24.13.1, npm 11.8.0). No action.
2. Create the Neon `turaco` project, treat the default branch as production, create branch `dev`, create `turaco_dev` and `turaco_test`. Copy the pooled and direct strings.
3. Answer the open questions in the spec, then set `Status: approved` and add `Approved: <date>`.
4. Create the GitHub repo if it does not exist (the `origin` remote already points at one; check that it is the right one).

## Phase 1: scaffold (agent)

1. Generate in a temp folder, not here: `npx @nestjs/cli@latest new turaco-api --package-manager npm --strict --skip-git` inside `C:\Users\abidc\AppData\Local\Temp\opencode`.
2. Copy everything except `.git` and `node_modules` into the repo root. Never overwrite `docs/`, `.agents/` or `AGENTS.md`. If a file clashes (`README.md`, `.gitignore`), the guide's version wins.
3. Set `"name": "turaco-api"` in `package.json`. Skip `git init` and `git branch -M main` (the repo exists).

## Phase 2: guide section 2 fixes (agent)

1. `src/main.ts`: port `3000` becomes `4000`.
2. `test/app.e2e-spec.ts`: delete `import { App } from 'supertest/types';`, change `INestApplication<App>` to `INestApplication`.

## Phase 3: packages (agent)

Exactly the two `npm install` lines in guide section 3 (runtime and dev). If npm blocks install scripts, approve only `prisma` and `@prisma/engines`. No other package is added.

## Phase 4: Prisma init (agent)

1. `npx prisma init --output ../src/generated/prisma`.
2. `prisma/schema.prisma`: generator `prisma-client` with output `../src/generated/prisma`, datasource `postgresql`, no models.
3. `prisma.config.ts`: datasource URL from `env('DIRECT_URL')`. If Prisma generated something different, change only the URL line.

## Phase 5: environment files (agent and you)

1. Agent writes `.env.example` with `PORT`, `DATABASE_URL`, `DIRECT_URL`, `TEST_DATABASE_URL` and placeholder values only.
2. You copy it to `.env` and paste the real Neon strings. The agent never reads or prints `.env`.

## Phase 6: configuration files (agent)

Create or replace, copying content from the guide: `package.json` scripts and `engines`, `.nvmrc` (`24`), `oxlint.json`, `.prettierrc`, `.gitignore`, `commitlint.config.mjs`, `.lintstagedrc.json`, `src/common/swagger.ts`, `src/tools/export-openapi.ts`. Then `npx husky init` and write the three hook files (`pre-commit`, `commit-msg`, `pre-push`) exactly as in the guide. If the spec's question 4 is approved, add `.gitattributes`.

## Phase 7: skeleton and docs (agent)

1. Create the folders with `New-Item -ItemType Directory -Force` and add `.gitkeep` to the empty ones (Git ignores empty folders): `src/common`, `src/config`, `src/prisma`, `src/auth`, `src/public`, `prisma`, `test/helpers`, `test/factories`.
2. Replace `README.md` with two lines: project name and "see docs/ and AGENTS.md".
3. Run `npm run format` once.

## Phase 8: verify against the spec (agent)

Run in this order and paste real output (credentials masked) into the spec's Test evidence:

1. AC-1: `npm ci`, list lockfiles, check `engines` and `.nvmrc`.
2. AC-2: `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`.
3. AC-3: start `npm run start:dev` in the background, `curl http://localhost:4000`, stop it.
4. AC-4: `npm run openapi:export` with `DATABASE_URL` unset; confirm `openapi.json` is valid JSON.
5. AC-8 (needs your `.env`): `npx prisma migrate status`. If it cannot connect, report it and continue; do not mark AC-8 passed.
6. AC-9 and AC-10: `git check-ignore`, read `.env.example` and `.husky/pre-push`, `Test-Path` each required path.
7. AC-5 to AC-7 last, because they commit: stage `src/bad.ts`, try `git commit -m "feat: bad"` (must fail), delete the file and run `git reset`; try `git commit -m "added stuff"` (must fail); then the good commit below. Never use `--no-verify`.

Known risks to watch (fix only configuration, list each fix):

- `openapi:export` runs `node dist/tools/export-openapi.js`; the output path can be `dist/src/tools/...` if the build root differs. Adjust the script, not the layout.
- Windows line endings: if `format:check` complains about CRLF, add `.gitattributes` (question 4) rather than reformatting by hand.
- The scaffold's `vite-tsconfig-paths` notice is harmless.
- Once M0-02 adds env validation, `openapi:export` must still work without a database (M0-05 handles this; noted so it is not forgotten).

## Phase 9: wrap up (agent)

1. Update `docs/PROGRESS.md`: Done = M0-01; Next = M0-02 (Prompt A with the sentence in `docs/prompts/README.md`).
2. Set the spec Status to `implemented` only if every AC passed; otherwise leave `approved` and list failures.
3. Commit with `chore(setup): add project scaffold and tooling` (mention `M0-01` in the body). Leave your unrelated working-tree changes (PDFs, `.claude/`) out of this commit unless you say otherwise.
4. Final reply: the 5-line summary from `AGENTS.md`.

## Hand-off to you

- Review the diff against the spec, then push: `git push -u origin app-setup` and open a pull request to `main`.
- Next prompt: Prompt A for `M0-02-config-and-env-validation` in a fresh chat.
