# Milestone 0 setup guide (turaco-api)

> **M0 history (M7-07).** This is how the project was first created in M0, kept as a record. To set up a
> machine today, follow `README.md` instead.

You create the project, install the packages and connect the database by hand. This saves agent credits and takes about 60 to 90 minutes, mostly waiting for installs and clicking through the Neon dashboard. Every command and config file below was run on a clean machine before it was written here, except the parts marked **not verified** (the Prisma engine download and the Neon dashboard could not be reached from the test machine; those steps follow the official Prisma 7 NestJS guide and need your attention).

## What this covers (and what it does not)

| Done by you now                                                       | Left for the agent (M0 slices)                                                                |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| NestJS project (TypeScript strict, ESM)                               | M0-02 config module with environment validation                                               |
| Packages installed (Prisma 7, Swagger, validation, throttler, helmet) | M0-03 `PrismaService`, first migration, seed, test database guard and helpers                 |
| Neon database project and connection strings                          | M0-04 global validation, error filter (single error shape), logging, CORS, helmet, throttling |
| oxlint rules, Prettier, Vitest, hooks, commitlint                     | M0-05 Swagger UI and the final `openapi:export` and CI drift check                            |
| `openapi:export` script (works without a database)                    | M0-06 `GET /api/v1/health`                                                                    |
| Folder skeleton, docs, `AGENTS.md`, skills, first commit              | M0-07 Dockerfile, CI, deploy                                                                  |

So this guide completes the manual half of **M0-01**. The agent then verifies it (Prompt 1 in `docs/prompts/README.md`) and does the rest.

## 0. Before you start

1. Install **Node.js 24 LTS** (Node 22.22 or newer also works). Check: `node -v`.
2. Check npm: `npm -v`. With npm 10.9.x, installing this project can crash with `Cannot read properties of null (reading 'edgesOut')`. If you see it, run `npm install -g npm@latest` and retry. (npm 12 itself needs Node 22.22.2 or newer, or 24.15 or newer.)
3. Install Git. Create an empty private GitHub repository named `turaco-api` (no README).
4. Create a free account at neon.com (the database host recommended in the requirements; check the free-plan terms in `docs/reference/open-items.md` before going live).
5. Keep the two projects side by side:

```
turaco/
  turaco-api/
  turaco-web/
```

## 1. Create the NestJS project

```bash
cd turaco
npx @nestjs/cli@latest new turaco-api --package-manager npm --strict --skip-git
cd turaco-api
git init
git branch -M main
```

This version of Nest creates an **ESM** project (`"type": "module"` in `package.json`) with **Vitest** for tests and **oxlint** for linting. Two things to know:

- Relative imports in source files end in `.js` even though the files are `.ts` (for example `import { AppModule } from './app.module.js'`). That is normal here.
- The docs of this project were updated to match (Vitest instead of Jest, oxlint instead of ESLint).

## 2. Fix two small things in the generated files

**a. Port.** The web app uses port 3000, so the API uses 4000. In `src/main.ts` change `3000` to `4000`:

```ts
await app.listen(process.env.PORT ?? 4000);
```

**b. Sample e2e test.** `test/app.e2e-spec.ts` imports `supertest/types`, which breaks `npm run typecheck`. Delete the line `import { App } from 'supertest/types';` and change `INestApplication<App>` to `INestApplication`.

## 3. Install packages

```bash
npm install @nestjs/config @nestjs/swagger @nestjs/throttler class-validator class-transformer helmet zod dotenv @prisma/client@7 @prisma/adapter-pg pg

npm install -D prisma@7 @types/pg husky lint-staged @commitlint/cli @commitlint/config-conventional
```

Left out on purpose (the spec of the milestone that needs them adds them): Better Auth (M2), the PDF library (M4), storage SDK (M3), email (M2), a logger such as Pino (decided in M0-04).

If npm 12 prints "install scripts blocked", run `npm install-scripts ls`. Approve `prisma` and `@prisma/engines` (`npm install-scripts approve prisma @prisma/engines`); you may deny `@scarf/scarf` (it only reports usage statistics).

## 4. Initialise Prisma (not verified: needs network access to Prisma's servers)

```bash
npx prisma init --output ../src/generated/prisma
```

This creates `prisma/schema.prisma`, `prisma.config.ts` and a `.env`. Open `prisma/schema.prisma`; it must look like this (the generator block is the important part):

```prisma
generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
}
```

