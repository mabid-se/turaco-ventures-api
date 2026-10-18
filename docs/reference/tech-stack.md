<!-- Extracted from the full requirements document (docs/requirements-full.md). Section numbers are kept so cross-references still work. -->

## 3. Tech stack (backend)

| Area | Choice | Why |
|---|---|---|
| Package manager | **npm** | Commit `package-lock.json`; CI uses `npm ci`; pin Node in `.nvmrc` and `engines`; no pnpm or yarn files |
| Framework | NestJS (TypeScript strict) | Clear structure; same TypeScript you already know |
| Database | PostgreSQL | Data is linked (leads -> quotes -> trips -> expenses); relational fits |
| ORM | Prisma | Schema file + migrations + Studio |
| Validation | class-validator + class-transformer (or Zod) | Reject bad input at the door |
| API docs | @nestjs/swagger | Auto-generates the OpenAPI spec the frontend uses |
| Auth | Better Auth (NestJS integration) | Sessions, social login |
| Testing | Jest + Supertest (Nest's default) against a real test database | Strict TDD (section 16.2) |
| PDF | PDFKit or Puppeteer/React-PDF based renderer | Quote PDF and payment receipt PDF |
| File upload | Presigned URLs to object storage | Browser uploads directly; API stays light |
| Email | Resend (free tier) or SMTP | Verification, reset password; later notifications |
| Rate limiting | @nestjs/throttler | Protects public forms |
| Spam protection | Cloudflare Turnstile verification | On public forms |
| Logging | Pino or Nest logger | Find problems fast |
| Lint and format | ESLint (zero warnings) + Prettier | Rules in section 16.5 |
| Git hooks | Husky + lint-staged (+ commitlint) | Section 16.3 |
| Hosting | To be verified (see section 14) | Free-tier terms matter |
