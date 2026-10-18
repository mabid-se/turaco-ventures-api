import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    // The seed entry lives in src/ so `nest build` compiles it; see
    // docs/specs/M0-03-prisma-and-test-database.spec.md.
    seed: 'npm run db:seed',
  },
  datasource: { url: env('DIRECT_URL') },
});
