# m0-03 notes: model, migration, seeding

These notes explain the three questions raised while drafting `M0-03-prisma-and-test-database.spec.md`.

## 1) What is a Prisma model?

A Prisma model is the blueprint of a database table in `prisma/schema.prisma`.

- You define fields (for example `id`, `key`, `value`, timestamps).
- Prisma maps that definition to a PostgreSQL table.
- In M0-03 we will start with a small model: `SystemSetting`.

Plain meaning: a model is just "what columns this table has" written in Prisma syntax.

## 2) What is a migration?

A migration is a saved, versioned database structure change.

Typical flow:

1. Edit `prisma/schema.prisma`.
2. Run `npx prisma migrate dev --name <migration_name>`.
3. Prisma creates SQL files in `prisma/migrations/...`.
4. Other environments apply the same change with `prisma migrate deploy`.

Plain meaning: a migration is like a git commit for database schema changes.

## 3) What is seeding?

Seeding means inserting initial starter rows using `prisma/seed.ts`.

- It should be idempotent (safe to run more than once).
- In practice this is usually done with `upsert`.
- For M0-03, seed scope is only `SystemSetting` bootstrap rows.

Plain meaning: seeding gives the app a known starting data state.

## 4) Migration naming convention

Recommended style:

- lowercase
- snake_case
- short and descriptive
- include milestone/slice context

Pattern:

`<milestone>_<slice>_<what_changed>`

Examples:

- `m0_03_init_system_setting`
- `m1_01_create_public_lead`
- `m3_02_add_trip_slug_unique`

For this slice, the chosen migration name is:

`m0_03_init_system_setting`

## 5) How this repo actually runs the three things

| What                | Command                                            | Notes                                                                            |
| ------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------- |
| Create a migration  | `npx prisma migrate dev --name <short_snake_case>` | Runs against `DIRECT_URL` (`turaco_dev`). Read the generated SQL afterwards.     |
| Migrate the test DB | `npm run db:migrate:test`                          | Runs `prisma migrate deploy` with `prisma.test.config.ts` (`TEST_DATABASE_URL`). |
| Seed                | `npm run db:seed` (or `npx prisma db seed`)        | Upserts the rows in `src/prisma/system-setting-seed.ts`. Safe to run twice.      |

The seed entry is `src/prisma/seed.ts` rather than `prisma/seed.ts`: it is compiled by `nest build`, because Prisma 7 cannot run a TypeScript seed directly in this ESM project without adding another tool. The upsert logic lives in `src/prisma/system-setting-seed.ts`, which takes a Prisma client, so the same code runs from the script and from the tests.
