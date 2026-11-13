import { Logger, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { ROLES, type Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

type Prisma = ReturnType<typeof createTestPrismaClient>;

type Account = {
  agent: SignedInAgent;
  id: string;
  email: string;
};

const SIGN_IN_MESSAGE = 'Please sign in to continue';
const DEACTIVATED_MESSAGE = 'Your account is deactivated';
const VALIDATION_MESSAGE = 'Validation failed';

const ME_FIELDS = [
  'createdAt',
  'email',
  'emailVerified',
  'id',
  'image',
  'isActive',
  'name',
  'phone',
  'role',
];

describe('Profile /me (e2e)', () => {
  let app: INestApplication;
  let prisma: Prisma;
  let accounts: Record<Role, Account>;
  let deactivated: Account;

  async function openAccount(role: Role): Promise<Account> {
    const agent = await signInAs(app, role);
    const session = await agent.get('/api/auth/get-session').expect(200);
    return {
      agent,
      id: session.body.user.id as string,
      email: session.body.user.email as string,
    };
  }

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();

    accounts = {} as Record<Role, Account>;
    for (const role of ROLES) {
      accounts[role] = await openAccount(role);
    }

    // A dedicated user, deactivated during its test only (never reset above).
    deactivated = await openAccount('customer');
    await prisma.user.update({ where: { id: deactivated.id }, data: { isActive: false } });
  });

  afterAll(async () => {
    if (app !== undefined) {
      await app.close();
    }
    await prisma.$disconnect();
  });

  // Each test resets what it changed, so the shared per-role accounts stay put.
  afterEach(async () => {
    for (const role of ROLES) {
      await prisma.user.update({
        where: { id: accounts[role].id },
        data: { name: `${role} test user`, phone: null, isActive: true },
      });
    }
  });

  function signedOut() {
    return request(app.getHttpServer());
  }

  async function expectValidationError(
    account: Account,
    body: Record<string, unknown>,
    problem: { field: string; message: string },
  ): Promise<void> {
    const response = await account.agent.patch('/api/v1/me').send(body).expect(400);

    expect(response.body).toEqual({
      statusCode: 400,
      message: VALIDATION_MESSAGE,
      errors: [problem],
    });
  }

  it("AC-1 GET /me returns the session user's own profile and no secrets", async () => {
    const sales = accounts.sales;

    const response = await sales.agent.get('/api/v1/me').expect(200);

    expect(Object.keys(response.body).sort()).toEqual(ME_FIELDS);
    expect(response.body).toMatchObject({
      id: sales.id,
      name: 'sales test user',
      email: sales.email,
      emailVerified: true,
      image: null,
      phone: null,
      role: 'sales',
      isActive: true,
    });
    expect(new Date(response.body.createdAt as string).toISOString()).toBe(response.body.createdAt);
  });

  it('AC-2 PATCH /me saves a trimmed name and keeps the phone', async () => {
    const sales = accounts.sales;

    await sales.agent
      .patch('/api/v1/me')
      .send({ countryCode: '+92', phoneNumber: '0300 1111111' })
      .expect(200);

    const response = await sales.agent
      .patch('/api/v1/me')
      .send({ name: '  Ayesha Khan  ' })
      .expect(200);

    expect(response.body).toMatchObject({
      id: sales.id,
      name: 'Ayesha Khan',
      phone: '+923001111111',
    });
    expect(Object.keys(response.body).sort()).toEqual(ME_FIELDS);

    const fetched = await sales.agent.get('/api/v1/me').expect(200);
    expect(fetched.body).toMatchObject({ name: 'Ayesha Khan', phone: '+923001111111' });
  });

  it('AC-3 PATCH /me saves the phone in E.164 and keeps the name', async () => {
    const sales = accounts.sales;

    const response = await sales.agent
      .patch('/api/v1/me')
      .send({ countryCode: '+92', phoneNumber: '0300 1234567' })
      .expect(200);

    expect(response.body).toMatchObject({
      id: sales.id,
      name: 'sales test user',
      phone: '+923001234567',
    });

    const fetched = await sales.agent.get('/api/v1/me').expect(200);
    expect(fetched.body.phone).toBe('+923001234567');
  });

  it('AC-4 PATCH /me with phoneNumber null removes the phone', async () => {
    const customer = accounts.customer;

    await customer.agent
      .patch('/api/v1/me')
      .send({ countryCode: '+92', phoneNumber: '0300 7654321' })
      .expect(200);

    const response = await customer.agent
      .patch('/api/v1/me')
      .send({ phoneNumber: null })
      .expect(200);

    expect(response.body.phone).toBeNull();
    const fetched = await customer.agent.get('/api/v1/me').expect(200);
    expect(fetched.body.phone).toBeNull();
  });

  it('AC-5 400 for empty body, bad name, half a phone pair and a refused phone; nothing saved', async () => {
    const sales = accounts.sales;
    const before = await sales.agent.get('/api/v1/me').expect(200);

    await expectValidationError(
      sales,
      {},
      {
        field: 'name',
        message: 'Send at least one of name or phone',
      },
    );
    await expectValidationError(
      sales,
      { role: 'super_admin', isActive: false },
      {
        field: 'name',
        message: 'Send at least one of name or phone',
      },
    );
    await expectValidationError(
      sales,
      { name: '   ' },
      {
        field: 'name',
        message: 'Name is required',
      },
    );
    await expectValidationError(
      sales,
      { name: 'x'.repeat(101) },
      {
        field: 'name',
        message: 'Name must be at most 100 characters',
      },
    );
    await expectValidationError(
      sales,
      { name: 42 },
      {
        field: 'name',
        message: 'name must be a string',
      },
    );
    await expectValidationError(
      sales,
      { phoneNumber: '0300 1234567' },
      {
        field: 'countryCode',
        message: 'Country code is required',
      },
    );
    await expectValidationError(
      sales,
      { countryCode: '+92' },
      {
        field: 'phoneNumber',
        message: 'Phone number is required',
      },
    );
    await expectValidationError(
      sales,
      { countryCode: '+92', phoneNumber: '12' },
      {
        field: 'phoneNumber',
        message: 'Phone number is too short',
      },
    );
    await expectValidationError(
      sales,
      { countryCode: '+92', phoneNumber: 'no digits' },
      {
        field: 'phoneNumber',
        message: 'Phone number is required',
      },
    );

    const after = await sales.agent.get('/api/v1/me').expect(200);
    expect(after.body).toEqual(before.body);
  });

  it('AC-6 role, isActive, email, id and userId in the body are ignored', async () => {
    const customer = accounts.customer;

    const response = await customer.agent
      .patch('/api/v1/me')
      .send({
        name: 'Ignored Fields',
        role: 'super_admin',
        isActive: false,
        email: 'attacker@example.com',
        emailVerified: false,
        id: randomUUID(),
        userId: randomUUID(),
      })
      .expect(200);

    expect(response.body).toMatchObject({ id: customer.id, name: 'Ignored Fields' });

    const row = await prisma.user.findUniqueOrThrow({ where: { id: customer.id } });
    expect(row.role).toBe('customer');
    expect(row.isActive).toBe(true);
    expect(row.email).toBe(customer.email);
    expect(row.emailVerified).toBe(true);
  });

  it('AC-7 a PATCH by one user never changes another user', async () => {
    const sales = accounts.sales;
    const customer = accounts.customer;

    const before = await customer.agent.get('/api/v1/me').expect(200);
    await sales.agent.patch('/api/v1/me').send({ name: 'Sales Only' }).expect(200);

    const after = await customer.agent.get('/api/v1/me').expect(200);
    expect(after.body).toEqual(before.body);
    expect(after.body.name).toBe('customer test user');
  });

  it('AC-8 all five roles may GET and PATCH /me', async () => {
    for (const role of ROLES) {
      const account = accounts[role];

      const fetched = await account.agent.get('/api/v1/me').expect(200);
      expect(fetched.body.id).toBe(account.id);
      expect(fetched.body.role).toBe(role);

      const patched = await account.agent
        .patch('/api/v1/me')
        .send({ name: `${role} renamed` })
        .expect(200);
      expect(patched.body).toMatchObject({ id: account.id, name: `${role} renamed` });
    }
  });

  it('AC-8 signed out is 401 on both /me routes', async () => {
    const responses = await Promise.all([
      signedOut().get('/api/v1/me'),
      signedOut().patch('/api/v1/me').send({ name: 'Signed Out' }),
    ]);

    for (const response of responses) {
      expect(response.status).toBe(401);
      expect(response.body.message).toBe(SIGN_IN_MESSAGE);
    }
  });

  it('AC-8 deactivated user is 401 on both /me routes', async () => {
    const responses = await Promise.all([
      deactivated.agent.get('/api/v1/me'),
      deactivated.agent.patch('/api/v1/me').send({ name: 'Deactivated' }),
    ]);

    for (const response of responses) {
      expect(response.status).toBe(401);
      expect(response.body.message).toBe(DEACTIVATED_MESSAGE);
    }
  });

  it('AC-9 the update log line has the user id and field names, never the values', async () => {
    const customer = accounts.customer;
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    try {
      const response = await customer.agent
        .patch('/api/v1/me')
        .send({
          name: 'Secret Profile Name',
          countryCode: '+92',
          phoneNumber: '0300 5556667',
        })
        .expect(200);

      const requestId = String(response.headers['x-request-id']);
      const writes = log.mock.calls
        .map((call) => String(call[0]))
        .filter((line) => line.includes('Profile updated'));

      expect(writes).toHaveLength(1);
      const line = writes[0] ?? '';
      expect(line).toContain(`userId=${customer.id}`);
      expect(line).toContain('fields=name,phone');
      expect(line).toContain(`requestId=${requestId}`);
      expect(line).not.toContain('Secret Profile Name');
      expect(line).not.toContain('+923005556667');
      expect(line).not.toContain('0300 5556667');
      expect(line).not.toContain(customer.email);
    } finally {
      log.mockRestore();
    }
  });
});
