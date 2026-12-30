import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import type { AppConfigService } from '../src/config/app-config.service.js';
import { StorageService, type StorageSettings } from '../src/uploads/storage.service.js';
import { testNumber } from './factories/public-content.factory.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

/** Offline fake settings: signing a link is local maths, nothing reaches storage. */
const FAKE_STORAGE: StorageSettings = {
  endpoint: 'https://account-id.r2.cloudflarestorage.com',
  region: 'auto',
  bucket: 'turaco-images',
  accessKeyId: 'test-access-key-id',
  secretAccessKey: 'test-secret-access-key',
  publicUrl: 'https://images.example.com',
};

const ADMIN = '/api/v1/admin';
const ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];
const RECEIPT = 'https://images.example.com/expense/2026/7b0c1c3e-3f7a-4d8e-9a51-2f4b6c8d0e12.jpg';
const FUTURE_END = '2099-12-31';
const PAST_END = '2026-11-01';

type RunStatus = 'planned' | 'ongoing' | 'completed' | 'cancelled';

describe('M6-02 expenses (e2e)', () => {
  let app: INestApplication;
  const prisma = createTestPrismaClient();
  const agents = new Map<Role | 'omar', SignedInAgent>();
  const ids = new Map<Role | 'omar', string>();
  const categories = new Map<string, string>();

  beforeAll(async () => {
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(StorageService)
      .useValue(new StorageService({ storage: FAKE_STORAGE } as AppConfigService))
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    const people: Array<[Role | 'omar', Role]> = [
      ...ROLES.map((role): [Role, Role] => [role, role]),
      ['omar', 'operations'],
    ];
    for (const [key, role] of people) {
      const signed = await signInAs(app, role);
      agents.set(key, signed);
      const session = await signed.get('/api/auth/get-session').expect(200);
      ids.set(key, session.body.user.id as string);
    }
    for (const [name, isActive] of [
      ['Fuel', true],
      ['Meals', true],
      ['Tips', false],
    ] as const) {
      const row = await prisma.expenseCategory.create({ data: { name, isActive } });
      categories.set(name, row.id);
    }
  });

  afterAll(async () => {
    await app?.close();
    await prisma.$disconnect();
  });

  function agent(key: Role | 'omar'): SignedInAgent {
    const found = agents.get(key);
    if (found === undefined) {
      throw new Error(`No signed-in agent for ${key}`);
    }
    return found;
  }

  function idOf(key: Role | 'omar'): string {
    return ids.get(key) as string;
  }

  function category(name: string): string {
    return categories.get(name) as string;
  }

  /**
   * A run created by Bilal (the `operations` agent). As the API does (M6-01b),
   * an operations creator is put on its staff list, so he is assigned to it.
   */
  async function createRun(
    options: { endDate?: string; status?: RunStatus; by?: Role | 'omar'; archived?: boolean } = {},
  ): Promise<string> {
    const creator = options.by ?? 'operations';
    const onStaff = creator === 'operations' || creator === 'omar';
    const row = await prisma.tripRun.create({
      data: {
        number: testNumber('TR'),
        title: 'Hunza Valley',
        startDate: new Date('2026-10-28T00:00:00.000Z'),
        endDate: new Date(`${options.endDate ?? FUTURE_END}T00:00:00.000Z`),
        status: options.status ?? 'ongoing',
        customerName: 'Ayesha Khan',
        peopleCount: 4,
        createdById: idOf(creator),
        deletedAt: options.archived === true ? new Date() : null,
        ...(onStaff
          ? { staff: { create: { userId: idOf(creator), addedById: idOf(creator) } } }
          : {}),
      },
    });
    return row.id;
  }

  async function createExpense(
    runId: string,
    data: {
      by?: Role | 'omar';
      categoryName?: string;
      amount?: number;
      paymentMethod?: 'cash' | 'transaction';
      spentAt?: string;
    } = {},
  ): Promise<string> {
    const row = await prisma.expense.create({
      data: {
        number: testNumber('EX'),
        tripRunId: runId,
        categoryId: category(data.categoryName ?? 'Fuel'),
        amount: data.amount ?? 1000,
        paymentMethod: data.paymentMethod ?? 'cash',
        spentAt: new Date(data.spentAt ?? '2026-11-01T06:00:00.000Z'),
        addedById: idOf(data.by ?? 'operations'),
      },
    });
    return row.id;
  }

  function fuel(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return { amount: 4500, categoryId: category('Fuel'), paymentMethod: 'cash', ...overrides };
  }

  function fields(body: { errors?: Array<{ field: string }> }): string[] {
    return (body.errors ?? []).map((error) => error.field);
  }

  it('AC-3 adds an expense; spentAt defaults to now', async () => {
    const runId = await createRun();
    const before = Date.now();
    const response = await agent('operations')
      .post(`${ADMIN}/trip-runs/${runId}/expenses`)
      .send(fuel({ note: 'Diesel at Gilgit' }))
      .expect(201);

    expect(response.body).toMatchObject({
      tripRun: { id: runId, title: 'Hunza Valley' },
      amount: 4500,
      category: { id: category('Fuel'), name: 'Fuel', isActive: true },
      paymentMethod: 'cash',
      note: 'Diesel at Gilgit',
      receiptUrl: null,
      addedBy: { id: idOf('operations'), name: 'operations test user', image: null },
      editableUntil: '2100-01-01T19:00:00.000Z',
    });
    const spentAt = Date.parse(response.body.spentAt as string);
    expect(spentAt).toBeGreaterThanOrEqual(before - 1000);
    expect(spentAt).toBeLessThanOrEqual(Date.now() + 1000);

    const detail = await agent('operations')
      .get(`${ADMIN}/expenses/${response.body.id as string}`)
      .expect(200);
    expect(detail.body).toEqual(response.body);
  });

  it('AC-3 refuses bad amounts, methods, missing category and a future spentAt', async () => {
    const runId = await createRun();
    const path = `${ADMIN}/trip-runs/${runId}/expenses`;
    const cases: Array<[Record<string, unknown>, string]> = [
      [fuel({ amount: 0 }), 'amount'],
      [fuel({ amount: 12.5 }), 'amount'],
      [fuel({ amount: 10_000_001 }), 'amount'],
      [fuel({ paymentMethod: 'card' }), 'paymentMethod'],
      [fuel({ categoryId: undefined }), 'categoryId'],
      [fuel({ note: 'x'.repeat(501) }), 'note'],
      [fuel({ spentAt: new Date(Date.now() + 86_400_000).toISOString() }), 'spentAt'],
    ];
    for (const [body, field] of cases) {
      const response = await agent('accounts').post(path).send(body).expect(400);
      expect(fields(response.body)).toContain(field);
    }
    expect(await prisma.expense.count({ where: { tripRunId: runId } })).toBe(0);
  });

  it('AC-4 inactive category refused, old rows kept', async () => {
    const runId = await createRun();
    const refused = await agent('operations')
      .post(`${ADMIN}/trip-runs/${runId}/expenses`)
      .send(fuel({ categoryId: category('Tips') }))
      .expect(400);
    expect(refused.body.errors).toEqual([
      { field: 'categoryId', message: 'Choose an active expense category' },
    ]);
    await agent('operations')
      .post(`${ADMIN}/trip-runs/${runId}/expenses`)
      .send(fuel({ categoryId: '00000000-0000-4000-8000-000000000000' }))
      .expect(400);

    const onTips = await createExpense(runId, { categoryName: 'Tips' });
    const onFuel = await createExpense(runId);
    const list = await agent('operations').get(`${ADMIN}/trip-runs/${runId}/expenses`).expect(200);
    const tipsRow = list.body.data.find((row: { id: string }) => row.id === onTips);
    expect(tipsRow.category).toEqual({ id: category('Tips'), name: 'Tips', isActive: false });

    await agent('accounts')
      .patch(`${ADMIN}/expenses/${onFuel}`)
      .send({ categoryId: category('Tips') })
      .expect(400);
    await agent('accounts').patch(`${ADMIN}/expenses/${onTips}`).send({ amount: 700 }).expect(200);
  });

  it('AC-5 category, method and date filters', async () => {
    const runId = await createRun();
    const early = await createExpense(runId, { spentAt: '2026-10-28T05:00:00.000Z' });
    const meals = await createExpense(runId, {
      categoryName: 'Meals',
      paymentMethod: 'transaction',
      spentAt: '2026-10-29T20:00:00.000Z', // October 30th in Pakistan
    });
    const late = await createExpense(runId, { spentAt: '2026-10-31T05:00:00.000Z' });
    const archived = await createExpense(runId);
    await prisma.expense.update({ where: { id: archived }, data: { deletedAt: new Date() } });
    const path = `${ADMIN}/trip-runs/${runId}/expenses`;
    const listIds = async (query: string): Promise<string[]> => {
      const response = await agent('admin').get(`${path}${query}`).expect(200);
      return response.body.data.map((row: { id: string }) => row.id);
    };

    const all = await agent('admin').get(path).expect(200);
    expect(all.body.data.map((row: { id: string }) => row.id)).toEqual([late, meals, early]);
    expect(all.body.meta).toEqual({ page: 1, pageSize: 20, total: 3 });
    expect(await listIds(`?categoryId=${category('Meals')}`)).toEqual([meals]);
    expect(await listIds('?paymentMethod=cash')).toEqual([late, early]);
    expect(await listIds('?from=2026-10-30&to=2026-10-30')).toEqual([meals]);
    expect(await listIds('?from=2026-10-30')).toEqual([late, meals]);
    await agent('admin').get(`${path}?from=30-10-2026`).expect(400);
    await agent('admin').get(`${path}?paymentMethod=card`).expect(400);
  });

  it('AC-6 only assigned operations; edits own', async () => {
    const runId = await createRun();
    const bilals = await createExpense(runId);
    const accounts = await createExpense(runId, { by: 'accounts' });

    const list = await agent('operations').get(`${ADMIN}/trip-runs/${runId}/expenses`).expect(200);
    expect(list.body.data.map((row: { id: string }) => row.id).sort()).toEqual(
      [bilals, accounts].sort(),
    );
    await agent('operations')
      .patch(`${ADMIN}/expenses/${bilals}`)
      .send({ amount: 900 })
      .expect(200);
    const notOwn = await agent('operations')
      .patch(`${ADMIN}/expenses/${accounts}`)
      .send({ amount: 900 })
      .expect(403);
    expect(notOwn.body.message).toBe('You can edit only the expenses you added');

    const message = 'You are not assigned to this trip run';
    const omarList = await agent('omar').get(`${ADMIN}/trip-runs/${runId}/expenses`).expect(403);
    expect(omarList.body.message).toBe(message);
    await agent('omar').get(`${ADMIN}/expenses/${bilals}`).expect(403);
    await agent('omar').post(`${ADMIN}/trip-runs/${runId}/expenses`).send(fuel()).expect(403);
    await agent('omar').patch(`${ADMIN}/expenses/${bilals}`).send({ amount: 1 }).expect(403);
    expect(await prisma.expense.count({ where: { tripRunId: runId } })).toBe(2);
  });

  it('M6-01b AC-5 expenses follow the staff list', async () => {
    const runId = await createRun();
    const bilals = await createExpense(runId);
    await agent('operations')
      .put(`${ADMIN}/trip-runs/${runId}/staff`)
      .send({ userIds: [idOf('omar')] })
      .expect(200);

    await agent('omar').get(`${ADMIN}/trip-runs/${runId}/expenses`).expect(200);
    await agent('omar').get(`${ADMIN}/expenses/${bilals}`).expect(200);
    await agent('omar').post(`${ADMIN}/trip-runs/${runId}/expenses`).send(fuel()).expect(201);

    // Bilal created the run and is inside the edit window, but is no longer on it.
    const message = 'You are not assigned to this trip run';
    const list = await agent('operations').get(`${ADMIN}/trip-runs/${runId}/expenses`).expect(403);
    expect(list.body.message).toBe(message);
    await agent('operations').post(`${ADMIN}/trip-runs/${runId}/expenses`).send(fuel()).expect(403);
    await agent('operations').get(`${ADMIN}/expenses/${bilals}`).expect(403);
    await agent('operations').patch(`${ADMIN}/expenses/${bilals}`).send({ amount: 1 }).expect(403);
    expect(await prisma.expense.count({ where: { tripRunId: runId, deletedAt: null } })).toBe(2);
  });

  it('AC-7 edit after the window 403 for operations', async () => {
    const runId = await createRun({ endDate: PAST_END, status: 'completed' });
    const expenseId = await createExpense(runId);

    const refused = await agent('operations')
      .patch(`${ADMIN}/expenses/${expenseId}`)
      .send({ amount: 2000 })
      .expect(403);
    expect(refused.body.message).toBe('Expenses can be edited until 24 hours after the trip ends');

    const byAccounts = await agent('accounts')
      .patch(`${ADMIN}/expenses/${expenseId}`)
      .send({ amount: 2000, paymentMethod: 'transaction', note: 'Fixed' })
      .expect(200);
    expect(byAccounts.body).toMatchObject({
      amount: 2000,
      paymentMethod: 'transaction',
      note: 'Fixed',
      editableUntil: '2026-11-02T19:00:00.000Z',
    });
    await agent('super_admin')
      .patch(`${ADMIN}/expenses/${expenseId}`)
      .send({ note: null })
      .expect(200);
    await agent('accounts').patch(`${ADMIN}/expenses/${expenseId}`).send({}).expect(400);
  });

  it('AC-8 archive hides the expense', async () => {
    const runId = await createRun();
    const expenseId = await createExpense(runId);

    await agent('accounts').delete(`${ADMIN}/expenses/${expenseId}`).expect(204);
    const gone = await agent('accounts').get(`${ADMIN}/expenses/${expenseId}`).expect(404);
    expect(gone.body.message).toBe('Expense not found');
    const list = await agent('accounts').get(`${ADMIN}/trip-runs/${runId}/expenses`).expect(200);
    expect(list.body.data).toEqual([]);
    const row = await prisma.expense.findUniqueOrThrow({ where: { id: expenseId } });
    expect(row.deletedAt).not.toBeNull();
    await agent('accounts').delete(`${ADMIN}/expenses/${expenseId}`).expect(404);
    await agent('accounts').get(`${ADMIN}/expenses/not-a-uuid`).expect(404);
  });

  it('AC-9 receipt from our storage only', async () => {
    const link = await agent('operations')
      .post(`${ADMIN}/expenses/receipt-upload`)
      .send({ contentType: 'image/jpeg', sizeBytes: 300_000 })
      .expect(201);
    expect(link.body.fileUrl).toMatch(
      /^https:\/\/images\.example\.com\/expense\/\d{4}\/[0-9a-f-]{36}\.jpg$/,
    );
    await agent('operations')
      .post(`${ADMIN}/expenses/receipt-upload`)
      .send({ contentType: 'application/zip', sizeBytes: 300_000 })
      .expect(400);

    const runId = await createRun();
    const saved = await agent('operations')
      .post(`${ADMIN}/trip-runs/${runId}/expenses`)
      .send(fuel({ receiptUrl: link.body.fileUrl }))
      .expect(201);
    expect(saved.body.receiptUrl).toBe(link.body.fileUrl);

    for (const receiptUrl of [
      'https://evil.example.com/expense/2026/7b0c1c3e-3f7a-4d8e-9a51-2f4b6c8d0e12.jpg',
      'https://images.example.com/trip/2026/7b0c1c3e-3f7a-4d8e-9a51-2f4b6c8d0e12.jpg',
    ]) {
      const refused = await agent('operations')
        .post(`${ADMIN}/trip-runs/${runId}/expenses`)
        .send(fuel({ receiptUrl }))
        .expect(400);
      expect(refused.body.errors).toEqual([
        { field: 'receiptUrl', message: 'Upload the receipt photo first' },
      ]);
    }

    const cleared = await agent('operations')
      .patch(`${ADMIN}/expenses/${saved.body.id as string}`)
      .send({ receiptUrl: null })
      .expect(200);
    expect(cleared.body.receiptUrl).toBeNull();
    const again = await agent('operations')
      .patch(`${ADMIN}/expenses/${saved.body.id as string}`)
      .send({ receiptUrl: RECEIPT })
      .expect(200);
    expect(again.body.receiptUrl).toBe(RECEIPT);
  });

  it('AC-10 archived run 404, any status allowed', async () => {
    const archived = await createRun({ archived: true });
    const refused = await agent('accounts')
      .post(`${ADMIN}/trip-runs/${archived}/expenses`)
      .send(fuel())
      .expect(404);
    expect(refused.body.message).toBe('Trip run not found');
    await agent('accounts').get(`${ADMIN}/trip-runs/${archived}/expenses`).expect(404);

    for (const status of ['planned', 'ongoing', 'completed', 'cancelled'] as const) {
      const runId = await createRun({ status });
      await agent('operations')
        .post(`${ADMIN}/trip-runs/${runId}/expenses`)
        .send(fuel())
        .expect(201);
    }

    // An expense on a run that is archived later is hidden with it.
    const runId = await createRun();
    const expenseId = await createExpense(runId);
    await prisma.tripRun.update({ where: { id: runId }, data: { deletedAt: new Date() } });
    await agent('accounts').get(`${ADMIN}/expenses/${expenseId}`).expect(404);
  });

  describe('M6-02b day totals', () => {
    function daysOf(runId: string, query = '') {
      return agent('admin').get(`${ADMIN}/trip-runs/${runId}/expenses${query}`).expect(200);
    }

    it('AC-1, AC-7 days: count and amount per day, newest first; empty', async () => {
      const runId = await createRun();
      for (const [amount, spentAt] of [
        [20_000, '2026-12-10T04:00:00.000Z'],
        [12_600, '2026-12-10T07:00:00.000Z'],
        [7_000, '2026-12-10T12:00:00.000Z'],
        [9_000, '2026-12-09T05:00:00.000Z'],
        [6_000, '2026-12-09T10:00:00.000Z'],
      ] as const) {
        await createExpense(runId, { amount, spentAt });
      }

      const res = await daysOf(runId);
      expect(res.body.days).toEqual([
        { date: '2026-12-10', count: 3, amount: 39_600 },
        { date: '2026-12-09', count: 2, amount: 15_000 },
      ]);

      const empty = await createRun();
      expect((await daysOf(empty)).body.days).toEqual([]);
      expect((await daysOf(runId, '?from=2026-12-11')).body.days).toEqual([]);
    });

    it('AC-2 days cover every page', async () => {
      const runId = await createRun();
      for (let index = 0; index < 5; index += 1) {
        await createExpense(runId, { amount: 100, spentAt: `2026-12-0${index + 1}T06:00:00.000Z` });
      }
      const first = await daysOf(runId, '?pageSize=2');
      const second = await daysOf(runId, '?pageSize=2&page=2');
      expect(first.body.data).toHaveLength(2);
      expect(first.body.days).toHaveLength(5);
      expect(second.body.days).toEqual(first.body.days);
      expect(first.body.days[0]).toEqual({ date: '2026-12-05', count: 1, amount: 100 });
    });

    it('AC-3 days follow the filters', async () => {
      const runId = await createRun();
      await createExpense(runId, { amount: 500, spentAt: '2026-12-10T06:00:00.000Z' });
      await createExpense(runId, {
        amount: 800,
        categoryName: 'Meals',
        paymentMethod: 'transaction',
        spentAt: '2026-12-10T08:00:00.000Z',
      });
      await createExpense(runId, { amount: 300, spentAt: '2026-12-08T06:00:00.000Z' });

      const meals = await daysOf(runId, `?categoryId=${category('Meals')}`);
      expect(meals.body.days).toEqual([{ date: '2026-12-10', count: 1, amount: 800 }]);
      const cash = await daysOf(runId, '?paymentMethod=cash');
      expect(cash.body.days).toEqual([
        { date: '2026-12-10', count: 1, amount: 500 },
        { date: '2026-12-08', count: 1, amount: 300 },
      ]);
      const range = await daysOf(runId, '?from=2026-12-08&to=2026-12-08');
      expect(range.body.days).toEqual([{ date: '2026-12-08', count: 1, amount: 300 }]);
    });

    it('AC-4 days split at Pakistan midnight', async () => {
      const runId = await createRun();
      // 11:30 PM on December 9th and 12:10 AM on December 10th in Pakistan (UTC+5): both December 9th in UTC.
      await createExpense(runId, { amount: 700, spentAt: '2026-12-09T18:30:00.000Z' });
      await createExpense(runId, { amount: 400, spentAt: '2026-12-09T19:10:00.000Z' });
      expect((await daysOf(runId)).body.days).toEqual([
        { date: '2026-12-10', count: 1, amount: 400 },
        { date: '2026-12-09', count: 1, amount: 700 },
      ]);
    });

    it('AC-5 archived expense not in the days', async () => {
      const runId = await createRun();
      await createExpense(runId, { amount: 1_200, spentAt: '2026-12-10T06:00:00.000Z' });
      const archived = await createExpense(runId, {
        amount: 9_999,
        spentAt: '2026-12-10T07:00:00.000Z',
      });
      await prisma.expense.update({ where: { id: archived }, data: { deletedAt: new Date() } });
      expect((await daysOf(runId)).body.days).toEqual([
        { date: '2026-12-10', count: 1, amount: 1_200 },
      ]);
    });
  });

  it('each role allowed or forbidden', async () => {
    const runId = await createRun({ by: 'super_admin' });
    const listPath = `${ADMIN}/trip-runs/${runId}/expenses`;
    const listAllowed: Role[] = ['super_admin', 'admin', 'accounts'];
    const writers: Role[] = ['super_admin', 'accounts'];
    for (const role of ROLES) {
      const reads = listAllowed.includes(role);
      await agent(role)
        .get(listPath)
        .expect(reads ? 200 : 403);
      await agent(role)
        .post(listPath)
        .send(fuel())
        .expect(writers.includes(role) ? 201 : 403);
      const expenseId = await createExpense(runId, { by: 'super_admin' });
      await agent(role)
        .get(`${ADMIN}/expenses/${expenseId}`)
        .expect(reads ? 200 : 403);
      await agent(role)
        .patch(`${ADMIN}/expenses/${expenseId}`)
        .send({ amount: 1234 })
        .expect(writers.includes(role) ? 200 : 403);
      await agent(role)
        .delete(`${ADMIN}/expenses/${expenseId}`)
        .expect(writers.includes(role) ? 204 : 403);
      await agent(role)
        .post(`${ADMIN}/expenses/receipt-upload`)
        .send({ contentType: 'image/png', sizeBytes: 1000 })
        .expect([...writers, 'operations'].includes(role) ? 201 : 403);
    }
    // Operations on its own run: list, add and edit, never archive.
    const own = await createRun();
    const ownExpense = await createExpense(own);
    await agent('operations').get(`${ADMIN}/trip-runs/${own}/expenses`).expect(200);
    await agent('operations').delete(`${ADMIN}/expenses/${ownExpense}`).expect(403);

    const guest = request(app.getHttpServer());
    await guest.get(listPath).expect(401);
    await guest.post(listPath).send(fuel()).expect(401);
    await guest.patch(`${ADMIN}/expenses/${ownExpense}`).send({ amount: 1 }).expect(401);
    await guest.delete(`${ADMIN}/expenses/${ownExpense}`).expect(401);
    await guest.post(`${ADMIN}/expenses/receipt-upload`).send({}).expect(401);
  });
});
