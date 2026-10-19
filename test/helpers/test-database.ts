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

/** Truncates every table (except Prisma's bookkeeping table) in one statement. */
export async function resetDatabase(client: PrismaClient): Promise<void> {
  const rows = await client.$queryRawUnsafe<Array<{ table_name: string }>>(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public'
       AND table_type = 'BASE TABLE'
       AND table_name <> '_prisma_migrations'`,
  );

  if (rows.length === 0) {
    return;
  }

  const targets = rows.map((row) => `"public"."${row.table_name}"`).join(', ');
  await client.$executeRawUnsafe(`TRUNCATE TABLE ${targets} RESTART IDENTITY CASCADE`);
}

/** The name of the database the given client is really connected to. */
export async function currentDatabaseName(client: PrismaClient): Promise<string> {
  const rows = await client.$queryRawUnsafe<Array<{ current_database: string }>>(
    'SELECT current_database()',
  );
  return rows[0]?.current_database ?? '';
}
