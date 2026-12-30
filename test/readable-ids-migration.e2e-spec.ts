import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Prisma } from '../src/generated/prisma/client.js';
import { createTestPrismaClient } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

/** Thrown at the end of each test, so the scratch schema is rolled back and never stays. */
class RollBack extends Error {}

const FOLDER = 'prisma/migrations';
const TABLES = ['hotel', 'vehicle', 'trip_run', 'booking_request', 'expense'] as const;
const COUNTERS = ['trip_run', 'booking_request', 'expense'] as const;

function migrationSql(): string {
  const name = readdirSync(FOLDER).find((folder) => folder.endsWith('_m9_02_readable_ids'));
  return readFileSync(path.join(FOLDER, name ?? 'missing', 'migration.sql'), 'utf8');
}

/**
 * M9-02 AC-6: the migration on tables that already hold rows. A scratch schema
 * gets copies of the five tables as they were before it, then the same SQL runs.
 */
describe('M9-02 migration of saved items (e2e)', () => {
  const prisma = createTestPrismaClient();

  afterAll(async () => {
    await prisma.$disconnect();
  });

  async function onOldTables(run: (tx: Prisma.TransactionClient) => Promise<void>): Promise<void> {
    const work = prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe('CREATE SCHEMA m9_02_scratch');
        await tx.$executeRawUnsafe('SET LOCAL search_path TO m9_02_scratch');
        for (const table of ['hotel', 'vehicle']) {
          await tx.$executeRawUnsafe(
            `CREATE TABLE ${table} (id int PRIMARY KEY, name text NOT NULL, created_at timestamptz(3) NOT NULL,
             updated_at timestamptz(3) NOT NULL DEFAULT '2026-01-01', deleted_at timestamptz(3))`,
          );
        }
        for (const table of COUNTERS) {
          await tx.$executeRawUnsafe(
            `CREATE TABLE ${table} (id int PRIMARY KEY, created_at timestamptz(3) NOT NULL,
             updated_at timestamptz(3) NOT NULL DEFAULT '2026-01-01', deleted_at timestamptz(3))`,
          );
        }
        await run(tx);
        throw new RollBack();
      },
      { timeout: 60_000 },
    );
    await expect(work).rejects.toBeInstanceOf(RollBack);
  }

  async function values(tx: Prisma.TransactionClient, table: string, column: string) {
    const rows = await tx.$queryRawUnsafe<Array<{ value: string }>>(
      `SELECT ${column} AS value FROM ${table} ORDER BY id`,
    );
    return rows.map((row) => row.value);
  }

  it.each(['hotel', 'vehicle'])('AC-6 %s rows get a slug, oldest first', async (table) => {
    await onOldTables(async (tx) => {
      const names = [
        [1, 'Pine Park Shogran', '2026-11-03', null],
        [2, 'Pine Park, Shogran!', '2026-11-01', '2026-11-09'],
        [3, 'Dēosai & Café Lodge', '2026-11-04', null],
        [4, 'ہوٹل', '2026-11-05', null],
        [5, 'New', '2026-11-06', null],
        [6, `${'a'.repeat(79)} b`, '2026-11-07', null],
        [7, 'a'.repeat(79), '2026-11-08', null],
        [8, 'Pine Park Shogran 2', '2026-11-09', null],
      ] as const;
      for (const [id, name, created, deleted] of names) {
        await tx.$executeRawUnsafe(
          `INSERT INTO ${table} (id, name, created_at, deleted_at)
           VALUES ($1, $2, $3::timestamptz, $4::timestamptz)`,
          id,
          name,
          created,
          deleted,
        );
      }
      await tx.$executeRawUnsafe(migrationSql());

      expect(await values(tx, table, 'slug')).toEqual([
        'pine-park-shogran-2',
        'pine-park-shogran',
        'deosai-cafe-lodge',
        table,
        'new-2',
        'a'.repeat(79),
        `${'a'.repeat(78)}-2`,
        'pine-park-shogran-2-2',
      ]);
      expect(await values(tx, table, 'updated_at::text LIKE $$2026-01-01%$$')).toEqual(
        names.map(() => true),
      );
    });
  });

  it('AC-6 runs, bookings and expenses are numbered by their Pakistan year; counters carry on', async () => {
    await onOldTables(async (tx) => {
      for (const table of COUNTERS) {
        await tx.$executeRawUnsafe(
          `INSERT INTO ${table} (id, created_at, deleted_at) VALUES
           (1, '2026-12-05T10:00:00Z', NULL),
           (2, '2026-12-04T10:00:00Z', '2026-12-06T10:00:00Z'),
           (3, '2025-06-01T10:00:00Z', NULL),
           (4, '2026-12-31T19:30:00Z', NULL)`,
        );
      }
      await tx.$executeRawUnsafe(migrationSql());

      const prefixes = { trip_run: 'TR', booking_request: 'BR', expense: 'EX' };
      for (const table of COUNTERS) {
        const prefix = prefixes[table];
        expect(await values(tx, table, 'number')).toEqual([
          `${prefix}-2026-0002`,
          `${prefix}-2026-0001`,
          `${prefix}-2025-0001`,
          `${prefix}-2027-0001`,
        ]);
        const counters = await tx.$queryRawUnsafe(
          `SELECT year, last_serial FROM ${table}_number_counter ORDER BY year`,
        );
        expect(counters).toEqual([
          { year: '2025', last_serial: 1 },
          { year: '2026', last_serial: 2 },
          { year: '2027', last_serial: 1 },
        ]);
      }
    });
  });

  it('AC-6 it runs on empty tables, and only adds', async () => {
    await onOldTables(async (tx) => {
      await tx.$executeRawUnsafe(migrationSql());
      for (const table of TABLES) {
        expect(await tx.$queryRawUnsafe(`SELECT * FROM ${table}`)).toEqual([]);
      }
    });
    expect(migrationSql()).not.toMatch(/\b(DROP (TABLE|COLUMN)|DELETE FROM|TRUNCATE)\b/i);
  });
});
