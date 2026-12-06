import { compareRowCounts } from '../src/tools/backup/backup.logic.js';
import { countRows } from '../src/tools/backup/row-counts.js';
import { requireTestDatabaseUrl } from './helpers/test-db-guard.js';

/**
 * M7-02 AC-4: the row check of the nightly restore test. The counts come from
 * the real test database, the same way the backup job reads production and
 * the restored copy.
 */
describe('Backup row check (M7-02)', () => {
  const url = requireTestDatabaseUrl(process.env);

  it('test database checked against its counts', async () => {
    const counts = await countRows(url);

    // Every migrated table is counted, Prisma's own table included.
    expect(counts).toHaveProperty('payment');
    expect(counts).toHaveProperty('audit_log');
    expect(counts['_prisma_migrations']).toBeGreaterThan(0);
    expect(Object.values(counts).every((rows) => Number.isInteger(rows) && rows >= 0)).toBe(true);

    // A copy compared with itself passes.
    expect(compareRowCounts(counts, await countRows(url))).toEqual([]);

    // Production had one more payment, and a table the copy lacks: both fail.
    const before = { ...counts, payment: (counts['payment'] ?? 0) + 1, old_table: 3 };
    expect(compareRowCounts(before, counts)).toEqual([
      'Table old_table is missing from the restored copy',
      `Table payment has ${counts['payment']} rows; production had ${before.payment}`,
    ]);
  });
});
