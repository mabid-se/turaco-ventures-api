<!-- Extracted from the full requirements document (docs/requirements-full.md). Section numbers are kept so cross-references still work. -->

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

## 2. Decisions and assumptions

| #   | Decision / assumption                                                                                                                                                                                                                                                                                                                               | Status                              |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| 1   | Separate repo `turaco-api`. No monorepo.                                                                                                                                                                                                                                                                                                            | Decided                             |
| 2   | NestJS + TypeScript                                                                                                                                                                                                                                                                                                                                 | Decided                             |
| 3   | REST API documented with OpenAPI (Swagger). The frontend generates its typed client from it.                                                                                                                                                                                                                                                        | Decided                             |
| 4   | PostgreSQL database. Neon is the suggested free host.                                                                                                                                                                                                                                                                                               | Recommended                         |
| 5   | ORM: **Prisma** (friendliest for beginners: one schema file, auto migrations, visual Prisma Studio). Drizzle is a valid alternative.                                                                                                                                                                                                                | Recommended                         |
| 6   | Auth: Better Auth (Email, Google, Facebook). Apple later.                                                                                                                                                                                                                                                                                           | Decided                             |
| 7   | Payments are offline. The API only records them. No payment gateway.                                                                                                                                                                                                                                                                                | Decided                             |
| 8   | Vendors (hotels, transporters) never log in. They are address-book records.                                                                                                                                                                                                                                                                         | Decided                             |
| 9   | Money is stored as whole PKR integers (no decimals).                                                                                                                                                                                                                                                                                                | Assumption                          |
| 10  | Flat rates now, but rates carry optional valid-from/valid-to dates so seasonal rates need no redesign.                                                                                                                                                                                                                                              | Decided                             |
| 11  | A quotation stores a **snapshot** of prices when created. Later rate changes do not alter old quotes.                                                                                                                                                                                                                                               | Required                            |
| 12  | A website quote request is a trip, hotel or transport request with optional travel dates. When it names a listed trip with a price, or chosen hotels or vehicles with a valid rate, the API creates a quick quote (a draft quotation) automatically; staff check it, or build a detailed quote, before sending. The visitor does not see the price. | Decided (owner, October 25th, 2026) |
| 13  | Roles: super_admin, sales, operations, accounts, customer.                                                                                                                                                                                                                                                                                          | Assumption (section 7)              |
| 14  | File storage: Supabase Storage or Cloudflare R2 (verify free limits).                                                                                                                                                                                                                                                                               | To verify                           |
| 15  | Small scale: under 5 staff, under 50 bookings a month in year one.                                                                                                                                                                                                                                                                                  | Decided                             |
| 16  | npm is the only package manager.                                                                                                                                                                                                                                                                                                                    | Decided                             |
| 17  | Strict test-driven development; every task starts from an approved spec file written from the owner's template (required sections: Goal, Non-goals, Acceptance criteria, Affected modules, API contract, Data and transaction behavior, Authorization behavior, Error behavior, Observability behavior, Test evidence; extra sections are allowed). | Decided                             |
| 18  | Git hooks: Husky + lint-staged + Prettier, plus oxlint, whole-project typecheck, related unit tests, Prisma validate and commitlint.                                                                                                                                                                                                                | Decided (additions suggested)       |
| 19  | Generated human-readable text (PDFs, receipts, WhatsApp text, emails) shows dates as `May 12th, 2026` in Pakistan time; API JSON stays UTC ISO. Urdu text date format to be confirmed.                                                                                                                                                              | Assumption                          |
| 20  | Backend standards in section 16 marked "suggested" (real test database, thin controllers, pure logic files, size limits) are my proposals for the owner to accept or change.                                                                                                                                                                        | Proposed                            |
| 21  | A website quote request that repeats an open one (same phone, same trip or destination, hotel or vehicle, same start date) is refused with 409 and saves nothing; a submission key makes retries safe. Owner, October 25th, 2026.                                                                                                                   | Decided                             |
