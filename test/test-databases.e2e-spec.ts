import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { inject } from 'vitest';
import { migrationNames, prepareTestDatabases } from './helpers/prepare-test-databases.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 60_000 });

async function query<T>(url: string, sql: string): Promise<T[]> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return (await client.query(sql)).rows as T[];
  } finally {
    await client.end();
  }
}

/** M9-13: the databases the HTTP tests run on, one for each group. */
describe('Test databases (M9-13)', () => {
  const urls = inject('testDatabaseUrls');

  it('AC-1, AC-3 this file runs on the database of its own group, from the project settings', async () => {
    const own = process.env.TEST_DATABASE_URL ?? '';

    expect(own).toBe(urls[Number(process.env.VITEST_POOL_ID) - 1]);
    const rows = await query<{ name: string }>(own, 'SELECT current_database() AS name');
    expect(`/${rows[0]?.name}`).toBe(new URL(own).pathname);
  });

  it('AC-2 every group has every migration', async () => {
    const expected = migrationNames();
    expect(expected.length).toBeGreaterThan(0);

    for (const url of urls) {
      const rows = await query<{ name: string }>(
        url,
        `SELECT migration_name AS name FROM _prisma_migrations
         WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY 1`,
      );
      expect(rows.map((row) => row.name)).toEqual(expect.arrayContaining(expected));
    }
  });

  it('AC-4 a wrong name is refused before anything is created', async () => {
    const [own = ''] = urls;
    const wrong = new URL(own);
    wrong.pathname = '/m9_13_wrong_name';

    await expect(prepareTestDatabases([own, wrong.toString()])).rejects.toThrow(/_test/);

    const found = await query(own, "SELECT 1 FROM pg_database WHERE datname = 'm9_13_wrong_name'");
    expect(found).toEqual([]);
  });

  it('says clearly that Postgres is not running, without the password', async () => {
    const closed = 'postgresql://postgres:secretpass@127.0.0.1:1/turaco_1_test';

    const failure = await prepareTestDatabases([closed]).catch((error: unknown) => error);

    expect(String(failure)).toMatch(/Postgres.*not reach/i);
    expect(String(failure)).not.toContain('secretpass');
  });

  describe('emptying the database before a test', () => {
    const prisma = createTestPrismaClient();
    const FILES = `SELECT relname AS name, relfilenode::text AS file FROM pg_class
      WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' ORDER BY 1`;

    beforeEach(() => resetDatabase(prisma));

    afterAll(async () => {
      await resetDatabase(prisma);
      await prisma.$disconnect();
    });

    it('empties every table that has rows, also the ones that point at it', async () => {
      const user = await prisma.user.create({
        data: { id: randomUUID(), name: 'Reset', email: 'reset@example.com' },
      });
      await prisma.account.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          accountId: 'reset',
          providerId: 'credential',
        },
      });

      await resetDatabase(prisma);

      expect(await prisma.user.count()).toBe(0);
      expect(await prisma.account.count()).toBe(0);
    });

    it('starts the vendor numbers again at 1, also when no vendor row is left', async () => {
      const next = "SELECT nextval('vendor_code_number_seq')::int AS value";
      await prisma.$queryRawUnsafe(next);

      await resetDatabase(prisma);

      expect(await prisma.$queryRawUnsafe(next)).toEqual([{ value: 1 }]);
    });

    it('leaves empty tables alone, which is what makes it fast', async () => {
      const before = await prisma.$queryRawUnsafe(FILES);

      await resetDatabase(prisma);

      expect(await prisma.$queryRawUnsafe(FILES)).toEqual(before);
    });
  });
});
