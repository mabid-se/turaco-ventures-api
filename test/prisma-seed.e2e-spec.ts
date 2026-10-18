import type { PrismaClient } from './../src/generated/prisma/client.js';
import {
  SYSTEM_SETTING_SEED_ROWS,
  seedSystemSettings,
} from './../src/prisma/system-setting-seed.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

describe('SystemSetting seed (e2e)', () => {
  let prisma: PrismaClient;

  beforeAll(() => {
    prisma = createTestPrismaClient();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  it('inserts every seed row', async () => {
    const written = await seedSystemSettings(prisma);

    expect(written).toBe(SYSTEM_SETTING_SEED_ROWS.length);
    expect(await prisma.systemSetting.count()).toBe(SYSTEM_SETTING_SEED_ROWS.length);
  });

  it('is idempotent: a second run changes no row and creates no duplicate', async () => {
    await seedSystemSettings(prisma);
    const first = await prisma.systemSetting.findMany({ orderBy: { key: 'asc' } });

    await seedSystemSettings(prisma);
    const second = await prisma.systemSetting.findMany({ orderBy: { key: 'asc' } });

    // `updatedAt` moves on every upsert; identity, creation time and content must not.
    const stable = (rows: typeof second) =>
      rows.map((row) => ({
        id: row.id,
        key: row.key,
        value: row.value,
        createdAt: row.createdAt.toISOString(),
        deletedAt: row.deletedAt,
      }));

    expect(second).toHaveLength(first.length);
    expect(stable(second)).toEqual(stable(first));
  });

  it('restores a value that was changed by hand', async () => {
    await seedSystemSettings(prisma);
    const [seeded] = SYSTEM_SETTING_SEED_ROWS;

    await prisma.systemSetting.update({
      where: { key: seeded.key },
      data: { value: 'tampered' },
    });
    await seedSystemSettings(prisma);

    const row = await prisma.systemSetting.findUniqueOrThrow({ where: { key: seeded.key } });
    expect(row.value).toBe(seeded.value);
  });

  it('revives a row that was soft deleted', async () => {
    await seedSystemSettings(prisma);
    const [seeded] = SYSTEM_SETTING_SEED_ROWS;

    await prisma.systemSetting.update({
      where: { key: seeded.key },
      data: { deletedAt: new Date() },
    });
    await seedSystemSettings(prisma);

    const row = await prisma.systemSetting.findUniqueOrThrow({ where: { key: seeded.key } });
    expect(row.deletedAt).toBeNull();
  });
});