Open `prisma.config.ts`. Keep the lines Prisma generated, and make the datasource URL come from `DIRECT_URL`:

```ts
import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: env('DIRECT_URL') },
});
```

Why `DIRECT_URL`: migrations need a direct connection to the database, while the running app uses the pooled connection (`DATABASE_URL`). The agent writes `PrismaService` with the `@prisma/adapter-pg` adapter in M0-03.

If your generated files differ from this in structure, trust the generated ones and change only the URL line. Prisma 7 documentation: the "NestJS" guide on prisma.io.

## 5. Create the Neon databases (not verified: dashboard labels may differ)

You need three things: a development database, a test database and, later, production. The agent must never touch production.

1. In Neon create a project named `turaco`. Choose the PostgreSQL version offered by default and the region closest to Pakistan.
2. The project starts with a default branch (usually `main`). Treat it as **production**: leave it empty for now and never put its connection string on your laptop.
3. Create a second branch named `dev` from it.
4. On the `dev` branch create two databases: `turaco_dev` and `turaco_test`. The test database name **must end in `_test`**; the test setup refuses to run otherwise. (Since M4-09 a local Postgres is the recommended test database, because the full HTTP suite against Neon takes about 1.5 hours: see `docs/SETUP-LOCAL-TEST-DB.md`.)
5. In the dashboard press **Connect**, pick the `dev` branch and the `turaco_dev` database, and copy two strings: the **pooled** one (host contains `-pooler`) and the **direct** one (pooling switched off). Do the same for `turaco_test` (direct string).

Create `.env` (overwrite the one Prisma generated; it is git-ignored):

```
PORT=4000
DATABASE_URL="postgresql://USER:PASSWORD@HOST-pooler.REGION.aws.neon.tech/turaco_dev?sslmode=require"
DIRECT_URL="postgresql://USER:PASSWORD@HOST.REGION.aws.neon.tech/turaco_dev?sslmode=require"
TEST_DATABASE_URL="postgresql://USER:PASSWORD@HOST.REGION.aws.neon.tech/turaco_test?sslmode=require"
```

Create `.env.example` with the same keys and placeholder values (no real secrets) and commit it.

Connection check: `npx prisma migrate status` should connect and report that no migrations exist yet. (If it cannot connect, check `sslmode=require`, the user and password, and that you used the direct string in `DIRECT_URL`.)

## 6. Add the configuration files

### 6.1 `package.json` scripts and engines

Replace the `"scripts"` block (keep any extra Nest scripts you want) and add `"engines"`:

```json
"scripts": {
  "build": "nest build",
  "start": "nest start",
  "start:dev": "nest start --watch",
  "start:prod": "node dist/main",
  "lint": "oxlint -c oxlint.json src/ test/ --deny-warnings",
  "format": "prettier --write \"src/**/*.ts\" \"test/**/*.ts\"",
  "format:check": "prettier --check \"src/**/*.ts\" \"test/**/*.ts\"",
  "typecheck": "tsc --noEmit",
  "test": "vitest run && vitest run --config ./vitest.config.e2e.ts",
  "test:unit": "vitest run",
  "test:e2e": "vitest run --config ./vitest.config.e2e.ts",
  "test:coverage": "vitest run --coverage",
  "openapi:export": "nest build && node dist/tools/export-openapi.js",
  "prepare": "husky"
},
"engines": { "node": ">=22" },
```

Also create `.nvmrc` with one line: `24` (or `22`).

### 6.2 `oxlint.json` (replace the whole file)

Every rule below was triggered by a deliberately bad file during testing.

