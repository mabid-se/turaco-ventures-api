import { Logger, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/common/setup-app.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { runE2eSeed } from '../src/prisma/e2e-seed.js';
import { E2E_SEED_ACCOUNTS, E2E_SEED_MESSAGES } from '../src/prisma/e2e-seed.logic.js';
import { SYSTEM_SETTING_SEED_ROWS } from '../src/prisma/system-setting-seed.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 120_000 });

const PASSWORD = 'Password123!';
const ENV = { E2E_SEED_PASSWORD: PASSWORD };
const DEV_URL = 'postgresql://postgres:postgres@localhost:5432/turaco_dev';

describe('E2E test seed (e2e)', () => {
  let prisma: PrismaClient;
  let app: INestApplication | undefined;
  const testUrl = process.env.TEST_DATABASE_URL;

  beforeAll(() => {
    prisma = createTestPrismaClient();
  });

  afterAll(async () => {
    if (app !== undefined) {
      await app.close();
    }
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  async function bootApp(): Promise<INestApplication> {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    return app;
  }

  it('AC-1, AC-5 fills an empty database: settings, starter content and six active, verified accounts', async () => {
    const result = await runE2eSeed(ENV, prisma, testUrl);

    expect(result.accounts.map((row) => row.kind)).toEqual(Array(6).fill('created'));
    expect(await prisma.systemSetting.count()).toBe(SYSTEM_SETTING_SEED_ROWS.length);
    expect(await prisma.destination.count()).toBe(result.starter.destinations);
    expect(result.starter.destinations).toBeGreaterThan(0);
    expect(await prisma.trip.count()).toBeGreaterThan(0);

    for (const account of E2E_SEED_ACCOUNTS) {
      const user = await prisma.user.findUniqueOrThrow({
        where: { email: account.email },
        include: { accounts: true },
      });
      expect(user).toMatchObject({
        name: account.name,
        role: account.role,
        phone: account.phone,
        isActive: true,
        emailVerified: true,
      });
      expect(user.accounts).toHaveLength(1);
      expect(user.accounts[0]?.providerId).toBe('credential');
      expect(user.accounts[0]?.password).not.toContain(PASSWORD);
    }
    expect(await prisma.user.count()).toBe(6);
  });

  it('AC-4 each account signs in with the shared password and GET /me shows its role', async () => {
    await runE2eSeed(ENV, prisma, testUrl);
    const server = (await bootApp()).getHttpServer();

    for (const account of E2E_SEED_ACCOUNTS) {
      const agent = request.agent(server);
      const signIn = await agent
        .post('/api/auth/sign-in/email')
        .send({ email: account.email, password: PASSWORD });
      // The role sits next to the status so a failure names the account.
      expect({ role: account.role, status: signIn.status }).toEqual({
        role: account.role,
        status: 200,
      });

      const me = await agent.get('/api/v1/me');
      expect({ status: me.status, role: me.body.role }).toEqual({
        status: 200,
        role: account.role,
      });
    }
  });

  it('AC-6 a second run adds nothing and keeps a changed password', async () => {
    await runE2eSeed(ENV, prisma, testUrl);
    const sales = await prisma.user.findUniqueOrThrow({
      where: { email: 'test-sales@example.com' },
    });
    await prisma.account.updateMany({
      where: { userId: sales.id },
      data: { password: 'changed-after-first-sign-in' },
    });

    const second = await runE2eSeed(ENV, prisma, testUrl);

    expect(second.accounts.map((row) => row.kind)).toEqual(Array(6).fill('unchanged'));
    expect(second.accounts.find((row) => row.role === 'sales')?.userId).toBe(sales.id);
    expect(await prisma.user.count()).toBe(6);
    expect(await prisma.account.count()).toBe(6);
    const account = await prisma.account.findFirstOrThrow({ where: { userId: sales.id } });
    expect(account.password).toBe('changed-after-first-sign-in');
  });

  it('AC-7 an email taken by another role stops the seed and that user keeps its role', async () => {
    const userId = randomUUID();
    await prisma.user.create({
      data: {
        id: userId,
        name: 'Someone',
        email: 'test-sales@example.com',
        role: 'customer',
        emailVerified: true,
      },
    });

    await expect(runE2eSeed(ENV, prisma, testUrl)).rejects.toThrow(
      'test-sales@example.com already exists with the role customer; the e2e seed never changes a role',
    );

    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    expect(user.role).toBe('customer');
    expect(await prisma.account.count({ where: { userId } })).toBe(0);
  });

  it('AC-2 a database name without _test stops the seed before any write', async () => {
    await expect(runE2eSeed(ENV, prisma, DEV_URL)).rejects.toThrow(E2E_SEED_MESSAGES.database);

    expect(await prisma.systemSetting.count()).toBe(0);
    expect(await prisma.destination.count()).toBe(0);
    expect(await prisma.user.count()).toBe(0);
  });

  it('AC-3 a missing password stops the seed before any write', async () => {
    await expect(runE2eSeed({}, prisma, testUrl)).rejects.toThrow(E2E_SEED_MESSAGES.password);

    expect(await prisma.systemSetting.count()).toBe(0);
    expect(await prisma.user.count()).toBe(0);
  });

  it('log lines carry the role, outcome and user id, never an email or the password', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    try {
      await runE2eSeed(ENV, prisma, testUrl);
      const lines = log.mock.calls.map((call) => String(call[0]));

      const sales = await prisma.user.findUniqueOrThrow({
        where: { email: 'test-sales@example.com' },
      });
      expect(lines).toContain(`E2E seed: sales created userId=${sales.id}`);
      for (const line of lines) {
        expect(line).not.toContain('@example.com');
        expect(line).not.toContain(PASSWORD);
      }
    } finally {
      log.mockRestore();
    }
  });
});
