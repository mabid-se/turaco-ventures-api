import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { requireTestDatabaseUrl } from './test-db-guard.js';

/**
 * Test-only Prisma helpers. Everything a test uses to reach the database goes
 * through here, so the `_test` guard runs first and no test can point at the
 * development database by accident.
 */

export function createTestPrismaClient(
  env: Record<string, string | undefined> = process.env,
): PrismaClient {
  const connectionString = requireTestDatabaseUrl(env);
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

/**
 * Empties every table (except Prisma's bookkeeping table) and restarts every
 * number sequence. Only tables that hold rows are truncated: emptying all of
 * them recreates hundreds of files and takes hundreds of locks each time, which
 * was most of the HTTP tests' running time (M9-13).
 */
export async function resetDatabase(client: PrismaClient): Promise<void> {
  const tables = await client.$queryRawUnsafe<Array<{ table_name: string }>>(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public'
       AND table_type = 'BASE TABLE'
       AND table_name <> '_prisma_migrations'`,
  );
  if (tables.length === 0) {
    return;
  }

  const probes = tables.map(
    ({ table_name: name }) =>
      `SELECT '${name}' AS table_name WHERE EXISTS (SELECT 1 FROM "public"."${name}")`,
  );
  const filled = await client.$queryRawUnsafe<Array<{ table_name: string }>>(
    probes.join(' UNION ALL '),
  );
  if (filled.length > 0) {
    const targets = filled.map((row) => `"public"."${row.table_name}"`).join(', ');
    await client.$executeRawUnsafe(`TRUNCATE TABLE ${targets} CASCADE`);
  }

  // `last_value` is empty until a sequence is used.
  await client.$executeRawUnsafe(
    `SELECT setval(format('%I.%I', schemaname, sequencename)::regclass, start_value, false)
     FROM pg_sequences WHERE schemaname = 'public' AND last_value IS NOT NULL`,
  );
}

/** The name of the database the given client is really connected to. */
export async function currentDatabaseName(client: PrismaClient): Promise<string> {
  const rows = await client.$queryRawUnsafe<Array<{ current_database: string }>>(
    'SELECT current_database()',
  );
  return rows[0]?.current_database ?? '';
}
