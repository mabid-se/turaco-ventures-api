# Turaco Ventures - Backend Requirements (Beginner-Friendly)

**Project:** Tourism management API (domestic tourism, Pakistan)
**Document:** Backend (NestJS API) requirements, v1.1 (adds engineering standards: npm, strict TDD, hooks, layering, spec-first)
**Date:** October 17th, 2026
**Companion document:** Turaco Ventures - Frontend Requirements (Next.js web app)
**Written for:** a frontend developer who is new to backend and databases

---

## 0. How to read this document

- Sections 1-5 explain the ideas in plain English. Read them once, in order.
- Section 6 describes the database as simple tables.
- Section 7 is the permission rules (who can do what).
- Section 8 sets the API rules every endpoint follows.
- Section 9 is the build plan: one block per milestone, with endpoints, business rules and "how to build it" steps.
- Sections 10-14 cover price calculation, security, deployment, testing and open items.
- Section 15 explains how to build this project with AI agents efficiently (workflow, AGENTS.md, skills, credit-saving rules).
- Section 16 holds the engineering standards (npm, strict test-driven development, git hooks, layering, size limits). Section 17 explains the spec-first workflow.

Whenever a word is new, it is explained in the glossary in section 4.

---

## 1. The big picture

The frontend (Next.js) is what people see. The backend is the program that:

1. **Stores data** safely in a database (destinations, trips, leads, quotes, expenses, payments).
2. **Applies rules** (who may see what, how a quote total is calculated).
3. **Answers requests** from the frontend over HTTP (for example "give me all trips" or "save this expense").

```
Browser (Next.js)  --HTTP request-->  NestJS API  --SQL-->  Postgres database
                   <--JSON response--              <--rows--
                                         |
                                         +--> File storage (images, receipts)
                                         +--> PDF generator (quotes, receipts)
```

Why this matters for you: the frontend must never be trusted. For example, the browser may show a quote total, but the backend calculates the real one. Anyone can change what their browser sends.

---

## 2. Decisions and assumptions

