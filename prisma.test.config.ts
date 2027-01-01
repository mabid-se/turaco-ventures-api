import 'dotenv/config';
import { defineConfig } from 'prisma/config';
import { requireTestDatabaseUrl, withConnectTimeout } from './src/prisma/prisma.logic.js';
import { loadTestDatabaseUrl } from './test/helpers/load-test-groups.js';

// The HTTP tests set this to migrate the database of one group (M9-13).
const groupUrl = process.env.TEST_GROUP_DATABASE_URL;
const url = groupUrl === undefined ? loadTestDatabaseUrl() : requireTestDatabaseUrl(groupUrl);

/**
 * Used by `npm run db:migrate:test` and the HTTP tests' global setup. Pointing Prisma's datasource at
 * `TEST_DATABASE_URL` is what keeps migrations and test resets away from the
 * development database. The guard in `src/prisma/prisma.logic.ts` refuses a name
 * without the `_test` suffix, and the project's `.env` wins over a setting on
 * the computer.
 */
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: withConnectTimeout(url) },
});
