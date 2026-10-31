<!-- Extracted from the full requirements document (docs/requirements-full.md). Section numbers are kept so cross-references still work. -->

## 3. Tech stack (backend)

| Area            | Choice                                                                   | Why                                                                                                                |
| --------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Package manager | **npm**                                                                  | Commit `package-lock.json`; CI uses `npm ci`; pin Node in `.nvmrc` and `engines`; no pnpm or yarn files            |
| Framework       | NestJS (TypeScript strict)                                               | Clear structure; same TypeScript you already know                                                                  |
| Database        | PostgreSQL                                                               | Data is linked (leads -> quotes -> trips -> expenses); relational fits                                             |
| ORM             | Prisma                                                                   | Schema file + migrations + Studio                                                                                  |
| Validation      | class-validator + class-transformer (or Zod)                             | Reject bad input at the door                                                                                       |
| API docs        | @nestjs/swagger                                                          | Auto-generates the OpenAPI spec the frontend uses                                                                  |
| Auth            | Better Auth (NestJS integration)                                         | Sessions, social login                                                                                             |
| Testing         | Vitest + Supertest (Nest 12's default) against a real test database      | Strict TDD (section 16.2). Verified: Nest 12 scaffolds Vitest, and dependency injection works under it             |
| PDF             | PDFKit or Puppeteer/React-PDF based renderer                             | Quote PDF and payment receipt PDF                                                                                  |
| File upload     | Presigned URLs to object storage                                         | Browser uploads directly; API stays light                                                                          |
| Email           | Resend (free tier) or SMTP                                               | Verification, reset password; later notifications                                                                  |
| Rate limiting   | @nestjs/throttler                                                        | Protects public forms                                                                                              |
| Spam protection | Cloudflare Turnstile verification                                        | On public forms                                                                                                    |
| Logging         | Pino or Nest logger                                                      | Find problems fast                                                                                                 |
| Lint and format | oxlint (Nest 12's default linter, zero warnings) + Prettier              | Rules in section 16.5. oxlint reads `oxlint.json`; the size, complexity and ternary rules were verified to trigger |
| Git hooks       | Husky + lint-staged (+ commitlint)                                       | Section 16.3                                                                                                       |
| Hosting         | Render web service (Singapore), free plan now, paid later; Neon Postgres | Builds from GitHub, no Docker needed; see `docs/reference/deployment-runbook.md`                                   |

**Notes from a verified Nest 12 scaffold (October 2026)**

- `nest new` now produces an **ESM** project (`"type": "module"`): relative imports in source files end in `.js` (`import { AppModule } from './app.module.js'`), even though the files are `.ts`. This surprises people; `AGENTS.md` states it so agents do not break it.
- The scaffold's sample e2e test imports `supertest/types`, which fails `tsc --noEmit`. Fix it once (see `docs/SETUP-M0.md`).
- Prisma 7 needs a **driver adapter** (`@prisma/adapter-pg`) and a `prisma.config.ts`; the client is generated into `src/generated/prisma` (git-ignored). Details in `docs/SETUP-M0.md`.
- npm 10.9.x can crash on this dependency tree (`Cannot read properties of null (reading 'edgesOut')`). Update npm, then install again. npm 12 also blocks dependency install scripts until you approve them (`npm install-scripts approve <package>`).
