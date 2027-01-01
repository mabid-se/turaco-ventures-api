import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';
import { withConnectTimeout } from './src/prisma/prisma.logic.js';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    // The seed entry lives in src/ so `nest build` compiles it; see
    // docs/specs/M0/M0-03-prisma-and-test-database.spec.md.
    seed: 'npm run db:seed',
  },
  // The CLI's engine needs a longer connection budget than its 5 second
  // default on a high-latency link to Neon; see `withConnectTimeout`.
  datasource: { url: withConnectTimeout(env('DIRECT_URL')) },
});
