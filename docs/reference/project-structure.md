<!-- Extracted from the full requirements document (docs/requirements-full.md). Section numbers are kept so cross-references still work. The tree was brought up to date with src/ in M7-07 (December 13th, 2026). -->

## 5. Project structure

```
turaco-api/
  prisma/
    schema.prisma             # the database schema
    migrations/               # one folder per migration; never edit an applied one
  src/
    main.ts                   # starts the app (setup in common/setup-app.ts)
    app.module.ts
    generated/prisma/         # the Prisma client, generated, git-ignored; never edit
    common/                   # shared helpers: errors, format (formatDate), http, listing
                              # (list filters), logging, phone, rates, slug, turnstile,
                              # validation, swagger.ts, setup-app.ts (prefix, CORS, Swagger)
    config/                   # reads and validates environment variables (config.types.ts lists them)
    prisma/                   # PrismaService, the seed (seed.ts) and the e2e test seed
    auth/                     # Better Auth, PermissionsGuard, permissions.ts (the role matrix)
    health/                   # /health and /health/live
    public/                   # public (no login) endpoints
      destinations/  trips/  hotels/  vehicles/  leads/  quotes/  reviews/
    destinations/             # admin destinations and their content (M3)
    trips/                    # admin trips, days, inclusions, departures, images (M3)
    hotels/                   # admin hotels, room types, rates (M3)
    vehicles/                 # admin vehicles and rates (M3)
    vendors/                  # admin vendors and bank accounts (M3)
    uploads/                  # photo upload links to Cloudflare R2 (M3)
    leads/                    # admin leads, assignees, lead-to-account matches (M2, M4)
    quotations/               # quotations, pricing.ts (all totals), share links, /me/quotes (M4)
    pdf/                      # quotation and receipt PDF templates
    staff/                    # staff list, invites, roles (M2)
    dashboard/                # /admin/dashboard numbers and insights
    profile/                  # /me profile
    booking-requests/         # customer booking requests and the admin queue (M5)
    itineraries/              # /me/itineraries (M5)
    reviews/                  # customer reviews and moderation (M5)
    trip-runs/                # trip runs and their staff (M6)
    expenses/                 # trip expenses and expense categories (M6)
    payments/                 # offline payments, receipts, /me/payments (M6)
    reports/                  # trip run summary (profit and loss), range report and CSV (M6)
    audit/                    # audit log (M7-01)
    monitoring/               # Sentry error reports (M7-04)
    notifications/            # sends email (Gmail) now; WhatsApp reserved for later (M7-06)
    visits/                   # visitor log: /public/visits and /admin/visits, DB-IP lookup (M7-08)
    ip-blocks/                # refused requests log and IP blocks (M7-09)
    tools/                    # scripts run by npm: OpenAPI export, backup, coverage floors,
                              # DB-IP download, db-roles/app-role.sql
  test/                       # HTTP tests (*.e2e-spec.ts), factories, helpers, the docs guard test
  .env.example
```

Variables: every one the API reads is listed and explained in `.env.example`; where production gets each one is
in the "Variables" section of `docs/reference/deployment-runbook.md`.

Keep one feature = one folder. If a feature file grows over about 300 lines, split it.
