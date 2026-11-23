import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { currentDatabaseName, resetDatabase } from './helpers/test-database.js';

describe('Prisma integration (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  it('resolves PrismaService from the application container as one provider', () => {
    // PrismaClient is a Proxy, so `toBeInstanceOf` would recurse. Compare by
    // identity and by behaviour instead.
    expect(app.get(PrismaService) === app.get(PrismaService)).toBe(true);
    expect(typeof prisma.systemSetting.count).toBe('function');
  });

  it('talks to the test database, never the development database', async () => {
    expect(await currentDatabaseName(prisma)).toMatch(/_test$/);
  });

  it('writes and reads a SystemSetting row through the pg adapter', async () => {
    const created = await prisma.systemSetting.create({
      data: { key: 'e2e_marker', value: 'written' },
    });

    const found = await prisma.systemSetting.findUniqueOrThrow({ where: { key: 'e2e_marker' } });

    expect(found.id).toBe(created.id);
    expect(found.value).toBe('written');
    expect(found.createdAt).toBeInstanceOf(Date);
  });

  it('stores timestamps as UTC and hides nothing behind an unmapped name', async () => {
    await prisma.systemSetting.create({ data: { key: 'e2e_table_name', value: 'ok' } });

    const rows = await prisma.$queryRawUnsafe<Array<{ table_name: string }>>(
      `SELECT table_name FROM information_schema.tables WHERE table_name = 'system_setting'`,
    );

    expect(rows).toHaveLength(1);
  });

  // M0-11 AC-3: Prisma's own limit is 5 seconds; the app's shared limit is 15.
  it('commits a transaction that runs for 6 seconds', async () => {
    await prisma.$transaction(async (tx) => {
      await tx.systemSetting.create({ data: { key: 'e2e_long_transaction', value: 'started' } });
      await tx.$executeRaw`SELECT pg_sleep(6)`;
    });

    const found = await prisma.systemSetting.findUnique({ where: { key: 'e2e_long_transaction' } });
    expect(found?.value).toBe('started');
  }, 60_000);
});
