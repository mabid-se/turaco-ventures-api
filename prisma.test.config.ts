import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';
import { withConnectTimeout } from './src/prisma/prisma.logic.js';

/**
 * Used only by `npm run db:migrate:test`. Pointing Prisma's datasource at
 * `TEST_DATABASE_URL` is what keeps migrations and test resets away from the
 * development database. The guard in `src/prisma/prisma.logic.ts` re-checks the
 * `_test` suffix when the tests connect.
 */
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: withConnectTimeout(env('TEST_DATABASE_URL')) },
});
