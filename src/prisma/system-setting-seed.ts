import type { PrismaClient } from '../generated/prisma/client.js';

/**
 * The bootstrap settings every environment gets. Deterministic and idempotent:
 * running the seed again restores these values instead of duplicating rows.
 */
export type SystemSettingSeedRow = {
  readonly key: string;
  readonly value: string;
};

export const SYSTEM_SETTING_SEED_ROWS: readonly SystemSettingSeedRow[] = [
  { key: 'company_name', value: 'Turaco Ventures' },
  { key: 'currency', value: 'PKR' },
  { key: 'timezone', value: 'Asia/Karachi' },
];

/**
 * Upserts the seed rows and returns how many were written. It takes the client
 * as an argument so the same code runs from `npm run db:seed` and from tests.
 */
export async function seedSystemSettings(
  client: PrismaClient,
  rows: readonly SystemSettingSeedRow[] = SYSTEM_SETTING_SEED_ROWS,
): Promise<number> {
  for (const row of rows) {
    await client.systemSetting.upsert({
      where: { key: row.key },
      update: { value: row.value, deletedAt: null },
      create: { key: row.key, value: row.value },
    });
  }

  return rows.length;
}
