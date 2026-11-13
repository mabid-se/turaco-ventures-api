import { Logger, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { hashPassword } from 'better-auth/crypto';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/common/setup-app.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { runSeed } from '../src/prisma/seed.js';
import { seedSuperAdmin } from '../src/prisma/super-admin-seed.js';
import type { SuperAdminSeedInput } from '../src/prisma/super-admin-seed.logic.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 90_000 });

const PASSWORD = 'Password123!';
const SEED_INPUT: SuperAdminSeedInput = {
  email: 'owner@example.com',
  name: 'Owner Name',
  password: PASSWORD,
};

const REFUSED_MESSAGE =
  'A user with SEED_SUPER_ADMIN_EMAIL already exists with the role customer; ' +
  'the seed never promotes an existing account';

describe('Super admin seed (e2e)', () => {
  let prisma: PrismaClient;
  let app: INestApplication | undefined;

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

  /** The real Nest app, booted once and only when a test needs HTTP. */
  async function bootApp(): Promise<INestApplication> {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    return app;
  }

  function userIdOf(outcome: { kind: string; userId?: string }): string {
    expect(outcome.userId).toBeTypeOf('string');
    return outcome.userId ?? '';
  }

  it('AC-1 creates one super_admin user and one credential account with a hashed password', async () => {
    const outcome = await seedSuperAdmin(prisma, SEED_INPUT, hashPassword);

    expect(outcome.kind).toBe('created');
    const userId = userIdOf(outcome);

    const users = await prisma.user.findMany({ where: { email: SEED_INPUT.email } });
    expect(users).toHaveLength(1);
    const user = users[0]!;
    expect(user).toMatchObject({
      id: userId,
      name: 'Owner Name',
      email: 'owner@example.com',
      role: 'super_admin',
      isActive: true,
      emailVerified: true,
      phone: null,
      image: null,
    });

    const accounts = await prisma.account.findMany({ where: { userId } });
    expect(accounts).toHaveLength(1);
    const account = accounts[0]!;
    expect(account.providerId).toBe('credential');
    expect(account.accountId).toBe(userId);
    expect(account.password).toBeTypeOf('string');
    expect(account.password).not.toBe(PASSWORD);
    expect(account.password).not.toContain(PASSWORD);
  });

  it('AC-2 the seeded super admin signs in, GET /me says super_admin and GET /admin/staff is 200', async () => {
    await seedSuperAdmin(prisma, SEED_INPUT, hashPassword);
    const server = (await bootApp()).getHttpServer();
    const agent = request.agent(server);

    const signin = await agent
      .post('/api/auth/sign-in/email')
      .send({ email: SEED_INPUT.email, password: SEED_INPUT.password });
    expect(signin.status).toBe(200);

    const me = await agent.get('/api/v1/me');
    expect(me.status).toBe(200);
    expect(me.body.role).toBe('super_admin');
    expect(me.body.email).toBe(SEED_INPUT.email);

    const staff = await agent.get('/api/v1/admin/staff');
    expect(staff.status).toBe(200);
  });

  it('AC-3 a second run changes nothing and keeps a changed password hash', async () => {
    const first = await seedSuperAdmin(prisma, SEED_INPUT, hashPassword);
    const userId = userIdOf(first);
    const before = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    await prisma.account.updateMany({
      where: { userId },
      data: { password: 'changed-after-first-sign-in' },
    });

    const second = await seedSuperAdmin(prisma, SEED_INPUT, hashPassword);

    expect(second).toEqual({ kind: 'unchanged', userId });
    const after = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    expect(after.name).toBe(before.name);
    expect(after.email).toBe(before.email);
    expect(after.role).toBe('super_admin');
    expect(after.isActive).toBe(true);
    expect(after.createdAt.toISOString()).toBe(before.createdAt.toISOString());
    expect(after.updatedAt.toISOString()).toBe(before.updatedAt.toISOString());

    const account = await prisma.account.findFirstOrThrow({ where: { userId } });
    expect(account.password).toBe('changed-after-first-sign-in');
    expect(await prisma.user.count({ where: { email: SEED_INPUT.email } })).toBe(1);
    expect(await prisma.account.count({ where: { userId } })).toBe(1);
  });

  it('AC-6 an existing customer with that email is refused and left unchanged', async () => {
    const userId = randomUUID();
    await prisma.user.create({
      data: {
        id: userId,
        name: 'Existing Customer',
        email: SEED_INPUT.email,
        role: 'customer',
        emailVerified: true,
        isActive: true,
      },
    });
    await prisma.account.create({
      data: {
        id: randomUUID(),
        accountId: userId,
        providerId: 'credential',
        userId,
        password: 'keep-me',
      },
    });

    await expect(seedSuperAdmin(prisma, SEED_INPUT, hashPassword)).rejects.toThrow(REFUSED_MESSAGE);

    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    expect(user.role).toBe('customer');
    expect(user.isActive).toBe(true);
    expect(user.name).toBe('Existing Customer');
    const account = await prisma.account.findFirstOrThrow({ where: { userId } });
    expect(account.password).toBe('keep-me');
  });

  it('AC-7 an existing deactivated super admin stays deactivated', async () => {
    const userId = randomUUID();
    await prisma.user.create({
      data: {
        id: userId,
        name: 'Owner Name',
        email: SEED_INPUT.email,
        role: 'super_admin',
        emailVerified: true,
        isActive: false,
      },
    });

    const outcome = await seedSuperAdmin(prisma, SEED_INPUT, hashPassword);

    expect(outcome).toEqual({ kind: 'deactivated', userId });
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    expect(user.isActive).toBe(false);
    expect(user.role).toBe('super_admin');
    expect(await prisma.account.count({ where: { userId } })).toBe(0);
  });

  it('AC-8 a failing account insert leaves no user row behind', async () => {
    const existingUserId = randomUUID();
    const existingAccountId = randomUUID();
    await prisma.user.create({
      data: {
        id: existingUserId,
        name: 'Someone Else',
        email: 'someone@example.com',
        role: 'sales',
        emailVerified: true,
      },
    });
    await prisma.account.create({
      data: {
        id: existingAccountId,
        accountId: existingUserId,
        providerId: 'credential',
        userId: existingUserId,
        password: 'someone',
      },
    });

    // The first id is the new user, the second is the account row and clashes.
    const ids = [randomUUID(), existingAccountId];
    let next = 0;
    const generateId = (): string => ids[next++] ?? randomUUID();

    await expect(seedSuperAdmin(prisma, SEED_INPUT, hashPassword, generateId)).rejects.toThrow();

    expect(await prisma.user.count({ where: { email: SEED_INPUT.email } })).toBe(0);
    expect(await prisma.user.count()).toBe(1);
  });

  it('AC-9 log lines carry the outcome and user id, never the email, name or password', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    try {
      await runSeed(
        {
          SEED_SUPER_ADMIN_EMAIL: SEED_INPUT.email,
          SEED_SUPER_ADMIN_PASSWORD: SEED_INPUT.password,
          SEED_SUPER_ADMIN_NAME: SEED_INPUT.name,
        },
        prisma,
      );

      const lines = [...log.mock.calls, ...warn.mock.calls, ...error.mock.calls].map((call) =>
        String(call[0]),
      );
      const created = lines.find((line) => line.startsWith('Super admin: created '));
      expect(created).toBeDefined();

      const user = await prisma.user.findUniqueOrThrow({ where: { email: SEED_INPUT.email } });
      expect(created).toContain(`userId=${user.id}`);

      for (const line of lines) {
        expect(line).not.toContain(SEED_INPUT.email);
        expect(line).not.toContain(SEED_INPUT.name);
        expect(line).not.toContain(SEED_INPUT.password);
      }
    } finally {
      log.mockRestore();
      warn.mockRestore();
      error.mockRestore();
    }
  });

  it('invalid variables stop the seed before system settings are written', async () => {
    await expect(
      runSeed(
        { SEED_SUPER_ADMIN_EMAIL: 'not-an-email', SEED_SUPER_ADMIN_PASSWORD: PASSWORD },
        prisma,
      ),
    ).rejects.toThrow('SEED_SUPER_ADMIN_EMAIL must be a valid email address');

    expect(await prisma.systemSetting.count()).toBe(0);
    expect(await prisma.user.count()).toBe(0);
    expect(await prisma.destination.count()).toBe(0);
  });
});
