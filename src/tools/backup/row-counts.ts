import pg from 'pg';
import type { RowCounts } from './backup.logic.js';

/** Neon may be asleep; waking it takes a few seconds. */
const CONNECT_TIMEOUT_MS = 30_000;

/**
 * Exact row counts of every table in the `public` schema, Prisma's migration
 * table included. Used on production just before the dump and on the restored
 * copy (M7-02 AC-4). It only reads.
 */
export async function countRows(connectionString: string): Promise<RowCounts> {
  const client = new pg.Client({ connectionString, connectionTimeoutMillis: CONNECT_TIMEOUT_MS });
  await client.connect();
  try {
    const tables = await client.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
       ORDER BY table_name`,
    );
    const counts: RowCounts = {};
    for (const { table_name: table } of tables.rows) {
      // Table names come from the catalog, not from a person; quoting keeps them exact.
      const quoted = `"public"."${table.replaceAll('"', '""')}"`;
      const result = await client.query<{ rows: number }>(
        `SELECT count(*)::int AS rows FROM ${quoted}`,
      );
      counts[table] = result.rows[0]?.rows ?? 0;
    }
    return counts;
  } finally {
    await client.end();
  }
}
