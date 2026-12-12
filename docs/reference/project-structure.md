<!-- Extracted from the full requirements document (docs/requirements-full.md). Section numbers are kept so cross-references still work. -->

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
    visits/                   # visitor log: /public/visits and /admin/visits, DB-IP lookup (M7-08)
  test/
  .env.example
```

Keep one feature = one folder. If a feature file grows over about 300 lines, split it.
