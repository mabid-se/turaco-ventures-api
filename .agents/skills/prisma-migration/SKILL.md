---
name: prisma-migration
description: Change the database schema safely with Prisma 7 migrations. Use whenever prisma/schema.prisma changes.
---

# Prisma migration

## When to use
Adding or changing a model, field, index or constraint. Requires an approved spec.

## Steps
1. Write the failing test first (HTTP or unit) that needs the new column or table.
2. Edit prisma/schema.prisma. Every business table has id (uuid), createdAt, updatedAt and deletedAt. Money fields are Int (whole PKR). Names: models PascalCase singular, tables snake_case plural via @@map, columns camelCase.
3. State the migration name and its impact in your reply before applying.
4. Run `npx prisma migrate dev --name <short_snake_case>` against the development database only.
5. Open the generated SQL in prisma/migrations and read it. Check for data loss (dropped columns, new NOT NULL without default).
6. Run `npx prisma generate`, then apply to the test database (`npm run db:migrate:test`).
7. Update prisma/seed.ts if sample data is needed. Run `npx prisma db seed`.
8. Run the tests.

## Do not
- Edit a migration that was already applied or committed. Create a new one.
- Run `migrate reset`, `db push --force-reset`, DROP or TRUNCATE against anything except the local development or test database.
- Use production credentials, ever.
- Import Prisma types into *.logic.ts files.

## Checklist before finishing
- Migration applies to an empty database with one command
- Tests, lint and typecheck pass
- Spec's "Data and transaction behavior" matches the schema