| #   | Decision / assumption                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Status                                     |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| 1   | Separate repo `turaco-api`. No monorepo.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Decided                                    |
| 2   | NestJS + TypeScript                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Decided                                    |
| 3   | REST API documented with OpenAPI (Swagger). The frontend generates its typed client from it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Decided                                    |
| 4   | PostgreSQL database. Neon is the suggested free host.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Recommended                                |
| 5   | ORM: **Prisma** (friendliest for beginners: one schema file, auto migrations, visual Prisma Studio). Drizzle is a valid alternative.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Recommended                                |
| 6   | Auth: Better Auth (Email, Google, Facebook) in this API; the web is a client (decision 26). Apple later.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Decided                                    |
| 7   | Payments are offline. The API only records them. No payment gateway.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Decided                                    |
| 8   | Vendors (hotels, transporters) never log in. They are address-book records.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Decided                                    |
| 9   | Money is stored as whole PKR integers (no decimals).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Assumption                                 |
| 10  | Flat rates now, but rates carry optional valid-from/valid-to dates so seasonal rates need no redesign.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Decided                                    |
| 11  | A quotation stores a **snapshot** of prices when created. Later rate changes do not alter old quotes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Required                                   |
| 12  | Quote handling has two paths (owner, November 7th, 2026): (a) a customer quote request (website visitor, or a walk-in captured by staff) creates a lead only, with no price shown to the visitor; (b) a team member creates a quotation from a lead (website, WhatsApp, call, walk-in, Facebook, Instagram), as `quick` or `detailed`, and every quotation gets a real `QT-YYYY-####` number.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Decided                                    |
| 13  | Roles: super_admin, sales, operations, accounts, customer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Assumption (section 7)                     |
| 14  | File storage: Supabase Storage or Cloudflare R2 (verify free limits).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | To verify                                  |
| 15  | Small scale: under 5 staff, under 50 bookings a month in year one.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Decided                                    |
| 16  | npm is the only package manager.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Decided                                    |
| 17  | Strict test-driven development; every task starts from an approved spec file written from the owner's template (required sections: Goal, Non-goals, Acceptance criteria, Affected modules, API contract, Data and transaction behavior, Authorization behavior, Error behavior, Observability behavior, Test evidence; extra sections are allowed).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Decided                                    |
| 18  | Git hooks: Husky + lint-staged + Prettier, plus oxlint, whole-project typecheck, related unit tests, Prisma validate and commitlint.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Decided (additions suggested)              |
| 19  | Generated human-readable text (PDFs, receipts, WhatsApp text, emails) shows dates as `May 12th, 2026` in Pakistan time; API JSON stays UTC ISO. Urdu text date format to be confirmed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Assumption                                 |
| 20  | Backend standards in section 16 marked "suggested" (real test database, thin controllers, pure logic files, size limits) are my proposals for the owner to accept or change.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Proposed                                   |
| 21  | A website quote request that repeats an open one (same phone, same trip or destination, hotel or vehicle, same start date) is refused with 409 and saves nothing; a submission key makes retries safe. Owner, October 25th, 2026.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Decided                                    |
| 22  | Public content follows the approved M1 mockups: hotel and vehicle images, trip price visibility, featured destinations and trips, short destination summary, trip start city, schedule label and highlights, itinerary meals, night stop and travel time, vehicle description and features, list filters, and `start_city` and `destination_id` on leads. Owner, October 25th, 2026.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Decided                                    |
| 23  | Customer reviews (owner, October 25th, 2026): logged-in customers post a rating (1 to 5) and text, optionally about a trip; staff publish or reject each review before it shows on the site. Built in M5.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Decided (details in the M5 open questions) |
| 24  | Public destinations (owner, November 1st, 2026): `GET /public/destinations` searches `name` and `summary` (case-insensitive), filters by region and featured, and is paginated (`page`, `pageSize` default 20, cap 50); lists are ordered by `sort_order` then name. `GET /public/destinations/:slug` includes images, attractions and linked published hotels (teaser fields only).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Decided, built in M1-01                    |
| 25  | Pricing-rule rollout (owner, November 7th, 2026): until the pricing policy is finalized, staff can set customer-facing sell prices while vendor cost prices stay owner-only; the final margin formula is decided and locked in M4-02 before quotation implementation continues.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Decided                                    |
| 26  | Auth lives in this API (owner, November 9th, 2026): Better Auth, mounted at `/api/auth/*` as Express middleware (M2-01), owns users with roles, sessions, accounts and verification tokens; staff invites follow in M2-03. The web uses the Better Auth client and reaches `/api/auth/*` and logged-in `/api/v1/*` through Next.js rewrites, so the cookie stays first-party on the web domain; `GET /me` is its session source.                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Decided                                    |
| 27  | Public cards (owner, November 9th, 2026): hotel and vehicle cards return `images[]`; destination detail hotels use the full hotel card; hotel cards return room types, and `roomTypeId` is optional on hotel requests. Built in M1-08.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Decided                                    |
| 28  | Website content fields (owner, November 9th, 2026): image captions, timed stops per trip day, destination season months (best, possible, closed) with `bestSeason` derived from them, travel tips as a list, attraction order. Public side in M1-08, admin side in M3.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Decided                                    |
| 29  | Operations reads leads, quotations, booking requests and reviews, and has no access to payments (owner, November 9th, 2026). Leads changed by decision 32: operations no longer reads leads.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Decided                                    |
| 30  | Rates are customer sell prices; an optional `cost_price` per rate is read and written only by `super_admin` (owner, November 9th, 2026).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Decided                                    |
| 31  | In-app customer notifications wait until after launch (owner, November 9th, 2026); the M7 notification module scaffold stays.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Decided                                    |
| 32  | Admin role and lead visibility (owner, November 16th, 2026; web decision 29; spec M2-09): a new `admin` role, a manager without the owner's powers, reads and manages every lead and quotation and assigns leads; booking requests like `sales`; moderates reviews; reads content, vendors and rates, trip runs, expenses, payments, reports and the audit log; no staff management, `cost_price` or vendor bank accounts. Only `super_admin` invites or promotes an `admin`. `sales` reads and manages only the leads assigned to them and those leads' quotations, and cannot assign. `operations` and `accounts` have no lead access. A lead created by `sales` is assigned to its creator; one created by `admin` or `super_admin` starts unassigned or with the chosen assignee; a public (website) lead starts unassigned. Built in `M2-10-admin-role-and-lead-visibility`. | Decided                                    |
| 33  | Vendor bank accounts (owner, November 15th, 2026; web decision 30; built in M3-01b): a vendor has several bank accounts or mobile wallets (JazzCash, Easypaisa) in their own table (`vendor_bank_account`: bank name, account title, account number, optional branch and notes, sort order; archived, never deleted). `vendor-bank-accounts:read` is `super_admin`, `operations` and `accounts`; `vendor-bank-accounts:update` (whole-list replace) is `super_admin` and `accounts`; `sales`, `admin` and customers have no access.                                                                                                                                                                                                                                                                                                                                               | Decided                                    |
| 34  | Auth emails through the Gmail API (owner, November 19th, 2026; web decision 31; spec M2-11): without a domain, Resend only delivers to its own account owner, so verification, reset and staff-invite emails are sent from one Gmail account through the Gmail API (about 500 a day, its own Google Cloud project, `gmail.send` scope only). A domain-based provider comes back once the business has a domain.                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Decided; M2-11 waits for approval          |
| 35  | Leads inbox and staff list filters (owner, November 26th, 2026; from the web's M2-08 round 3 review; web decision 32; API spec M2-13): every lead gets a lead number `TV YYMM.serial` (for example `TV 2611.58`); the inbox sorts by received on, name or expected dates and shows 10, 20 or 50 rows; wherever staff filter a list, each filter takes several values and includes or excludes them, in the web and in the API.                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Decided; M2-13 starts after M3-05          |
| 36  | Dashboard insights (owner, November 26th, 2026; web decision 33; slice M4-08 in both repos): per staff member and team numbers on `/admin` (leads handled, confirmed, success rate; month, trip, source and city breakdowns), scoped like leads (decision 32); the API counts, the web shows.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Decided; later in M4                       |
| 37  | Profile and avatars (owner, November 26th, 2026; from the web's M2-08 round 4 review; web decision 35; API spec M2-14): the profile holds name, phone, an optional second phone, city, preferred contact (WhatsApp or call), an emergency contact (name and phone) and date of birth, and shows read-only the verified email, member since, last sign-in and the sign-in methods; a new password is typed twice. Wherever a person appears (menus, lists, assignees, notes), the avatar shows their photo when there is one (the Google or Facebook picture), otherwise the first letters of their first and last names. Personal stats stay on the dashboard (M4-08), not on the profile.                                                                                                                                                                                        | Decided; M2-14 after M2-13                 |
| 38  | Deleting means archiving (owner, December 4th, 2026): every delete in the app is a soft delete (`deletedAt` is set, the row stays and can be restored), and nothing is hard deleted. A permanent (hard) delete button for `super_admin` only may be added later; it is not built and has no slice yet.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Decided; hard delete maybe later           |

---

## 3. Tech stack (backend)

| Area            | Choice                                                                   | Why                                                                                                                |
| --------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Package manager | **npm**                                                                  | Commit `package-lock.json`; CI uses `npm ci`; pin Node in `.nvmrc` and `engines`; no pnpm or yarn files            |
| Framework       | NestJS (TypeScript strict)                                               | Clear structure; same TypeScript you already know                                                                  |
| Database        | PostgreSQL                                                               | Data is linked (leads -> quotes -> trips -> expenses); relational fits                                             |
| ORM             | Prisma                                                                   | Schema file + migrations + Studio                                                                                  |
| Validation      | class-validator + class-transformer (or Zod)                             | Reject bad input at the door                                                                                       |
| API docs        | @nestjs/swagger                                                          | Auto-generates the OpenAPI spec the frontend uses                                                                  |
| Auth            | Better Auth (Express middleware at `/api/auth/*`, M2-01)                 | Sessions, social login; the web reaches it through Next.js rewrites (decision 26)                                  |
| Testing         | Vitest + Supertest (Nest 12's default) against a real test database      | Strict TDD (section 16.2). Verified: Nest 12 scaffolds Vitest, and dependency injection works under it             |
| PDF             | PDFKit or Puppeteer/React-PDF based renderer                             | Quote PDF and payment receipt PDF                                                                                  |
| File upload     | Presigned URLs to object storage                                         | Browser uploads directly; API stays light                                                                          |
| Email           | Gmail API, one Gmail account, until there is a domain (decision 34)      | Verification, reset password, staff invites (about 500 a day); later notifications                                 |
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

---

## 4. Backend crash course (glossary)

You will meet these words constantly.

| Word                           | Plain-English meaning                                                                           | Example in this project                 |
| ------------------------------ | ----------------------------------------------------------------------------------------------- | --------------------------------------- |
| **Endpoint**                   | A URL the frontend can call, with a method (GET read, POST create, PATCH update, DELETE remove) | `GET /api/v1/public/trips`              |
| **Controller**                 | The file that receives requests for one feature and hands them to a service                     | `TripsController`                       |
| **Service**                    | The file that holds the real logic and talks to the database                                    | `TripsService`                          |
| **Module**                     | A folder-level bundle: controller + service + related files for one feature                     | `TripsModule`                           |
| **DTO** (data transfer object) | A class describing what a request body must look like, with validation rules                    | `CreateLeadDto`                         |
| **Guard**                      | A gatekeeper that runs before a controller (is the user logged in? has the right role?)         | `RolesGuard`                            |
| **Pipe**                       | Converts or validates incoming data (for example turns "5" into the number 5)                   | `ValidationPipe`                        |
| **Prisma schema**              | One file listing all tables and how they link                                                   | `schema.prisma`                         |
| **Migration**                  | A saved database change (add table, add column) that can be applied anywhere                    | `prisma migrate dev`                    |
| **Seed**                       | A script that fills the database with starting data                                             | Roles, categories, demo trips           |
| **Foreign key**                | A column pointing to a row in another table                                                     | `quotation.lead_id` points to `lead.id` |
| **Soft delete**                | Marking a row as deleted instead of removing it, so history stays                               | `deleted_at` column                     |
| **Environment variable**       | A secret or setting kept outside the code                                                       | `DATABASE_URL`                          |
| **JWT/session**                | Proof that a user is logged in, sent with each request                                          | Cookie from Better Auth                 |
| **Idempotent**                 | Doing it twice gives the same result as once                                                    | Safe retries on a payment save          |

### 4.1 What happens when the frontend calls the API

```
Request arrives
  -> Guard: logged in? right role?          (reject with 401/403 if not)
  -> Pipe: is the body valid?               (reject with 400 if not)
  -> Controller method runs
  -> Service does the work, uses Prisma to read/write the database
  -> Response is sent back as JSON
```

### 4.2 A tiny example (read once, do not memorize)

```ts
// create-lead.dto.ts  - what the form must send
export class CreateLeadDto {
  @IsString() @MinLength(2) name: string;
  @IsString() phone: string;
  @IsOptional() @IsEmail() email?: string;
  @IsInt() @Min(1) adults: number;
}

// leads.controller.ts - the URL
@Controller('admin/leads')
export class LeadsController {
  constructor(private leads: LeadsService) {}

  @Post()
  @Roles('sales', 'super_admin')
  create(@Body() dto: CreateLeadDto) {
    return this.leads.create(dto);
  }
}

// leads.service.ts - the logic
@Injectable()
export class LeadsService {
  constructor(private prisma: PrismaService) {}
  create(dto: CreateLeadDto) {
    return this.prisma.lead.create({ data: { ...dto, status: 'new' } });
  }
}
```

### 4.3 The recipe for every feature (use it 30 times)

1. **Write the spec** (`docs/specs/<id>.spec.md`, section 17) and get it approved. No spec, no work.
2. **Write failing tests first** (section 16.2): pure logic tests, then an HTTP test per endpoint and role. Run them and watch them fail for the right reason.
3. Add the table(s) to `schema.prisma`, run a migration (the failing database tests now have something to run against).
4. Create a Nest module folder: `module`, `controller`, `service`, `dto/` (plus a pure `*.logic.ts` file if there are rules or calculations).
5. Write DTOs with validation.
6. Write the minimum service methods to pass the tests (create, list, get, update, archive).
7. Write controller routes; add `@Roles(...)` and Swagger decorators.
8. Refactor with tests green, then look at the routes once in the Swagger page (`/api/docs`).
9. Run `npm run lint`, `npm run typecheck`, `npm test`; export `openapi.json`; tell the frontend to regenerate the client.

---

## 5. Project structure

```
turaco-api/
  prisma/
    schema.prisma
    migrations/
    seed.ts
  src/
    main.ts                   # starts the app, sets prefix, CORS, Swagger
    app.module.ts
    common/                   # guards, decorators, filters, pagination helpers
    config/                   # reads environment variables
    prisma/                   # PrismaService
    auth/                     # Better Auth setup, RolesGuard, @Roles decorator
    users/
    public/                   # public (no login) endpoints
      destinations/           # M1-01: /public/destinations and /public/destinations/:slug
    destinations/             # admin CRUD, M3
    trips/
    vendors/
    hotels/
    vehicles/
    leads/
    quotations/
    bookings/
    trip-runs/
    expenses/
    payments/
    reports/
    uploads/
    pdf/
    notifications/            # sends email (Gmail) now; WhatsApp reserved for later (M7-06)
  test/
  .env.example
```

Keep one feature = one folder. If a feature file grows over about 300 lines, split it.

---

## 6. Database in plain English

Think of each table as a spreadsheet. Each row has a unique `id`. Columns named `xxx_id` point to a row in another table. Every table also has `created_at` and `updated_at`; most have `deleted_at` (soft delete).

### 6.1 People and access

| Table                 | What it stores                                         | Key columns                                                                     |
| --------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------- |
| `user`                | Everyone who can log in (managed with Better Auth)     | name, email, phone, role, is_active (Better Auth runs in this API, decision 26) |
| `account` / `session` | Login method and session data (created by Better Auth) | provider (email, google, facebook)                                              |
| `staff_invite`        | Pending invitations for staff                          | email, role, token, expires_at                                                  |

### 6.2 Content (what the company sells)

| Table               | What it stores                             | Key columns                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `destination`       | A place (Hunza, Swat, Murree...)           | name, slug, region (gilgit_baltistan, khyber_pakhtunkhwa, azad_kashmir, punjab), summary (short text for cards), description, season_months (twelve values from January: best, possible, closed), best_season (derived from the best months), travel_tips (list of lines), latitude, longitude, sort_order, is_featured, is_published                                                                                                                                                            |
| `destination_image` | Photos of a destination                    | destination_id, url, sort_order, caption (nullable)                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `attraction`        | Things to see in a destination             | destination_id, name, description, image_url, sort_order                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `trip`              | A sellable package                         | title, slug, categories (one or more), type (scheduled/flexible/both), duration_days, departure_cities (one or more pickup cities in order, for example Lahore then Islamabad; the first is the main one, M3-05), schedule_label (nullable, for example "Every Thursday"), highlights (list of short lines), best_season (nullable, for example "May–Sep"), card_note (nullable, for example "Custom groups of 10 or more"), base_price, is_price_public, description, is_featured, is_published |
| `trip_destination`  | Links trips to destinations (many-to-many) | trip_id, destination_id                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `trip_day`          | One day of the itinerary                   | trip_id, day_number, title, details, meals (any of breakfast, lunch, dinner), overnight_place (nullable), travel_time (nullable, for example "About 7 hours on the road"); its ordered stops are `trip_day_stop` rows                                                                                                                                                                                                                                                                            |
| `trip_inclusion`    | Inclusion or exclusion lines               | trip_id, text, kind (included/excluded)                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `trip_image`        | Photos of a trip                           | trip_id, url, sort_order, caption (nullable)                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `departure`         | A scheduled date for a trip                | trip_id, start_date, seats_total, seats_taken, price_override, status                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `trip_day_stop`     | A timed stop in one itinerary day          | trip_day_id, sort_order, time (`HH:mm`, Pakistan local time), label (for example "Pickup in Islamabad")                                                                                                                                                                                                                                                                                                                                                                                          |

Trip categories (owner, October 24th, 2026): `students` (school, college and university), `families`, `honeymoon`, `friends_and_solo`, `corporate`, `visitors_from_abroad` (overseas Pakistanis and international guests) and `custom`. A trip has one or more of them in `categories` (the weekly Naran trip suits friends, families and visitors from abroad); `custom` is for leads only, never for a listed trip. A lead has one optional `category`. The `/public/trips` category filter returns the trips whose list contains the value.

### 6.3 Vendors, hotels, vehicles and rates

| Table             | What it stores                                      | Key columns                                                                                                                                                                                                                      |
| ----------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vendor`          | Outside hotels and transporters (address book only) | name, type, contact_person, phone, city, notes                                                                                                                                                                                   |
| `hotel`           | A hotel we can offer                                | name, destination_id, vendor_id, address, star_rating, amenities, is_published, is_price_public                                                                                                                                  |
| `hotel_image`     | Photos of a hotel                                   | hotel_id, url, sort_order, caption (nullable)                                                                                                                                                                                    |
| `hotel_room_type` | Room types of a hotel                               | hotel_id, name (Deluxe, Family...), capacity                                                                                                                                                                                     |
| `hotel_rate`      | Price per room per night                            | room_type_id, price_per_night (customer sell price), cost_price (nullable; vendor cost, `super_admin` only), valid_from (nullable), valid_to (nullable), season_label (nullable)                                                 |
| `vehicle`         | A vehicle type we can book                          | name, type (car, van, jeep, coaster, bus; `van` is a Hiace, `jeep` is a 4x4 such as a Prado), capacity, description, features (list, for example "Driver included", "Air-conditioned"), vendor_id, is_published, is_price_public |
| `vehicle_image`   | Photos of a vehicle                                 | vehicle_id, url, sort_order, caption (nullable)                                                                                                                                                                                  |
| `vehicle_rate`    | Price per day                                       | vehicle_id, price_per_day (customer sell price), cost_price (nullable; vendor cost, `super_admin` only), valid_from (nullable), valid_to (nullable), season_label (nullable)                                                     |

Seasonal pricing later: add another row with dates and a season label. Today you keep one row with empty dates, meaning "always valid".

Hotel rows ship in M1 without `vendor_id`: the column arrives in M3 together with the `vendor` table. A hotel's own `slug` (for a future public hotel page) is also decided then.

### 6.4 Leads, quotations, bookings

| Table             | What it stores                                          | Key columns                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ----------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lead`            | An enquiry                                              | name, phone (E.164), preferred_contact (whatsapp, call), email, city, request_type (trip, hotel, transport, general), trip_id (nullable), departure_id (nullable), destination_id (nullable), destination_text, start_city (nullable; where a trip starts or a transport pickup), travel_start_date (nullable), travel_end_date (nullable), days, adults, children, category (nullable), source (website, whatsapp, call, walk_in, facebook, instagram), status, assigned_to_id, user_id (nullable), notes, submission_key (nullable, unique) |
| `lead_item`       | A hotel or vehicle the visitor chose in a quote request | lead_id, kind (hotel, vehicle), hotel_id, room_type_id and rooms, or vehicle_id and vehicles (room type, rooms and vehicles may be empty on a trip request; staff choose them)                                                                                                                                                                                                                                                                                                                                                                |
| `lead_note`       | Timeline notes on a lead                                | lead_id, author_id (empty for system notes), text                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `quotation`       | A priced offer                                          | number (QT-2026-0001), lead_id, user_id (nullable), type (trip, hotel, transport, custom), level (quick, detailed), status, valid_until, subtotal, discount, total, share_token, notes                                                                                                                                                                                                                                                                                                                                                        |
| `quotation_item`  | One line of a quotation                                 | quotation_id, kind (hotel, vehicle, trip, extra), description, quantity, unit_price, line_total, plus references to the source hotel/rate or vehicle/rate                                                                                                                                                                                                                                                                                                                                                                                     |
| `booking_request` | A customer asking to book                               | user_id, trip_id / hotel_id / vehicle_id (one of them), travel_start_date, travel_end_date (nullable), people, notes, status, quotation_id (nullable)                                                                                                                                                                                                                                                                                                                                                                                         |
| `review`          | A customer's review of a trip or of Turaco Ventures     | user_id, trip_id (nullable), trip_run_id (nullable; set when the customer travelled on that run), rating (1 to 5), text, travel_month (nullable), status, rejection_reason (nullable), is_featured, moderated_by_id (nullable), published_at (nullable)                                                                                                                                                                                                                                                                                       |

Statuses:

- Lead: `new`, `in_discussion`, `quoted`, `postponed`, `confirmed`, `no_response`, `not_interested`, `cancelled`, `invalid` (`new` to `postponed` count as open for the duplicate check on website quote requests; indexes `lead (phone, status)`, `lead (status)`, `lead (created_at)`, `lead (assigned_to_id)`, `lead (user_id)`)
- Lead preferred contact: `whatsapp` (default), `call`
- Lead request type: `trip`, `hotel`, `transport` (quote requests) and `general` (contact form and other enquiries)
- Quotation type: `trip`, `hotel`, `transport`, `custom` (copied from the lead where possible; staff can change it)
- Quotation level: `quick` (a fast first quote created by a team member from a lead) or `detailed` (expanded or fully custom by a team member)

Quote types (owner, November 7th, 2026): there are four kinds of quote.

1. **Trip quote.** Listed trip with optional departure and travellers.
2. **Hotel quote.** Rooms in one or more hotels for given dates (room type x rooms x nights).
3. **Transport quote.** One or more vehicles for given dates (vehicles x days).
4. **Custom quote.** The customer asks for a package not fully covered by listed items; staff build lines from the lead conversation.

A lead can have several quotations (for example a quick first quote, then a detailed revision); staff send the one they want and the others stay as history.

- Quotation: `draft`, `sent`, `accepted`, `rejected`, `expired`
- Booking request: `pending`, `confirmed`, `cancelled`
- Review: `pending`, `published`, `rejected`

### 6.5 Running trips and money

| Table              | What it stores                           | Key columns                                                                                                                                                                                         |
| ------------------ | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `trip_run`         | A trip that is actually happening        | title, start_date, end_date, status (planned, ongoing, completed, cancelled), customer_name, people_count, trip_id (nullable), departure_id (nullable), quotation_id (nullable), user_id (nullable) |
| `expense`          | One spending                             | trip_run_id, amount, category, payment_method (cash, transaction), spent_at, note, receipt_url (nullable), added_by_id                                                                              |
| `expense_category` | Allowed categories (editable list)       | name, is_active                                                                                                                                                                                     |
| `payment`          | Money received from a customer (offline) | trip_run_id (or quotation_id), amount, method (cash, bank_transfer, mobile_wallet, cheque, other), paid_at, reference, note, received_by_id, receipt_number                                         |
| `audit_log`        | Who changed what and when                | actor_id, entity, entity_id, action, before/after (JSON)                                                                                                                                            |

Default expense categories: accommodation, fuel, meals, toll, parking, entry_tickets, activities, vehicle_rent, tips, miscellaneous.

### 6.6 How the tables link (simplified)

```
lead --< quotation --< quotation_item
  |           |
  |           +--> trip_run --< expense
  |                    |
user --< booking_request         +--< payment
trip --< trip_day, trip_inclusion, trip_image, departure
destination --< destination_image, attraction, hotel --< hotel_image, hotel_room_type --< hotel_rate
vehicle --< vehicle_image, vehicle_rate
vendor --< hotel, vehicle
lead --< lead_item (chosen hotels and vehicles), lead_note
user --< review (optional trip and trip_run)
```

The links between lead, quotation, booking and trip_run are **optional** (nullable) on purpose. Today each module works on its own. Later you connect them without changing the tables.

---

## 7. Roles and permissions

Legend: C = create, R = read, U = update, D = archive/delete, - = no access.

| Feature                               | super_admin     | admin                         | sales                                         | operations                                                  | accounts | customer                            |
| ------------------------------------- | --------------- | ----------------------------- | --------------------------------------------- | ----------------------------------------------------------- | -------- | ----------------------------------- |
| Staff and roles                       | CRUD            | -                             | -                                             | -                                                           | -        | -                                   |
| Destinations, trips, hotels, vehicles | CRUD            | CRUD (M4-12)                  | R                                             | CRUD                                                        | R        | -                                   |
| Vendors and rates                     | CRUD            | R vendors; CRUD rates (M4-12) | R                                             | CRUD                                                        | R        | -                                   |
| Vendor bank accounts                  | RU              | -                             | -                                             | R                                                           | RU       | -                                   |
| Leads                                 | CRUD, assigns   | CRUD, assigns                 | CRUD on leads assigned to them; cannot assign | -                                                           | -        | -                                   |
| Quotations                            | CRUD            | CRUD                          | CRUD on quotations of leads assigned to them  | R                                                           | R        | R (own only)                        |
| Booking requests                      | CRUD            | CRU                           | CRU                                           | CRU                                                         | R        | CR (own only)                       |
| Reviews                               | CRUD (moderate) | RU (moderate)                 | RU (moderate)                                 | R                                                           | -        | CR (own); U and D own while pending |
| Trip runs                             | CRUD            | R                             | R                                             | CRUD                                                        | R        | -                                   |
| Expenses                              | CRUD            | R                             | -                                             | CRU on runs assigned to them; U own entries only; no delete | CRUD     | -                                   |
| Payments                              | CRUD            | R                             | R on runs from their own leads' quotations    | -                                                           | CRUD     | R (own only)                        |
| Reports                               | R               | R                             | -                                             | R (trip summary of runs assigned to them)                   | R        | -                                   |
| Audit log                             | R               | R                             | -                                             | -                                                           | -        | -                                   |

Owner decisions of November 9th, 2026: operations has no access to payments (decision 29), and the vendor `cost_price` on rates is `super_admin` only, although sales and accounts read rates and operations edits them (decision 30).

Owner decision of November 15th, 2026 (decision 33, M3-01b): vendor bank accounts have their own permission pair. `vendor-bank-accounts:read` is for `super_admin`, `operations` and `accounts`, and `vendor-bank-accounts:update` only for `super_admin` and `accounts`, because changing where money is sent is a fraud risk. Sales never sees a vendor's bank accounts.

Owner decision of November 16th, 2026 (decision 32): the `admin` role is an office manager without the owner's powers. Only `super_admin` invites staff or changes a role, including making someone an `admin`; staff accounts still come only from invites. `sales` sees a lead (and its quotations) only while it is assigned to them: another person's lead answers `404`, and `sales` cannot change an assignee (`403`). A lead created by `sales` is assigned to its creator. `operations` and `accounts` get `403` on every lead route. Assignees are `sales`, `admin` and `super_admin`.

This is an assumption. Keep the rules in ONE file (`permissions.ts`) so changing them later is easy.

---

## 8. API conventions (apply to every endpoint)

- **Base path:** `/api/v1`. Public endpoints live under `/api/v1/public`. Staff endpoints under `/api/v1/admin`. Customer endpoints under `/api/v1/me`.
- **Format:** JSON in, JSON out. Field names in `camelCase`.
- **IDs:** UUIDs. Public pages use `slug` instead.
- **Money:** whole PKR integers (for example `12500`).
- **Dates:** ISO 8601 in UTC (for example `2026-11-05T09:30:00Z`). Date-only values (travel dates, departure dates, rate validity) are `YYYY-MM-DD` Pakistan calendar days (for example `2026-05-12`) and never shift with time zones; times of day without a date (itinerary stops) are `HH:mm` Pakistan local time.
- **Pagination:** `?page=1&pageSize=20`. Responses: `{ "data": [...], "meta": { "page": 1, "pageSize": 20, "total": 134 } }`.
- **Filtering and search:** query parameters such as `?status=new&q=hunza`. Admin list filters take several values and an exclude form, so staff can include or exclude any filter value (owner, November 26th, 2026; first built for leads in `M2-13-leads-inbox-support`, which sets the parameter style).
- **Errors:** one shape everywhere: `{ "statusCode": 400, "message": "...", "errors": [{ "field": "phone", "message": "..." }] }`.
- **Status codes:** 200 OK, 201 created, 400 invalid input, 401 not logged in, 403 not allowed, 404 not found, 409 conflict, 429 too many requests.
- **Validation:** global `ValidationPipe` with `whitelist: true` (extra fields are stripped).
- **Docs:** Swagger UI at `/api/docs`, JSON spec at `/api/docs-json` (the frontend generates its client from this).
- **CORS:** only the site's own domains allowed. Logged-in calls come through the website's Next.js rewrites, so the session cookie is first-party (decision 26).
- **Soft delete:** "delete" means archive; list endpoints hide archived rows by default.
- **Human-readable text:** anything the API writes for people (PDFs, receipts, WhatsApp text, emails) shows dates as `May 12th, 2026` in Pakistan time through one tested `formatDate` helper (section 16.4). JSON fields stay UTC ISO.

---

## 9. Milestones in detail

### Which repo first (build order across `turaco-api` and `turaco-web`)

**Rule: the API leads, the web follows, one slice at a time.** For every feature, the API slice is specified, built with tests and exported to `openapi.json` first. Only then does the web slice start, using the generated client. Work in vertical slices (for example "destinations API", then "destinations admin page", then the next resource), not "all the API of the milestone, then all the web of the milestone". A contract mistake then shows up after one small slice, not after eight.

| Milestone | First                                                          | Then                                             | Notes                                                                                                                                                        |
| --------- | -------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| M0        | Both, mostly in parallel                                       | Web API-client slice waits                       | Web format helpers, design system and mockups need no API. The web `M0-03` (API client) waits for API `M0-05` (OpenAPI export) and `M0-06` (health endpoint) |
| M1        | API: public endpoints and lead form                            | Web: public pages and quote form                 | Web mockups for M1 are done in M0, so web UI work can start with static data only if the owner wants a preview; real wiring waits for the API                |
| M2        | API: Better Auth, roles, staff, leads inbox endpoints          | Web: login, guards, admin shell, leads inbox     | Auth is the riskiest cross-repo piece; test it end to end before anything else                                                                               |
| M3        | API: one resource at a time                                    | Web: that resource's admin page                  | Loop per resource: destinations, trips, hotels, vehicles, vendors and rates                                                                                  |
| M4        | API: pricing logic, quotations, PDF, share link, WhatsApp text | Web: quotation builder, share page               | The pricing worked example is the first API test; the web only displays what the preview endpoint returns                                                    |
| M5        | API: `/me` endpoints and booking requests                      | Web: customer account                            | Ownership tests on the API come first                                                                                                                        |
| M6        | API: trip runs, expenses, payments, receipts, reports          | Web: mobile-first expense entry, ledger, reports |                                                                                                                                                              |
| M7        | Both, in parallel                                              |                                                  | Performance, accessibility, error tracking, QA; security checks on the API                                                                                   |

**Exceptions where the web may go first:** HTML mockups and the design system (they are reference files, not code), pure UI components that need no data (shared components, layouts), and static content pages.

**Hand-over between the repos (3 commands):**

1. API repo: `npm run openapi:export`, commit `openapi.json`.
2. Web repo: `npm run generate:type` (copies `../turaco-ventures-api/openapi.json` to `openapi/openapi.json`, then writes `src/lib/api/generated/schema.d.ts` and the zod schemas in `src/types/schemas.ts`; `npm run generate:local` reads the running local API instead).
3. Web repo: commit both files with the feature.

The web repo keeps its own committed copy of `openapi.json`, so it builds without the API repo and agents never need access to the other repo. Specs record the link: the web spec lists the API spec under "Related spec" and "API contract".

Backend milestones match the frontend milestones, so both sides finish a slice together.

| Milestone | Name                        | Outcome                                                                |
| --------- | --------------------------- | ---------------------------------------------------------------------- |
| M0        | Foundations                 | Project, database, docs page, deployment                               |
| M1        | Public API and lead capture | **Go-live #1.** Public content endpoints and quote form                |
| M2        | Auth, roles and staff       | Login, roles, staff management, leads inbox                            |
| M3        | Content management          | Staff CRUD for destinations, trips, hotels, vehicles, vendors, uploads |
| M4        | Leads and quotations        | Lead tracker, price calculation, quote PDF, share link, WhatsApp text  |
| M5        | Customer area               | Customer endpoints, booking requests                                   |
| M6        | Trip operations and finance | Trip runs, expenses, payments, receipts, reports                       |
| M7        | Hardening                   | Audit log, backups, tests, monitoring, docs                            |

---

### M0 - Foundations

**Goal:** A running, deployed, documented empty API connected to a database.

**Features covered**

- NestJS project (TypeScript strict) set up with **npm** (`package-lock.json`, `.nvmrc`, `engines`), config module and environment validation (app refuses to start if `DATABASE_URL` is missing)
- Quality tooling: oxlint with the limits from section 16.5, Prettier, Vitest + Supertest with a protected test database, Husky, lint-staged, commitlint (section 16.3)
- `docs/STANDARDS.md`, `docs/specs/_TEMPLATE.spec.md`, `AGENTS.md` and the first four skills (section 15)
- Postgres database (Neon) + Prisma set up, first migration, `seed.ts`
- Global validation, exception filter (the single error shape), logging
- Swagger at `/api/docs` and OpenAPI JSON export
- Health endpoint `GET /api/v1/health` (checks the database)
- CORS, helmet (security headers), throttling
- Dockerfile (optional fallback for a host that runs Docker images; Render does not need it) and a deployment pipeline; production installs without build and test tooling (M0-10)
- One shared database transaction limit (M0-11)
- `.env.example` documenting every setting

**Beginner steps**

1. `nest new turaco-api`; add Prisma (`npx prisma init`).
2. Create a Neon project; paste its connection string into `.env`.
3. Add a first tiny model, migrate, and confirm it appears in Prisma Studio.
4. Add `/health`; deploy; open the live health URL.

**Acceptance criteria**

- Live health URL returns OK
- Swagger page loads in production
- A migration can be applied to a fresh database with one command
- A deliberately bad commit (type error, lint error, failing test) is blocked by the hooks
- The test setup refuses to run against a database whose name does not end in `_test`
- CI runs lint, format check, typecheck, unit and HTTP tests, migration from an empty database, and the `openapi.json` drift check

---

### M1 - Public API and lead capture (GO-LIVE #1)

**Goal:** Serve the public website and save quote requests.

**Features covered**

- Read-only public endpoints for destinations, trips, hotels, vehicles
- Contact form and quote request form saved as leads
- Quote requests stay lead-only; quotation creation is staff-driven in M4
- Spam protection (Turnstile token check, honeypot field, rate limit per IP)
- Seed script with starter content (until M3 admin panels exist)

**Endpoints**

| Method | Path                         | Purpose                                                                                                                    |
| ------ | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/public/destinations`       | List published destinations (search, region and featured filters)                                                          |
| GET    | `/public/destinations/:slug` | One destination with captioned images, ordered attractions, travel tips, season months and linked hotels (full hotel card) |
| GET    | `/public/trips`              | List published trips (category, type, destination and featured filters; `sort=next_departure`)                             |
| GET    | `/public/trips/:slug`        | One trip with captioned images, itinerary with timed stops, inclusions, departures                                         |
| GET    | `/public/hotels`             | List published hotels with images and room types (destination filter; prices only if `is_price_public`)                    |
| GET    | `/public/vehicles`           | List published vehicles with images (type filter; prices only if `is_price_public`)                                        |
| POST   | `/public/quote-requests`     | Create a lead from a customer quote request (trip, hotel or transport)                                                     |
| POST   | `/public/contact`            | Create a lead from the contact form                                                                                        |

**Business rules**

- Only rows with `is_published = true` and not archived are returned.
- Prices: a trip returns its base price and departure price overrides only when its `is_price_public` is true; a hotel returns its lowest current room rate and a vehicle its current day rate as the "From" price only when its `is_price_public` is true. Otherwise the price is `null` and the website shows "Price on request".
- Trip cards are complete from the list endpoint: `primaryDestination` (first published destination by destination `sort_order`, then name), `bestSeason`, `nextDeparture` (earliest future scheduled departure; its price is `null` when the trip price is hidden), `savings` (`defaultPrice - startingPrice` only when public and lower) and `cardNote`. Destination cards add `bestSeason` and `tripCount` (published, non-archived trips only).
- Public cards (owner, November 9th, 2026; built in M1-08): hotel and vehicle cards return `images[]` (url, sort order, caption) next to `coverImageUrl`; hotel cards also return `roomTypes` (id, name, capacity; archived ones hidden); the destination detail's `hotels` use the same hotel card as `GET /public/hotels`.
- Content fields (owner, November 9th, 2026; built in M1-08): every public image has an optional `caption` (the website's viewer label and alt text); trip days return ordered `stops` (`time` as `HH:mm` Pakistan local time, `label`); destinations return `seasonMonths` (twelve values from January: `best`, `possible` or `closed`) and `bestSeason` built from the best months (for example "May–Sep", `null` when no month is best); `travelTips` is a list of lines; attractions are ordered by `sort_order`, then name.
- Trip type filter: `scheduled` and `flexible` also return trips of type `both`. `sort=next_departure` lists trips with a future scheduled departure first (earliest first), then the rest by `sort_order` and title; without `sort` the order stays `sort_order`, then title.
- Enum values (trip categories, trip type, vehicle type, region, request type, preferred contact) are published in the OpenAPI document; the website uses these exact values in filters and links.
- "Featured" lists for the landing page use `is_featured` on destinations and trips, ordered by `sort_order` then name.
- Every quote request has a `request_type`: `trip` (default), `hotel` or `transport`. It needs name, phone and adults; children, email, city, preferred contact, category and notes are optional. Reject children or adults below 0.
- Trip request: a destination (`destination_id` from the published list, or free `destination_text`) or a `trip_id` (with an optional `departure_id`), and days or both travel dates. The travel start date is optional (the visitor may not have decided). It may also send `start_city` (where the group starts) and a chosen hotel or vehicle without a room type, number of rooms or number of vehicles; staff choose them.
- Hotel request: at least one chosen hotel (hotel and number of rooms; the room type is optional, owner, November 9th, 2026, because the website offers "Let us choose"), a check-in date (`travel_start_date`) and a check-out date (`travel_end_date`). A room type that is sent must belong to that hotel.
- Transport request: at least one chosen vehicle (vehicle, number of vehicles), a start date, and days or an end date. The pickup city is saved in `start_city`.
- Travel dates: the start date cannot be in the past (Asia/Karachi) and the end date cannot be before it. When both dates are sent, `days` is calculated from them (hotel requests count nights).
- Chosen hotels and vehicles are saved as `lead_item` rows; only published items are accepted. The contact form creates a lead with `request_type = general`.
- A contact message needs: name, phone. Email, city, preferred contact and the message (saved as `notes`) are optional.
- Preferred contact is `whatsapp` or `call`; when it is missing the lead gets `whatsapp`.
- The lead is created with `source = website` and `status = new`.
- Public quote requests do not create quotations in M1. The response stays lead-only and never includes price. If no hotels and no vehicles are selected, include a plain note that hotels and vehicles are optional add-ons.
- If the visitor is logged in, link the lead to their `user_id`.
- Limit to a small number of submissions per IP per hour.
- Phone is saved in one standard form (E.164, for example `+923001234567`), built from the country code and the number the form sends, so the same number always matches.
- Duplicate requests (owner, October 25th, 2026): refuse a quote request with 409 (standard error shape; on this endpoint 409 only means a duplicate) when an open website lead (`new`, `in_discussion`, `quoted` or `postponed`) has the same phone and request type and: for a trip, the same `trip_id` (or, without a trip, the same `destination_id`, else the same destination text ignoring case and extra spaces) and the same travel start date, or no start date on both; for a hotel, a chosen hotel in common and the same check-in date; for transport, a chosen vehicle in common and the same start date. Nothing new is saved (no lead, no quotation); the open lead gets a system `lead_note` "The customer sent the same request again on <date>". The message only repeats what the visitor sent and never returns details of the earlier lead. `confirmed`, `no_response`, `not_interested`, `cancelled` and `invalid` leads do not block; contact messages (`general`) and leads staff create are not checked. The check and the insert run in one transaction, locked per phone number, so two identical requests sent at the same moment create one lead.
- Retries: the form sends a `submission_key` (a UUID made once per form fill). A request with a key that is already saved returns the first response (201, the same lead) instead of a new lead or a 409.

**Acceptance criteria**

- Public endpoints work without login and never return unpublished or archived data
- A quote request creates exactly one lead and never exposes price
- A repeat of an open request (same phone, item and start date) gets 409 and creates nothing; a retry with the same submission key gets the first response
- List filters return only matching published items, and no price is returned when `is_price_public` is false
- Bots without a valid Turnstile token get 400

---

### M2 - Authentication, roles and staff

**Goal:** Secure login, role checks, staff management and a leads inbox for staff.

**Features covered**

- Better Auth: email + password, Google, Facebook; email verification and password reset
- Auth emails (verification, reset, staff invite) are sent through the Gmail API from one Gmail account until the business has a domain (decision 34, M2-11)
- Auth lives in this API (owner, November 9th, 2026; decision 26): Better Auth, mounted at `/api/auth/*` as Express middleware (built in M2-01), owns `user`, `session`, `account` and `verification`; `staff_invite` is added in M2-03. The web is a Better Auth client; it reaches `/api/auth/*` and logged-in `/api/v1/*` through Next.js rewrites, so the session cookie is first-party on the web's domain (Vercel and Render are different sites). Better Auth's trusted origins and `CORS_ORIGINS` list the web origins, and `GET /me` is the web's session source (user, role, active)
- `role` on users; `RolesGuard` and `@Roles()` decorator; permissions file (section 7)
- Staff invitations: super admin invites by email with a role; invite expires
- Deactivate a staff user (cannot log in)
- Leads inbox endpoints (read, status change, notes). Added by `M2-13-leads-inbox-support` (owner, November 26th, 2026): a lead number `TV YYMM.serial` on every lead, sorting (received on, name, expected dates), several values and an exclude form for every filter, search by lead number, `travelEndDate` on the list rows, and `GET /admin/staff/options` for the super admin and admins
- User profile endpoints. Added by `M2-14-profile-fields-and-avatars` (owner, November 26th, 2026; decision 37): `PATCH /me` also takes an optional second phone, city, preferred contact (`whatsapp` or `call`), an emergency contact (name and phone) and date of birth (a calendar day); `GET /me` also returns them, the last sign-in time and the sign-in methods (email and password, Google, Facebook); person references in lists (staff, lead assignees, note authors) carry the photo (`image`) so the web can show it, else initials

**Endpoints** (Better Auth also exposes its own `/api/auth/*` routes for login, logout and OAuth callbacks.)

| Method | Path                                  | Who                                                             | Purpose                                                                                                         |
| ------ | ------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| GET    | `/me`                                 | any logged-in                                                   | Current user and role                                                                                           |
| PATCH  | `/me`                                 | any logged-in                                                   | Update name, phone                                                                                              |
| GET    | `/admin/staff`                        | super_admin                                                     | List staff                                                                                                      |
| POST   | `/admin/staff/invites`                | super_admin                                                     | Invite staff by email and role                                                                                  |
| PATCH  | `/admin/staff/:id`                    | super_admin                                                     | Change role or deactivate                                                                                       |
| GET    | `/admin/leads`                        | super_admin, admin (all); sales (assigned to them)              | List leads (filters, search, pagination)                                                                        |
| GET    | `/admin/leads/:id`                    | super_admin, admin; sales (own leads, else 404)                 | Lead detail with notes                                                                                          |
| PATCH  | `/admin/leads/:id`                    | super_admin, admin; sales (own leads, status only, no assignee) | Change status, assignee                                                                                         |
| POST   | `/admin/leads/:id/notes`              | super_admin, admin; sales (own leads)                           | Add a note                                                                                                      |
| GET    | `/admin/dashboard`                    | staff (sales: their own leads)                                  | Counts for the admin dashboard: new leads, open quotations, upcoming trip runs (zero until those modules exist) |
| GET    | `/public/staff-invites/:token`        | public                                                          | Check an invite (email, role, expired or not) before the person sets a password                                 |
| POST   | `/public/staff-invites/:token/accept` | public                                                          | Accept the invite: set name and password; the user gets the invited role                                        |

**Business rules**

- New sign-ups are `customer` by default. Only an accepted staff invite grants a staff role.
- Only `super_admin` invites staff or changes a role, including making someone an `admin` (decision 32).
- `sales` sees and manages only the leads assigned to them; `super_admin` and `admin` see every lead and assign; `operations` and `accounts` have no lead access (decision 32).
- The very first super admin is created by a seed script using an environment variable (never through the public sign-up).
- Deactivated users are rejected on every request.
- Only a `new` lead may be unassigned: moving a lead to any later status, or unassigning it while it stays past `new`, is refused (M2-08).

**Acceptance criteria**

- A customer calling any `/admin/*` endpoint gets 403
- A sales user cannot change staff roles
- A sales user gets 404 for a lead assigned to someone else and 403 when changing an assignee; operations and accounts get 403 on lead routes (M2-10)
- An admin can assign a lead but cannot list, invite or change staff
- Google and Facebook login create a `customer` user
- The first super admin can log in after seeding

---

### M3 - Content management

**Goal:** Staff maintain all website content and rate cards without developer help.

**Features covered**

- CRUD for destinations (+ images, attractions), trips (+ days, inclusions, images, departures), hotels (+ images, room types and rates), vehicles (+ images, rates), vendors (+ bank accounts and mobile wallets, decision 33)
- Publish/unpublish and archive
- Image upload via presigned URLs
- Slug generation and uniqueness
- Public price visibility flags (trips, hotels, vehicles) and featured flags (destinations, trips)
- Website content fields (owner, November 9th, 2026; returned publicly from M1-08): image captions, timed stops per trip day, destination season months and travel tips list, attraction order
- Owner-only vendor cost price on hotel and vehicle rates (decision 30)
- Vendor bank accounts and mobile wallets (decision 33): `GET /admin/vendors/:id/bank-accounts` for `super_admin`, `operations` and `accounts`; `PUT /admin/vendors/:id/bank-accounts` (replace the whole ordered list; removed rows are archived) for `super_admin` and `accounts`; `sales` and `admin` have no access

**Endpoints (pattern repeated per resource)**

| Method | Path                    | Purpose                          |
| ------ | ----------------------- | -------------------------------- |
| GET    | `/admin/{resource}`     | List with filters and pagination |
| POST   | `/admin/{resource}`     | Create                           |
| GET    | `/admin/{resource}/:id` | Read one                         |
| PATCH  | `/admin/{resource}/:id` | Update                           |
| DELETE | `/admin/{resource}/:id` | Archive (soft delete)            |

Resources: `destinations`, `trips`, `hotels`, `vehicles`, `vendors`.

Extra endpoints:

| Method             | Path                                                 | Purpose                                                                                                                |
| ------------------ | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| PUT                | `/admin/trips/:id/days`                              | Replace the itinerary (ordered days, each with its timed stops)                                                        |
| PUT                | `/admin/trips/:id/inclusions`                        | Replace inclusions and exclusions                                                                                      |
| POST               | `/admin/trips/:id/departures`                        | Add a departure                                                                                                        |
| PATCH              | `/admin/departures/:id`                              | Update seats, price, status                                                                                            |
| POST               | `/admin/hotels/:id/room-types`                       | Add a room type                                                                                                        |
| POST               | `/admin/room-types/:id/rates`                        | Add a rate (dates optional)                                                                                            |
| POST               | `/admin/vehicles/:id/rates`                          | Add a rate (dates optional)                                                                                            |
| POST               | `/admin/uploads/presign`                             | Get a temporary upload URL for an image                                                                                |
| PUT                | `/admin/destinations/:id/attractions`                | Replace the attractions (ordered list)                                                                                 |
| PUT                | `/admin/{resource}/:id/images`                       | Replace the image list (url, caption, order) of a destination, trip, hotel or vehicle; removed images are archived     |
| PATCH              | `/admin/room-types/:id`                              | Rename, change capacity or archive a room type                                                                         |
| PATCH              | `/admin/hotel-rates/:id`, `/admin/vehicle-rates/:id` | Change or archive a rate (price, cost price, dates)                                                                    |
| GET                | `/admin/trips/:id/costs`                             | A trip's price, cost versions with results and other companies' prices; `super_admin` only, as all cost routes (M9-01) |
| POST               | `/admin/trips/:id/costs`                             | Save a cost version (M9-01)                                                                                            |
| PUT                | `/admin/trips/:id/company-prices`                    | Replace the list of other companies' prices (M9-01)                                                                    |
| POST               | `/admin/trip-costs/preview`                          | Work out a version without saving (M9-01)                                                                              |
| GET, PATCH, DELETE | `/admin/trip-costs/:id`                              | Read, change or archive a version (M9-01)                                                                              |
| POST               | `/admin/trip-costs/:id/duplicate`                    | Copy a version (M9-01)                                                                                                 |
| POST               | `/admin/trip-costs/:id/use-price`                    | Make a city's selling price the trip's price (M9-01)                                                                   |

**Business rules**

- Slugs are lowercase, unique, generated from the title; changing a title does not silently break old links (keep the old slug unless staff edits it).
- A hotel or vehicle can have only one "always valid" rate (no dates). Date ranges for the same item must not overlap.
- Archived items stay in old quotations but disappear from public lists and new quotations.
- `seats_taken` can never exceed `seats_total`.
- The admin trip form includes `best_season` and `card_note` (added for the public trip card in M1-07).
- Rates: `price_per_night` and `price_per_day` are customer sell prices (the public "From" price). The optional `cost_price` (what the vendor charges) is read and written only by `super_admin` and never returned to other roles or public endpoints (owner, November 9th, 2026).
- Season months are exactly twelve values; a stop has a time (`HH:mm`) and a short label; travel tips and stops keep the order staff give them.
- Upload only JPEG, PNG or WebP, with a size limit (for example 5 MB).

**Acceptance criteria**

- An operations user can create and publish a full trip (5-day itinerary, inclusions, 2 departures) using only the API
- Overlapping rate dates are rejected with a clear message
- A sales or admin user can read but not change these resources
- No response to a non-`super_admin` user contains `cost_price`

---

### M4 - Leads and quotations

**Goal:** Create accurate quotations fast and share them three ways.

**Features covered**

- Manual lead creation (calls, WhatsApp, walk-ins, social)
- Lead tracker filters, assignment (by `super_admin` and `admin`), activity timeline; `sales` sees only the leads assigned to them and those leads' quotations (decision 32)
- Quotation creation from a lead; server-side price calculation; price snapshot
- Quote numbering (`QT-2026-0001`)
- Dashboard insights (owner, November 26th, 2026; `M4-08-dashboard-insights`): per staff member and team numbers for `/admin` (leads handled, confirmed, success rate; month, trip, source and city breakdowns), scoped like leads (decision 32); the web never counts them
- Quotation statuses and validity dates
- Branded PDF generation
- Public share link by secret token
- WhatsApp highlight text in English and Urdu (template based)

**Endpoints**

| Method | Path                                                        | Purpose                                                                                                                                                  |
| ------ | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/admin/leads`                                              | Create a lead manually (phone required; by `sales`: assigned to the creator; by `admin` or `super_admin`: unassigned or the chosen assignee)             |
| GET    | `/admin/quotations`                                         | List quotations (filters)                                                                                                                                |
| POST   | `/admin/quotations`                                         | Create from a lead (`leadId`, `type`, `level` and items); staff choose `quick` or `detailed`                                                             |
| GET    | `/admin/quotations/:id`                                     | Read one                                                                                                                                                 |
| PATCH  | `/admin/quotations/:id`                                     | Update items, discount, status, validity                                                                                                                 |
| POST   | `/admin/quotations/preview`                                 | Calculate totals without saving (for live totals in the UI)                                                                                              |
| GET    | `/admin/quotations/:id/pdf`                                 | Download branded PDF                                                                                                                                     |
| POST   | `/admin/quotations/:id/share-link`                          | Create or rotate the share token                                                                                                                         |
| GET    | `/admin/quotations/:id/whatsapp-text?lang=en` or `?lang=ur` | Generated highlights text                                                                                                                                |
| GET    | `/public/quotes/:token`                                     | Read-only public quote data (no staff-only fields)                                                                                                       |
| GET    | `/admin/staff/options`                                      | Active staff for assigning leads (id, name, role); super_admin and admin (the people who assign, decision 32). `GET /admin/staff` stays super_admin only |
| POST   | `/admin/quotations/:id/duplicate`                           | Copy a quotation into a new `draft` with its own number (a detailed quote from a quick one, or a change after `sent`)                                    |
| GET    | `/admin/trips/:id/quotation-plan`                           | A trip as an editable plan for a quotation: title, departure city, days, included and not included; saves nothing (M9-10)                                |

**Business rules**

- Totals are always calculated on the server (section 10). The client sends choices and quantities, never totals.
- Quotations follow their lead (decision 32): `sales` lists, reads and changes only the quotations of leads assigned to them (another person's quotation answers `404`); `super_admin` and `admin` see all.
- Items copy the rate, name and quantity at creation time (snapshot).
- Only `draft` quotations can have their items edited. After `sent`, create a new version (`POST /admin/quotations/:id/duplicate`) instead of silently changing prices.
- Expired quotations (past `valid_until`) show as `expired` automatically.
- Share token: long random string, not guessable; staff can rotate it to revoke the old link.
- The public quote response contains no vendor names, internal notes or cost data. Customers see only the total, never the price of a service (M9-10).
- When a lead gets a quotation, move it to `quoted` (if it was `new` or `in_discussion`).
- Quote types are `trip`, `hotel`, `transport` and `custom`; levels are `quick` and `detailed`, both created by staff from leads. A lead can have several quotations; a detailed quote can start as a copy of the quick one.
- Team members can see customer quote prices, but never vendor cost prices; cost data is owner-only and not returned in public or normal staff responses.
- Rollout plan: use customer-facing sell prices first; finalize one margin formula in `M4-02-pricing-logic` and then enforce it consistently.

**WhatsApp text (idea)**
A template filled with quote data: customer name, destination, dates or days, people, inclusions summary, total, validity, contact number. Urdu text uses a separate template maintained by staff.

**Acceptance criteria**

- The same inputs always give the same total
- Changing a hotel rate afterwards does not change an existing quotation
- PDF opens correctly and contains logo, quote number, day-by-day plan, what is included, total, validity and terms (M9-10)
- A revoked share link returns 404

---

### M5 - Customer area

**Goal:** Customers see only their own information, can request bookings and can review their trips.

**Features covered**

- Customer endpoints for quotes, itineraries, payments and booking requests
- Booking request lifecycle (pending, confirmed, cancelled)
- Link a customer's earlier leads and quotations to their account when the phone or email matches (staff confirm the match)
- Staff booking-request endpoints
- Customer reviews: customers post a rating and text, optionally about a trip; staff publish, reject or feature them; published reviews are public
- In-app notifications (a list in the customer account) wait until after launch (owner, November 9th, 2026); customers see the status on their quotes and booking requests, and the M7 notification module scaffold stays

**Endpoints**

| Method | Path                               | Who                                   | Purpose                                                                                      |
| ------ | ---------------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------- |
| GET    | `/me/quotes`                       | customer                              | Own quotations                                                                               |
| GET    | `/me/quotes/:id`                   | customer                              | One own quotation                                                                            |
| GET    | `/me/itineraries`                  | customer                              | Day-by-day plan for own confirmed trips                                                      |
| GET    | `/me/payments`                     | customer                              | Own payment history                                                                          |
| GET    | `/me/payments/:id/receipt`         | customer                              | Download own receipt PDF                                                                     |
| POST   | `/me/booking-requests`             | customer                              | Create a request (trip, hotel or vehicle)                                                    |
| GET    | `/me/booking-requests`             | customer                              | List own requests                                                                            |
| PATCH  | `/me/booking-requests/:id/cancel`  | customer                              | Cancel while pending                                                                         |
| GET    | `/admin/booking-requests`          | staff                                 | List all                                                                                     |
| PATCH  | `/admin/booking-requests/:id`      | sales, admin, operations, super_admin | Confirm, cancel, link to quotation                                                           |
| POST   | `/me/reviews`                      | customer                              | Post a review (it starts as `pending`)                                                       |
| GET    | `/me/reviews`                      | customer                              | Own reviews with their status                                                                |
| PATCH  | `/me/reviews/:id`                  | customer                              | Edit while pending                                                                           |
| DELETE | `/me/reviews/:id`                  | customer                              | Delete while pending                                                                         |
| GET    | `/public/reviews`                  | public                                | Published reviews (trip and featured filters, newest first) and the average rating of a trip |
| GET    | `/admin/reviews`                   | super_admin, admin, sales, operations | List with a status filter                                                                    |
| PATCH  | `/admin/reviews/:id`               | super_admin, admin, sales             | Publish, reject (with a reason) or feature on the landing page                               |
| GET    | `/me/booking-requests/:id`         | customer                              | One own request                                                                              |
| GET    | `/admin/leads/:id/account-matches` | super_admin, admin, sales (own leads) | Customer accounts whose phone or email matches the lead                                      |
| POST   | `/admin/leads/:id/link-user`       | super_admin, admin, sales (own leads) | Link the lead and its quotations to a customer account after staff confirm the match         |

**Business rules**

- Every `/me/*` query is filtered by the logged-in user's id. Never accept a `userId` from the client.
- A customer may only cancel their own `pending` requests.
- A booking request must reference exactly one of trip, hotel or vehicle.
- Reviews: a rating from 1 to 5 and a text of 20 to 1,000 characters; the trip is optional and must be published. One review per customer per trip, and one general review without a trip.
- New and edited reviews are `pending`; only `published` reviews are returned publicly. A customer can edit or delete a review only while it is pending. Staff give a reason when they reject one; the customer sees it.
- When the customer has a completed trip run for that trip linked to their account, `trip_run_id` is set and the review shows a "Travelled with us" badge.
- Public reviews show the first name, the initial of the last name and the city; never the email or phone.
- Limit review posts per customer (for example 5 a day).

**Acceptance criteria**

- With two test customers, neither can read the other's data (try changing ids in URLs)
- Staff see a new booking request immediately
- A new review is not public until staff publish it
- A customer cannot edit or delete another customer's review, or their own once it is published
  **Open questions (reviews)**

- Can guests post reviews (for example after a phone check), or only logged-in customers? Assumed: customers only.
- Can any customer review, or only those with a completed trip? Assumed: any customer, with a "Travelled with us" badge for travellers.
- Photos with reviews, and public staff replies? Assumed: later.

---

### M6 - Trip operations and finance

**Goal:** Know what each trip costs, what was received and what was earned.

**Features covered**

- Trip runs (create from scratch, a quotation or a departure)
- Expense entry with optional receipt photo
- Customer payments ledger with PDF receipts
- Per-trip summary and date-range reports; CSV export

**Endpoints**

| Method    | Path                                     | Who                                                           | Purpose                                          |
| --------- | ---------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------ |
| GET/POST  | `/admin/trip-runs`                       | operations, accounts, super_admin (admin: GET only)           | List / create                                    |
| GET/PATCH | `/admin/trip-runs/:id`                   | same                                                          | Read / update (status, dates)                    |
| PUT       | `/admin/trip-runs/:id/staff`             | operations (runs they are on), super_admin                    | Set the operations staff on a run (M6-01b)       |
| GET       | `/admin/trip-runs/staff-options`         | all staff (M6-01c)                                            | Operations people who can be put on a run        |
| GET       | `/admin/trip-runs/:id/expenses`          | operations (assigned runs), accounts, super_admin, admin      | List expenses (filters)                          |
| POST      | `/admin/trip-runs/:id/expenses`          | operations (assigned runs), accounts, super_admin             | Add expense                                      |
| PATCH     | `/admin/expenses/:id`                    | author (operations) within edit window, accounts, super_admin | Edit                                             |
| DELETE    | `/admin/expenses/:id`                    | accounts, super_admin                                         | Archive                                          |
| GET       | `/admin/trip-runs/:id/payments`          | accounts, super_admin, admin; sales (runs from their leads)   | List payments                                    |
| POST      | `/admin/trip-runs/:id/payments`          | accounts, super_admin                                         | Record a payment                                 |
| GET       | `/admin/payments/:id/receipt`            | accounts, super_admin                                         | Receipt PDF                                      |
| GET       | `/admin/trip-runs/:id/summary`           | operations (assigned runs), accounts, super_admin, admin      | Totals: received, spent by category, profit/loss |
| GET       | `/admin/reports/trip-runs?from=&to=`     | accounts, super_admin, admin                                  | Range report                                     |
| GET       | `/admin/reports/trip-runs.csv?from=&to=` | accounts, super_admin, admin                                  | CSV export                                       |
| GET/POST  | `/admin/expense-categories`              | accounts, super_admin (operations and admin read)             | List and add expense categories                  |
| PATCH     | `/admin/expense-categories/:id`          | accounts, super_admin                                         | Rename or deactivate a category                  |
| GET       | `/admin/payments/:id/whatsapp-text`      | accounts, super_admin                                         | Receipt summary as copyable WhatsApp text        |

**Business rules**

- Expense: amount greater than 0; category must be active; `spent_at` defaults to now; payment method is `cash` or `transaction`.
- Payment: amount greater than 0; each gets a sequential receipt number (`RC-2026-0001`); the receipt PDF is generated from the saved record.
- Payments and expenses are never hard deleted. Corrections are edits with an audit entry, or a reversing entry.
- Profit/loss = total payments received minus total expenses. Also show the **expected** amount (quotation total) and the **balance due**.
- Operations staff can edit only their own entries and only until 24 hours after the run ends (M6-02 Q2).
- Operations see and add expenses, and read the trip summary, only on runs they are assigned to (M6-02 Q1; the staff list comes in M6-01b, until then the run's creator).
- Receipt photos are uploaded straight to storage; the API stores only the URL.
- Operations has no access to payments (owner, November 9th, 2026; decision 29).
- The website's payment schedule is the list of payments with a running balance against the expected amount; there are no planned due dates.

**Acceptance criteria**

- Summary numbers equal the sums of the underlying rows (add a test)
- Recording a payment returns a valid receipt number and PDF
- An operations user cannot read or change payments

---

### M7 - Hardening

**Features covered**

- Audit log for sensitive actions (role changes, payments, expense edits and deletes, quotation status changes), read by `super_admin` and `admin` through `GET /admin/audit-log` (filters: entity, actor, dates)
- Automated database backups and a documented restore test
- Review tests against the coverage floors and the list of critical flows (section 16.2); fill any gap in money rules, permissions and concurrency
- Error tracking (Sentry free tier) and uptime check on `/health`
- CORS `exposedHeaders: ["x-request-id"]`, so the website can attach the request id to its error reports
- Security review (section 11)
- Final API documentation and a README for deploying and restoring
- Notification module scaffold (email now, WhatsApp automation later)

**Acceptance criteria**

- Restore from a backup into a fresh database succeeds
- Core flows pass automated HTTP tests in CI: quote request, login, quotation creation, expense add, payment record
- Every endpoint has an allowed and a forbidden test per role
- No critical findings in the security checklist

---

## 10. How a quotation total is calculated

This is the most important rule in the system, so here it is step by step.

**Inputs for each line**

- Trip line: trip, optional departure, number of travellers
- Hotel line: hotel, room type, number of rooms, number of nights
- Vehicle line: vehicle, number of days (and optionally number of vehicles)
- Extra line: description, quantity, unit price (entered by staff)

**Steps**

1. For every hotel or vehicle line, the server looks up the rate valid on the travel start date, or on the quotation date when there is no travel date (a rate with no dates is always valid; a rate with dates is used only if the date falls inside the range). For a trip line the unit price is the departure's `price_override`, else the trip's `base_price`.
2. `line_total = quantity x unit_price` where for trips `quantity = travellers` (adults plus children; staff can set a different child price in a detailed quote), for hotels `quantity = rooms x nights`, for vehicles `quantity = vehicles x days`.
3. `subtotal = sum of all line_total`.
4. `total = subtotal - discount` (discount is a whole-rupee amount; it cannot exceed the subtotal).
5. Save every line with its own copy of the name and unit price. This is the snapshot.

**Worked example**

- Hotel: 3 rooms x 4 nights x PKR 8,000 = PKR 96,000
- Coaster: 1 vehicle x 5 days x PKR 30,000 = PKR 150,000
- Extra (guide): 1 x PKR 10,000 = PKR 10,000
- Subtotal = PKR 256,000. Discount PKR 6,000. **Total = PKR 250,000.**

**Rules**

- Staff may override a unit price on a quote line; the override applies to that quotation only.
- Money is whole rupees. If you ever add percentage rules (for example service charge), round to the nearest rupee at the line level.
- Never trust a total sent from the browser.

---

## 11. Security checklist (beginner version)

- [ ] All secrets in environment variables, never in git
- [ ] Every admin and `/me` route protected by a guard
- [ ] `ValidationPipe` with `whitelist: true` enabled globally
- [ ] Users can only access their own data on `/me/*` (filter by session user)
- [ ] Public forms: rate limit + Turnstile + honeypot
- [ ] Share tokens are long and random; revoking works
- [ ] File uploads limited by type and size; presigned URLs expire quickly
- [ ] CORS allows only your own domains
- [ ] Passwords handled only by Better Auth (never store plain text)
- [ ] Database user for the app has only the permissions it needs
- [ ] Backups run automatically and a restore has been tested (M7-02: nightly job, restore test on every run, and the drill in `docs/reference/backup-and-restore.md`; tick with the drill's date)
- [ ] Error messages do not leak internal details to the browser
- [ ] Customer phone numbers and emails are visible only to staff and the owner of the record
- [ ] Vendor cost prices are owner-only and never exposed to public visitors or non-owner staff

---

## 12. Environments and deployment

- **Environments:** local (your laptop), preview/staging (optional), production.
- **Database:** one Neon database per environment (free tier branching can help for staging), plus a separate test database whose name ends in `_test` (section 16.2).
- **Config:** a `.env.example` lists every variable (database URL, auth secrets, Google and Facebook client ids, storage keys, Turnstile secret, email key, frontend URL).
- **Migrations:** run `prisma migrate deploy` automatically on each deploy, never by hand on production.
- **Seeding:** run the seed script once for roles, categories and the first super admin.
- **Free-tier cautions:** some free hosts put the app to sleep when idle (first request is slow), and some free databases pause or scale to zero. For a business that takes leads, test cold-start behavior before launch.
- **Logs:** keep logs for at least 7 days; check them after each release.

---

## 13. Testing basics (strict TDD)

Testing is not optional and not an afterthought: **development is strictly test driven.** The full rules are in section 16.2. In short:

- A spec comes first. Every acceptance criterion becomes a test before any production code exists.
- Red (failing test, seen failing), green (minimum code), refactor.
- Money, permissions and public endpoints get the most tests: quotation calculator (the worked example in section 10), expense and payment summary math, rate selection by date, and every role against every endpoint (allowed and forbidden).
- HTTP tests (Supertest) run against a real test database, never production.
- **Manual checks:** Swagger UI for every new endpoint before telling the frontend it is ready (this adds to the tests; it does not replace them).

---

## 14. Open items to verify before building

- **Hosting for NestJS:** decided November 1st, 2026 (M0-07 revision 1): Render, free plan with an uptime ping on `/api/v1/health/live` until the business moves it to a paid always-on plan. Google Cloud Run (not free in practice) and Oracle Cloud (no free capacity, server upkeep) were dropped.
- **Database:** confirm Neon's current free limits (storage, compute, branching). Backups settled December 6th, 2026 (M7-02): the free plan's instant restore covers only 6 hours, so a nightly GitHub Actions job keeps dumps in a private R2 bucket and restore-tests each one (`docs/reference/backup-and-restore.md`). Supabase is an alternative; free projects can pause when idle.
- **Better Auth + NestJS:** resolved in M2-01 (November 9th, 2026): no integration package; Better Auth 1.7.18 is mounted as Express middleware at `/api/auth/*` with the Prisma adapter, Google and Facebook. Production `BETTER_AUTH_URL` settled November 16th, 2026: `https://turacoventures.vercel.app` on Render, because the web's Next.js rewrites (web spec M2-00) forward `/api/auth/*` and `/api/v1/*` to this API. Still open: the Google and Facebook redirect URIs on the web origin (web M2-02), and `render.yaml` listing the auth variables.
- **File storage:** choose Supabase Storage or Cloudflare R2 and confirm free limits.
- **PDF generation approach:** pick a library that renders on the chosen host (headless-browser approaches can be heavy on free tiers; PDFKit is lighter).
- **Email provider:** resolved November 20th, 2026 by M2-11 (decision 34): auth email goes through the Gmail API from one Gmail account (about 500 a day). Still open: a domain-based provider (for example Resend with a verified domain) once the business has a domain.
- **WhatsApp automation (later):** the WhatsApp Cloud API could push incoming messages into leads; it needs Meta business verification and a dedicated number. Leave a `source = whatsapp` value and a `notifications` module placeholder now.
- **Urdu text in PDFs:** if Urdu ever needs to appear inside PDFs, a suitable font and right-to-left support will be required. For now Urdu is only in the copyable WhatsApp text.
- **Maybe later: hard delete for `super_admin`** (owner, December 4th, 2026; decision 38): today every delete archives. The owner may later want a second button, for `super_admin` only, that removes a record for good. Open questions before it gets a spec: whether it may remove payments, expenses and quotations (today's rule: never, because they are money history and receipt numbers), and what happens to rows that point to the deleted one.

---

## 15. AI agent development guide (backend repo)

This guide explains how to build this project with AI agents (GitHub Copilot agent mode in VS Code, and sometimes Google Antigravity) so that you get correct output in fewer prompts and spend fewer credits. It was checked against current documentation on October 15th, 2026. Agent tools change quickly, so re-check the "Verify" notes before relying on them.

### 15.1 Why credits disappear (and what to do about it)

- Since June 1st, 2026, GitHub Copilot bills by tokens (GitHub AI Credits) instead of a simple count of requests. Agent sessions read many files, run commands and retry, so they use far more tokens than a normal chat question. Antigravity also has usage limits that vary by plan.
- Tokens are spent on: (1) everything the agent reads, (2) everything it writes, (3) the whole conversation, which is re-sent on every turn. Long chats are the most expensive habit.
- So efficiency means: **short, precise context; small tasks; clear "done" checks; fresh chats; the right model for each job.**

**Money-saving rules (follow these first)**

1. **One task per chat.** Start a new chat for every slice of work. Do not continue a 60-message thread.
2. **Never attach the whole requirements document.** Attach only the milestone file you are working on (see step 2 in 15.3).
3. **Keep AGENTS.md short** (under about 120 lines). It is loaded on every task. Put detailed recipes in skills, which are loaded only when needed.
4. **Put the commands in AGENTS.md** (install, dev, lint, typecheck, test, build) so the agent never wastes tokens discovering them.
5. **Use official CLIs for boilerplate** (create the project, add shadcn components, run `prisma init`, `nest g resource`). Do not pay an agent to hand-write scaffolding.
6. **Give the agent a self-check.** If `typecheck`, `lint` and tests exist, tell it to run them and fix errors before it replies. This saves the round trips where you paste errors back.
7. **Ask for a plan first on anything bigger than one file.** A plan costs little; a wrong 20-file implementation costs a lot. Review the plan, then say "implement".
8. **Send one batch instruction rather than many small replies.** Each message in agent mode starts a new charge, so write the full instruction once.
9. **Match the model to the job.** Use a lower-cost, faster model for CRUD pages, forms, tests and renames. Use a stronger model only for planning, tricky bugs and security-sensitive code. Model prices and names change, so check the current pricing page in your tool.
10. **Paste only what matters.** For a bug: the failing test name, the error message and the file path. Not the whole terminal log.
11. **Commit after every green slice.** Reverting costs nothing; re-prompting costs credits.
12. **Set a spending limit or budget** in your GitHub billing settings (verify where it is in your account) and check usage weekly during the first month.
13. **Spread work across tools.** If one tool's allowance is low, use the other for a different slice (for example frontend mockups in one, backend tests in the other). Keep the same AGENTS.md and skills so both behave the same.
14. **Write the spec once, then reuse it.** A short approved spec replaces long prompts and long chats; the agent re-reads it cheaply in every fresh chat.
15. **Tests are the agent's self-check.** With strict TDD the agent proves its own work, so you paste fewer errors back and review smaller diffs.

### 15.2 What to add to the repo (works in both Copilot and Antigravity)

| Purpose                                            | File or folder                                                                    | Copilot (VS Code)                                            | Antigravity               |
| -------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------- |
| Always-on project rules (the one file to maintain) | `AGENTS.md` in the repo root                                                      | Yes, in agent mode (verify the AGENTS.md setting is enabled) | Yes                       |
| Copilot-only short rules (optional)                | `.github/copilot-instructions.md`                                                 | Yes                                                          | No                        |
| Rules for certain files only (optional)            | `.github/instructions/*.instructions.md` with an `applyTo` pattern                | Yes                                                          | No (use `.agents/rules/`) |
| **Skills** (recipes loaded on demand)              | `.agents/skills/<skill-name>/SKILL.md`                                            | Yes                                                          | Yes                       |
| Slash-command workflows (optional)                 | `.agents/workflows/*.md` (Antigravity) or `.github/prompts/*.prompt.md` (VS Code) | Prompt files only                                            | Workflows                 |
| Progress memory                                    | `docs/PROGRESS.md`                                                                | Read by the agent when told to                               | Same                      |
| Full engineering standards                         | `docs/STANDARDS.md` (section 16)                                                  | Read when a task needs detail                                | Same                      |
| Task specs                                         | `docs/specs/<id>.spec.md` and `_TEMPLATE.spec.md` (section 17)                    | Attached per task                                            | Same                      |

Recommended minimum: **`AGENTS.md` + `.agents/skills/` + `docs/` folder.** Add the rest only if you need them. Do not duplicate the same rules in several files; the copies drift apart and the agent gets conflicting instructions.

Important: do **not** put `.agents/` in `.gitignore`; Antigravity needs to see it.

**What a skill is.** A skill is a folder with a `SKILL.md` file: a short header (name and a one-line description of when to use it) and step-by-step instructions, optionally with example files or scripts. The agent sees only the name and description until the task matches, then loads the full skill. This keeps everyday prompts small while still giving the agent your exact recipe. Skills follow an open standard (agentskills.io), so the same folder works in both tools.

**Be careful with downloaded skills.** Community skills can include scripts. Read a skill (and any script in it) before installing it, and prefer writing your own short ones from the templates in this document.

### 15.3 Step-by-step workflow (spec first, then strict TDD)

**Phase A - one-time setup (do this before the first feature)**

1. **Create the repo and scaffold with official tools, using npm.** Follow `docs/SETUP-M0.md` (verified commands: `nest new`, packages, Prisma, Neon, configs, hooks, first commit). The owner does this by hand to save agent credits.
2. **Use the per-milestone files** in `docs/milestones/` (already split in the docs package) and attach only the current milestone to prompts.
3. **Create `docs/STANDARDS.md`** (copy of section 16) and `docs/specs/_TEMPLATE.spec.md` (from `spec-template.md`).
4. **Use the provided `AGENTS.md`** (based on the template in section 15.5) and the ready-made skills in `.agents/skills/`. Starting prompts are in `docs/prompts/README.md`.
5. **Add the core skills** from section 15.6: `write-spec`, `tdd-cycle`, `new-nest-feature-module`, `prisma-migration` first.
6. **Set up the test database** (a separate Neon branch or a local Postgres database named with a `_test` suffix) and the test scripts (section 16.2). Prove the safety guard works: tests must refuse to run against a database whose name does not end in `_test`.
7. **Install the quality tooling** (section 16.3): oxlint rules, Prettier, Husky, lint-staged, commitlint. Prove it works with a deliberately bad commit (a type error, a lint error, a failing test) and confirm it is blocked.
8. **Create `docs/PROGRESS.md`** with three headings: Done, Next, Decisions and known issues. Keep it under one page.
9. **Check the OpenAPI export.** Make sure `npm run openapi:export` works and commit the first `openapi.json`, so the frontend repo can generate its client from it. (Mockups live in the frontend repo, not here.)
10. **Set your budget limit and default model** in the tool settings.

**Phase B - the loop for every slice of work (repeat for each feature)**

1. Open a **fresh chat** on a new branch (for example `m3-hotels-api`).
2. **Spec.** Ask the agent to draft `docs/specs/M3-02-hotels-api.spec.md` from the template (Prompt A in 15.4). Answer its questions, review the sections, then change the spec's `Status` to `approved`. No tests or code before this.
3. **Plan** (cheap): the agent lists the tests it will write (per acceptance criterion and per role) and the files it will create or change. For small slices it can continue; for bigger ones wait for your OK. If the Prisma schema must change, it states the migration name and impact first.
4. **Red.** The agent writes the failing tests first (pure logic, then HTTP tests per endpoint and role) and runs them. Each must fail because the behavior is missing, not because of a typo.
5. **Green.** Minimum code to pass: migration, DTOs, service, controller.
6. **Refactor** with tests green: thin controllers, pure logic extracted, file sizes within section 16.5.
7. **Checks.** The agent runs `npm run lint`, `npm run typecheck` and `npm test` (unit and integration), then `npm run openapi:export`.
8. **You review the diff against the spec**, and try the endpoint once in Swagger (`/api/docs`).
9. Commit, update `docs/PROGRESS.md`, make sure the spec's Test evidence section is complete and set the spec's `Status` to `implemented`. Tell the frontend repo which endpoints are ready. Close the chat.
10. Next slice: go back to step 1.

**Exempt from test-first** (the spec still exists, and its Test evidence section says "Tests: n/a (reason)"): dependency and config changes, generated code, documentation. Seed data and migrations are covered indirectly: the integration tests run on a freshly migrated database. Everything else is test first, with no exceptions.

**Credit note:** strict TDD adds tokens per slice but removes rework. Keep slices small and let one chat do tests and implementation together.

**Phase C - working across the two repos (contract first)**

The backend and frontend meet at the OpenAPI spec. Work in this order for every feature:

1. Backend: spec, tests, endpoint, Swagger decorators.
2. Backend: export the spec (`openapi.json`) and commit it. CI fails if the committed file differs from the generated one.
3. Frontend: regenerates the typed client (`npm run api:generate`).
4. Frontend: spec, tests, screen.

**Phase D - end of each milestone**

1. Run the full checks (unit, integration, HTTP tests) and the acceptance criteria from the milestone file, one by one.
2. Tag the release (`m1-done`), deploy, call the live health endpoint, test with the frontend.
3. Update `docs/PROGRESS.md`; archive anything stale.
4. Retrospective (5 minutes): which prompts needed rework? Add the missing rule to AGENTS.md, STANDARDS.md or a skill.

### 15.4 Prompt templates (copy and fill)

**Prompt A - write the spec**

```
Read AGENTS.md, docs/STANDARDS.md, docs/milestones/<file>.md (section "<name>") and docs/specs/_TEMPLATE.spec.md.
Use skill write-spec. Draft docs/specs/<id>-<slug>.spec.md for: <one slice, one sentence>.
Fill every required section of the template (same headings, same order). Add extra sections when useful.
Put unknowns under "Open questions" and ask me about them in your reply instead of guessing. Do not write tests or code.
```

**Prompt B - implement (after you set the spec to approved)**

```
Read AGENTS.md and docs/specs/<file>. Use skills tdd-cycle and new-nest-feature-module (plus <others>).
Implement strictly test first: failing tests, then minimum code, then refactor.
Only change <module folders>. No new dependencies. Follow the pattern in <example module>.
Before replying run npm run lint, npm run typecheck, npm test and npm run openapi:export.
Reply with: a 5-line summary in plain words (explain any non-obvious backend choice),
the endpoints now available to the frontend, the tests (red then green), and anything you assumed.
```

**Prompt C - fix or change**

```
Read docs/specs/<file>. Change: <one thing>. Update the spec first, then the tests, then the code.
```

**When the agent goes wrong**

- Do not argue in a long thread. Revert to the last commit, tighten the spec or prompt, and start a fresh chat.
- If the same mistake happens twice, add one line to AGENTS.md, STANDARDS.md or the relevant skill.
- If a hook fails, the agent fixes the cause. It never uses `--no-verify`.
- Never let the agent run destructive database commands against anything except the local development or test database.

### 15.5 AGENTS.md (template)

Create this file in the repo root and edit the bracketed parts. Keep it under about 120 lines.

```
# AGENTS.md - turaco-api (NestJS API)

## What this is
REST API for Turaco Ventures (domestic tourism, Pakistan): content, leads,
quotations, bookings, trip expenses and offline payments. Requirements:
docs/milestones/. Standards: docs/STANDARDS.md. Specs: docs/specs/.
Progress: docs/PROGRESS.md.
The owner is a frontend developer new to backend work. In your final summary,
explain any non-obvious backend choice in one or two plain sentences, and
prefer simple, conventional solutions over clever ones.

## Commands (npm only, never pnpm or yarn)
- Install: `npm install` (CI uses `npm ci`)
- Dev server: `npm run start:dev`
- Lint: `npm run lint`   Format check: `npm run format:check`
- Typecheck: `npm run typecheck`
- Unit tests: `npm run test:unit`   All tests: `npm test`
- HTTP (e2e) tests: `npm run test:e2e`   Coverage: `npm run test:coverage`
- New migration: `npx prisma migrate dev --name <short_name>`
- Generate Prisma client: `npx prisma generate`
- Seed: `npx prisma db seed`   Browse data: `npx prisma studio`
- Export OpenAPI spec to openapi.json: `npm run openapi:export`
Lint, typecheck and tests must pass before you say a task is done.

## Workflow (mandatory)
1. No spec, no work. Every task needs docs/specs/<id>-<slug>.spec.md with
   "Status: approved". If it is missing, draft it from
   docs/specs/_TEMPLATE.spec.md (all required sections; extras allowed) and
   stop for approval.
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
- HTTP tests live in test/ and run against the test database only.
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
```

### 15.6 Skills to add

Start with the first four in the list. Add the others when you reach the milestone that needs them. Each skill is a folder `.agents/skills/<name>/SKILL.md`.

| #   | Skill name                  | Use it when                           | What it contains                                                                                                                                                                                                                           | Needed from |
| --- | --------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| 1   | `write-spec`                | Starting any task                     | Fills `docs/specs/_TEMPLATE.spec.md`: every required section (what each means for the API repo), optional extras, metadata lines, numbered Given / When / Then criteria, test plan under Test evidence; asks questions instead of guessing | M0          |
| 2   | `tdd-cycle`                 | Any task that changes behavior        | Red, green, refactor; test levels for the API; test database rules (example below)                                                                                                                                                         | M0          |
| 3   | `new-nest-feature-module`   | Starting any feature                  | Module layout, DTO and guard patterns, tests first (example below)                                                                                                                                                                         | M0          |
| 4   | `prisma-migration`          | Changing the database                 | Safe workflow: edit schema, name the migration, review SQL, seed, never edit applied migrations, local-only destructive commands                                                                                                           | M0          |
| 5   | `openapi-docs`              | Adding or changing any endpoint       | Required Swagger decorators, response DTOs, export `openapi.json`, tell the frontend to regenerate                                                                                                                                         | M0          |
| 6   | `public-endpoint-hardening` | Building anything under `/public`     | Throttling, Turnstile check, honeypot, published-only filtering, no price leaks                                                                                                                                                            | M1          |
| 7   | `rbac-permissions`          | Adding a route that needs a role      | `@Roles`, `permissions.ts` update, a test per role                                                                                                                                                                                         | M2          |
| 8   | `file-upload-presign`       | Image or receipt uploads              | Presigned URL flow, type and size limits, storing only the URL                                                                                                                                                                             | M3          |
| 9   | `money-calculation`         | Quotation totals, payments, summaries | Integer PKR rules, rate lookup by date, snapshot rule, test template with the worked example from section 10                                                                                                                               | M4          |
| 10  | `pdf-documents`             | Quote or receipt PDFs                 | Template structure, branding, numbering (`QT-`, `RC-`), `May 12th, 2026` dates, testing the output                                                                                                                                         | M4, M6      |
| 11  | `audit-logging`             | Sensitive actions                     | What to log, how to write entries, how to test                                                                                                                                                                                             | M7          |
| 12  | `api-tests`                 | Writing HTTP tests                    | Supertest patterns, sign-in helper per role, factories, database reset                                                                                                                                                                     | M2 onward   |

**Skill file format**

```
---
name: <folder-name>
description: <one sentence: what it does and WHEN to use it>
---

# <Title>

## When to use
## Steps
## Rules / Do not
## Checklist before finishing
```

Writing tips: keep each skill under about 80 lines; write steps as commands; link to one example module in the repo instead of pasting code; state what NOT to do.

**Example skill: tdd-cycle**

```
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
```

**Example skill: new-nest-feature-module**

```
---
name: new-nest-feature-module
description: Create a new NestJS feature module (spec, tests, table, DTOs, service, controller, Swagger). Use when starting any feature such as destinations, hotels, leads or expenses.
---

# New NestJS feature module

## When to use
Any new resource with its own table and endpoints. Requires an approved spec.

## Steps (tests first, see skill tdd-cycle)
1. Write the failing tests: pure logic unit tests, then HTTP tests per
   endpoint and per role.
2. Add or change the model in prisma/schema.prisma (skill prisma-migration).
   Include createdAt, updatedAt and deletedAt.
3. Create src/<feature>/ with: <feature>.module.ts, <feature>.controller.ts,
   <feature>.service.ts, <feature>.logic.ts (if there are rules),
   dto/create-<feature>.dto.ts, dto/update-<feature>.dto.ts,
   dto/<feature>-response.dto.ts.
4. DTOs: validate every field with class-validator and add Swagger decorators.
5. Service: create, findAll (pagination + filters), findOne, update, archive
   (set deletedAt). Business rules live in <feature>.logic.ts, not in the controller.
6. Controller: standard REST routes under /admin/<feature>. Add @Roles(...)
   from src/auth/permissions.ts and Swagger decorators on every route.
7. Register the module in app.module.ts.
8. Run lint, typecheck, tests, then `npm run openapi:export`, and tell the
   frontend which endpoints are ready.

## Do not
- Return Prisma models directly; map to a response DTO.
- Skip validation or guards "for now".
- Hard delete business data.
- Put business logic or Prisma calls in controllers.

## Checklist before finishing
- Every role has an allowed or forbidden test on every endpoint
- Archived rows are hidden from list endpoints
- File sizes within the limits in docs/STANDARDS.md
- lint, typecheck, tests and the OpenAPI export are done
```

### 15.7 Extra tools that reduce iterations

**Learning backend while building (without wasting credits)**

- Keep the "explain in one or two sentences" rule in AGENTS.md. It teaches you as you go without long lectures.
- Use **Swagger UI** (`/api/docs`) to test every endpoint yourself before telling the frontend it is ready. This is free.
- Use **Prisma Studio** to look at the data. It is free and visual, like a spreadsheet of your tables.
- Re-read sections 4 and 6 of this document when something feels unclear, instead of asking the agent to explain the basics each time.

**Database safety (important for a first backend)**

- Keep three databases: local (or a Neon dev branch) for building, a test database (name ends in `_test`) for automated tests, and production. The agent only ever touches the first two.
- Never put the production connection string on your laptop's `.env` while an agent is running.
- If you connect a database MCP server to the agent, make it read-only and point it at the dev database. Verify the current setup steps for the server you choose.
- Take a backup (or a Neon branch) before applying any migration to production.

**MCP servers (add few; each adds text to every request)**

- A documentation lookup server (for example Context7) so the agent reads current NestJS, Prisma and Better Auth docs rather than guessing.
- Optionally a read-only database server for the dev database, as above.
- Verify current install steps for each one and remove any you do not use.

**Automatic checks (cheaper than prompts)**

- TypeScript strict mode, oxlint (zero warnings) with the size and complexity limits in section 16.5, and Prettier.
- Husky + lint-staged on commit (Prettier, oxlint, related unit tests, Prisma format and validate), whole-project typecheck on commit, commitlint on the commit message, unit tests on push (section 16.3).
- GitHub Actions: `npm ci`, lint, format check, typecheck, unit and HTTP tests against the test database, migration from an empty database, `npm audit`, and the `openapi.json` drift check on pull requests and `main` (docs-only changes skip CI, spec M3-08).

### 15.8 Definition of done for every agent-built slice

- [ ] Approved spec existed first; spec set to `implemented`
- [ ] Tests written first, seen failing, now passing; lint and typecheck pass
- [ ] Matches the acceptance criteria in the spec and the milestone file
- [ ] Standards checklist (section 16.9) passed
- [ ] `openapi.json` regenerated and committed; the frontend knows which endpoints are ready
- [ ] No unrelated files changed (check the diff)
- [ ] No secrets, console logs or leftover TODOs
- [ ] Hooks were not bypassed
- [ ] `docs/PROGRESS.md` updated
- [ ] Committed on a branch with a Conventional Commit message

---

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
5. **The test database is separate and protected.** Use a local Postgres 17 (recommended since M4-09: the full suite takes minutes instead of about 1.5 hours; see `docs/SETUP-LOCAL-TEST-DB.md`) or a Neon branch, named with a `_test` suffix. The test setup refuses to run if the database name does not end in `_test`, so a wrong connection string can never wipe real data.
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

---

## 17. Spec-first workflow

**Rule:** every new task starts with a spec file, written from the owner's template, approved by the owner, before any test or code exists.

- **Required sections (the owner's template):** `spec-template.md`, copied to `docs/specs/_TEMPLATE.spec.md` in each repo. Every spec file must contain these ten sections, with these exact headings and in this order. They are the **minimum, not the maximum**:

```
# {{ title }}
## Goal
## Non-goals
## Acceptance criteria
## Affected modules
## API contract
## Data and transaction behavior
## Authorization behavior
## Error behavior
## Observability behavior
## Test evidence
```

- **Never drop or rename a required section.** If one does not apply, keep the heading and write `Not applicable: <reason>` (for example "API contract" in a mockup spec).
- **Extra sections are welcome** wherever they make the spec clearer (suggestions are listed below the table). Put each extra where it reads best, keep the required sections in their order, and keep `Test evidence` last. Keep the whole spec short.
- **Metadata lines under the title** (they are not sections): `Status: draft | approved | implemented`, `Repo: api`, `Related spec: <id or none>`, and `Approved: <date>` once the owner approves (date written like `May 12th, 2026`). The agent drafts the spec as `draft`; the owner approves by changing the status; only then does the TDD loop start.
- **Location and naming:** `docs/specs/<milestone>-<nn>-<slug>.spec.md`, for example `docs/specs/M3-02-hotels-api.spec.md`. The title line is the ID plus a short title (for example `# M3-02 Hotels admin API`). The ID appears in the branch name and commit messages.
- **Open questions:** unknowns go in an `## Open questions` section (an extra). The agent asks about them in its reply instead of guessing. The section must be empty (or removed) before the owner approves.
- **Size:** one slice per spec, about ten acceptance criteria at most, one to two pages. Short specs save credits because the agent re-reads them often.
- **Traceability:** number the acceptance criteria (`AC-1`, `AC-2`), each in Given / When / Then form. Every criterion has at least one test, and the **Test evidence** section lists them. Commits mention the spec ID.
- **Test evidence is filled in two steps.** Before coding: a table of `AC`, test level, test file and test name (the plan). After the red step: the command and the failing summary. After the green step: the passing summary, plus the results of lint, typecheck and the full test run. For exempt tasks it says `Tests: n/a (reason)`.
- **Changes:** if behavior must change, update the spec first, then the tests, then the code.
- **Cross-repo work:** the API spec is approved and implemented first; the web spec names it under "API contract" and `Related spec`.

**What each required section means in this repo**

| Required section              | What goes in (API repo)                                                                                                                        |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Goal                          | One or two sentences: what the slice delivers and for whom                                                                                     |
| Non-goals                     | What this slice deliberately does not build; related endpoints left for later                                                                  |
| Acceptance criteria           | Numbered `AC-n`, Given / When / Then, each testable                                                                                            |
| Affected modules              | Nest modules and files, Prisma models, shared helpers touched                                                                                  |
| API contract                  | Method and path, request DTO, response DTO, status codes, pagination and filters, Swagger and `openapi.json` changes                           |
| Data and transaction behavior | Tables and fields touched, migration name, transaction boundaries, sequence numbers, soft delete, idempotency and concurrency rules, seed data |
| Authorization behavior        | Allowed and forbidden roles per endpoint, ownership checks for `/me` routes, public access rules, what is hidden from guests                   |
| Error behavior                | Error cases with status codes and the standard error shape, validation messages, conflicts, rate limiting                                      |
| Observability behavior        | What is logged and at which level (no personal data or secrets), audit log entries, health and monitoring hooks                                |
| Test evidence                 | Planned tests mapped to acceptance criteria and roles, then the red and green results (see above)                                              |

Suggested extra sections for API specs: `Open questions`, `Assumptions`, `Edge cases`, `Migration and rollout notes`, `Dependencies`.

**Writing rules (owner, November 18th, 2026; tightened November 20th, 2026)**

A spec is read by the owner, not only by the agent. It must be short, precise and easy to follow. The template stays as it is: the ten required headings, in order, with `Test evidence` last. These rules limit what goes under each heading.

1. **Length.** 60 to 120 lines of text for the whole spec (blank lines not counted). If it needs more, split the slice. Goal: at most 2 sentences. Each acceptance criterion: at most 3 lines. A section that does not apply: one line, `Not applicable: <reason>`.
2. **Plain words.** Short sentences (about 20 words at most), one idea per bullet, no paragraph longer than 3 lines. Explain a technical term in a few words the first time it appears, or avoid it.
3. **Say it once.** Each fact, rule, message or UI text appears in one place. Other sections point to it ("as AC-3") instead of repeating it.
4. **What, not how.** Write what the person (or the frontend) sees and what the test checks. Leave out function signatures, internal helper names, library internals and lists of every file. Affected modules is one short list of modules, routes and changed files.
5. **Small tables over prose** for endpoints, states, roles and error messages: at most 4 columns, a few words per cell. API contract is one table (API: method and path | request | responses; web: operation | request | answers used).
6. **No research trail.** Library internals, version checks, how something was found and long doc-update lists go in one `Assumptions` line or the notes file (`<id>-notes.md`), not in the spec.
7. **Open questions** in plain words with a real example from the site (a page, a person), the options as A / B / C on one line each, and a recommendation. At most 4 lines per question.
8. **Decisions** are one line each in the spec ("Q1 B: the email is remembered in this browser, never in the URL"). The full question, the owner's words and the reasoning go in the notes file.
9. **Test evidence**: one plan row per criterion with short test names. After the build, give the red and green results as summaries (files, counts, the failing reason), not full logs.
10. **Implementation notes** added after the build: at most 5 bullets. Longer stories go in the pull request.
11. **Final read.** Before stopping, read the spec as the owner would: Goal, acceptance criteria and Open questions must make sense in about 5 minutes without opening the code. Count the lines; trim if over 120.