```json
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

Limits it enforces: controllers 150 lines, services 300, other files 250, functions 50 lines, complexity 10, 4 parameters, no nested ternaries, no `console`, no `any`, `*.logic.ts` files cannot import Nest or Prisma, no `it.skip` / `.only`. (`typescript/no-floating-promises` needs type-aware linting and may do nothing; `tsc` and review cover it.)

### 6.3 `.prettierrc`

```json
{ "singleQuote": true, "trailingComma": "all", "printWidth": 100 }
```

Then run `npm run format` once.

### 6.4 `.gitignore`

```
node_modules
dist
coverage
*.tsbuildinfo
.env
.env.*
!.env.example
src/generated
```

`openapi.json` is committed on purpose (the web repo copies it).

### 6.5 `commitlint.config.mjs`

```js
export default { extends: ['@commitlint/config-conventional'] };
```

### 6.6 `.lintstagedrc.json`

```json
{
  "*.ts": [
    "prettier --write",
    "oxlint -c oxlint.json --deny-warnings",
    "vitest related --run --passWithNoTests"
  ],
  "prisma/schema.prisma": ["prisma format"],
  "*.{js,mjs,json,md,yml,yaml}": ["prettier --write"]
}
```

### 6.7 Git hooks

Run `npx husky init`, then make the hook files contain exactly this:

`.husky/pre-commit`

```
npx lint-staged
npm run typecheck
```

`.husky/commit-msg`

```
npx --no -- commitlint --edit "$1"
```

`.husky/pre-push`

```
npm run test:unit
```

### 6.8 OpenAPI export (two small files)

`src/common/swagger.ts`

```ts
import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export function buildOpenApiDocument(app: INestApplication) {
  const config = new DocumentBuilder().setTitle('Turaco API').setVersion('1.0').build();
  return SwaggerModule.createDocument(app, config);
}
```

`src/tools/export-openapi.ts`

```ts
import { writeFileSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { buildOpenApiDocument } from '../common/swagger.js';

async function run() {
  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api/v1');
  writeFileSync('openapi.json', JSON.stringify(buildOpenApiDocument(app), null, 2) + '\n');
  await app.close();
}

void run();
```

`npm run openapi:export` builds the app, writes `openapi.json` in the project root and exits. It works without a database. Run it once now and commit the result. The agent adds Swagger UI and the CI check in M0-05.

## 7. Folder skeleton, docs, `AGENTS.md` and skills

```bash
mkdir -p src/common src/config src/prisma src/auth src/public prisma docs/specs docs/milestones docs/reference docs/prompts test/helpers test/factories
```

Unzip `turaco-api-docs.zip` into the **repository root** so that `docs/`, `AGENTS.md` and `.agents/` land next to `package.json`. Do not put `.agents/` in `.gitignore`. Check these exist: `AGENTS.md`, `.agents/skills/write-spec/SKILL.md`, `docs/STANDARDS.md`, `docs/specs/_TEMPLATE.spec.md`, `docs/milestones/M0-foundations.md`, `docs/prompts/README.md`.

Replace the generated `README.md` with two lines (name, and "see docs/ and AGENTS.md").

## 8. Proof checklist (the agent re-runs this in Prompt 1)

1. `npm run format`, `npm run lint`, `npm run typecheck`, `npm test` all pass.
2. `npm run start:dev` starts; open `http://localhost:4000` and see `Hello World!`. Stop it.
3. `npm run openapi:export` creates `openapi.json`.
4. **Bad code is blocked.** Create `src/bad.ts` containing `console.log(1 as any)`. Run `git add -A` and `git commit -m "feat: bad"`. It must fail with `no-console` and `no-explicit-any`. Delete the file and run `git reset`.
5. **Bad message is blocked.** `git commit -m "added stuff"` must fail with `type may not be empty`.
6. **Good commit passes.** `git commit -m "chore: initial project setup"`.
7. `npx prisma migrate status` connects to the dev database (not verified here).

Then:

```bash
git remote add origin git@github.com:<your-user>/turaco-api.git
git push -u origin main
```

## 9. What to do next

Open `docs/prompts/README.md` and follow the M0 order table. In short: start the agent here first with **Prompt 0**, then **Prompt 1**, then the API M0 slices; the web repo's API client slice waits for this repo's M0-05 and M0-06.

## Troubleshooting (all seen while testing this guide)

| Symptom                                                                    | Cause and fix                                                                                                                            |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `Cannot read properties of null (reading 'edgesOut')` during `npm install` | npm 10.9.x bug. `npm install -g npm@latest`, then retry                                                                                  |
| `test/app.e2e-spec.ts: Cannot find module 'supertest/types'`               | Do step 2b                                                                                                                               |
| "The plugin vite-tsconfig-paths is detected" message when testing          | A harmless notice from the scaffold. The agent may remove the plugin later                                                               |
| `Failed to fetch sha256 checksum ... binaries.prisma.sh`                   | Your network blocks Prisma's download host. Try another network, or set `PRISMA_ENGINES_CHECKSUM_IGNORE_MISSING=1` for that command only |
| Imports fail with "Cannot find module './x'"                               | A relative import is missing its `.js` ending                                                                                            |
| Hook says `husky - pre-commit script failed`                               | Read the lines above it. Fix the cause. Never use `--no-verify`                                                                          |
