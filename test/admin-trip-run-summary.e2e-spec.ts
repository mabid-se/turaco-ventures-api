import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { createLead, testNumber } from './factories/public-content.factory.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

const ADMIN = '/api/v1/admin';
const ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];

type Person = Role | 'omar';
type RunStatus = 'planned' | 'ongoing' | 'completed' | 'cancelled';

describe('M6-05 trip run summary (e2e)', () => {
  let app: INestApplication;
  const prisma = createTestPrismaClient();
  const agents = new Map<Person, SignedInAgent>();
  const ids = new Map<Person, string>();
  const categories = new Map<string, string>();
  let quotationSerial = 0;
  let receiptSerial = 0;

  beforeAll(async () => {
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    const people: Array<[Person, Role]> = [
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
      ['Accommodation', true],
      ['Tips', true],
    ] as const) {
      const row = await prisma.expenseCategory.create({ data: { name, isActive } });
      categories.set(name, row.id);
    }
  });

  afterAll(async () => {
    await app?.close();
    await prisma.$disconnect();
  });

  function agent(key: Person): SignedInAgent {
    const found = agents.get(key);
    if (found === undefined) {
      throw new Error(`No signed-in agent for ${key}`);
    }
    return found;
  }

  function idOf(key: Person): string {
    return ids.get(key) as string;
  }

  async function createQuotation(total: number): Promise<string> {
    quotationSerial += 1;
    const lead = await createLead(prisma, { assignedToId: idOf('sales') });
    const row = await prisma.quotation.create({
      data: {
        number: `QT-1998-${String(quotationSerial).padStart(4, '0')}`,
        leadId: lead.id,
        createdById: idOf('admin'),
        type: 'trip',
        status: 'accepted',
        validUntil: new Date('2027-01-01T00:00:00.000Z'),
        subtotal: total,
        total,
      },
    });
    return row.id;
  }

  /** A run created by Bilal (the `operations` agent) and, as the API does (M6-01b), on its staff list. */
  async function createRun(
    options: { quotationTotal?: number; status?: RunStatus; archived?: boolean } = {},
  ): Promise<string> {
    const quotationId =
      options.quotationTotal === undefined ? null : await createQuotation(options.quotationTotal);
    const row = await prisma.tripRun.create({
      data: {
        number: testNumber('TR'),
        title: 'Hunza Valley',
        startDate: new Date('2026-10-28T00:00:00.000Z'),
        endDate: new Date('2026-11-01T00:00:00.000Z'),
        status: options.status ?? 'ongoing',
        customerName: 'Ayesha Khan',
        peopleCount: 4,
        quotationId,
        createdById: idOf('operations'),
        deletedAt: options.archived === true ? new Date() : null,
        staff: { create: { userId: idOf('operations'), addedById: idOf('operations') } },
      },
    });
    return row.id;
  }

  async function addPayment(runId: string, amount: number, archived = false): Promise<void> {
    receiptSerial += 1;
    await prisma.payment.create({
      data: {
        tripRunId: runId,
        receiptNumber: `RC-1998-${String(receiptSerial).padStart(4, '0')}`,
        amount,
        method: 'cash',
        paidAt: new Date('2026-10-20T06:00:00.000Z'),
        receivedById: idOf('accounts'),
        deletedAt: archived ? new Date() : null,
      },
    });
  }

  async function addExpense(
    runId: string,
    categoryName: string,
    amount: number,
    archived = false,
  ): Promise<void> {
    await prisma.expense.create({
      data: {
        number: testNumber('EX'),
        tripRunId: runId,
        categoryId: categories.get(categoryName) as string,
        amount,
        paymentMethod: 'cash',
        spentAt: new Date('2026-10-29T06:00:00.000Z'),
        addedById: idOf('operations'),
        deletedAt: archived ? new Date() : null,
      },
    });
  }

  function summaryOf(key: Person, runId: string) {
    return agent(key).get(`${ADMIN}/trip-runs/${runId}/summary`);
  }

  /** The Hunza run of AC-1: 120,000 quoted, 80,000 paid, 35,000 spent. */
  async function hunzaRun(): Promise<string> {
    const runId = await createRun({ quotationTotal: 120_000 });
    await addPayment(runId, 50_000);
    await addPayment(runId, 30_000);
    await addExpense(runId, 'Fuel', 20_000);
    await addExpense(runId, 'Accommodation', 15_000);
    return runId;
  }

  it('AC-1 full summary for accounts', async () => {
    const runId = await hunzaRun();

    const res = await summaryOf('accounts', runId).expect(200);

    expect(res.body).toMatchObject({
      tripRun: {
        id: runId,
        title: 'Hunza Valley',
        status: 'ongoing',
        startDate: '2026-10-28',
        endDate: '2026-11-01',
        customerName: 'Ayesha Khan',
        peopleCount: 4,
      },
      expected: 120_000,
      received: 80_000,
      balanceDue: 40_000,
      paymentCount: 2,
      spent: 35_000,
      expenseCount: 2,
      profit: 45_000,
      expectedProfit: 85_000,
    });
  });

  it('AC-2 spent by category, highest first', async () => {
    const runId = await createRun();
    await addExpense(runId, 'Fuel', 12_000);
    await addExpense(runId, 'Accommodation', 15_000);
    await addExpense(runId, 'Fuel', 8_000);

    const res = await summaryOf('accounts', runId).expect(200);

    expect(res.body.spentByCategory).toEqual([
      {
        category: { id: categories.get('Fuel'), name: 'Fuel', isActive: true },
        amount: 20_000,
        count: 2,
      },
      {
        category: { id: categories.get('Accommodation'), name: 'Accommodation', isActive: true },
        amount: 15_000,
        count: 1,
      },
    ]);
  });

  it('AC-3 totals equal the list rows; archived out', async () => {
    const runId = await createRun({ quotationTotal: 90_000 });
    for (const amount of [11_000, 7_500, 3_250, 900]) {
      await addPayment(runId, amount);
    }
    await addPayment(runId, 40_000, true);
    for (const [name, amount] of [
      ['Fuel', 4_200],
      ['Fuel', 1_800],
      ['Accommodation', 9_999],
      ['Tips', 300],
    ] as const) {
      await addExpense(runId, name, amount);
    }
    await addExpense(runId, 'Fuel', 50_000, true);

    const summary = (await summaryOf('accounts', runId).expect(200)).body;
    const payments = (
      await agent('accounts').get(`${ADMIN}/trip-runs/${runId}/payments?pageSize=50`).expect(200)
    ).body;
    const expenses = (
      await agent('accounts').get(`${ADMIN}/trip-runs/${runId}/expenses?pageSize=50`).expect(200)
    ).body;
    const listedSpent = expenses.data.reduce(
      (sum: number, row: { amount: number }) => sum + row.amount,
      0,
    );

    expect(summary.received).toBe(payments.totals.received);
    expect(summary.received).toBe(22_650);
    expect(summary.paymentCount).toBe(payments.meta.total);
    expect(summary.balanceDue).toBe(payments.totals.balanceDue);
    expect(summary.spent).toBe(listedSpent);
    expect(summary.spent).toBe(16_299);
    expect(summary.expenseCount).toBe(expenses.meta.total);
    expect(summary.profit).toBe(22_650 - 16_299);
    const byCategory = summary.spentByCategory.reduce(
      (sum: number, row: { amount: number }) => sum + row.amount,
      0,
    );
    expect(byCategory).toBe(summary.spent);
  });

  it('M6-02b AC-6 days add up to expenseCount and spent', async () => {
    const runId = await createRun({ quotationTotal: 90_000 });
    for (const [amount, spentAt] of [
      [4_200, '2026-10-28T06:00:00.000Z'],
      [1_800, '2026-10-28T19:30:00.000Z'],
      [9_999, '2026-10-29T06:00:00.000Z'],
    ] as const) {
      await prisma.expense.create({
        data: {
          number: testNumber('EX'),
          tripRunId: runId,
          categoryId: categories.get('Fuel') as string,
          amount,
          paymentMethod: 'cash',
          spentAt: new Date(spentAt),
          addedById: idOf('operations'),
        },
      });
    }
    await addExpense(runId, 'Fuel', 50_000, true);

    const summary = (await summaryOf('accounts', runId).expect(200)).body;
    const { days } = (
      await agent('accounts').get(`${ADMIN}/trip-runs/${runId}/expenses?pageSize=1`).expect(200)
    ).body as { days: Array<{ count: number; amount: number }> };

    expect(days).toHaveLength(2);
    expect(days.reduce((sum, day) => sum + day.count, 0)).toBe(summary.expenseCount);
    expect(days.reduce((sum, day) => sum + day.amount, 0)).toBe(summary.spent);
    expect(summary.spent).toBe(15_999);
  });

  it('AC-4 a loss is a negative profit', async () => {
    const runId = await createRun();
    await addPayment(runId, 10_000);
    await addExpense(runId, 'Fuel', 22_000);

    const res = await summaryOf('accounts', runId).expect(200);

    expect(res.body.profit).toBe(-12_000);
  });

  it('AC-5 no quotation, no rows: nulls and zeros', async () => {
    const runId = await createRun();

    const res = await summaryOf('accounts', runId).expect(200);

    expect(res.body).toMatchObject({
      expected: null,
      received: 0,
      balanceDue: null,
      paymentCount: 0,
      spent: 0,
      expenseCount: 0,
      profit: 0,
      expectedProfit: null,
      spentByCategory: [],
    });
  });

  it('AC-6 deactivated category still listed', async () => {
    const runId = await createRun();
    const category = await prisma.expenseCategory.create({ data: { name: 'Porter' } });
    await prisma.expense.create({
      data: {
        number: testNumber('EX'),
        tripRunId: runId,
        categoryId: category.id,
        amount: 2_000,
        paymentMethod: 'cash',
        spentAt: new Date('2026-10-29T06:00:00.000Z'),
        addedById: idOf('operations'),
      },
    });
    await prisma.expenseCategory.update({ where: { id: category.id }, data: { isActive: false } });

    const res = await summaryOf('accounts', runId).expect(200);

    expect(res.body.spentByCategory).toEqual([
      { category: { id: category.id, name: 'Porter', isActive: false }, amount: 2_000, count: 1 },
    ]);
  });

  it('AC-7 operations assigned only, no payment data', async () => {
    const runId = await hunzaRun();

    const bilal = await summaryOf('operations', runId).expect(200);
    expect(bilal.body).toMatchObject({
      expected: null,
      received: null,
      balanceDue: null,
      paymentCount: null,
      profit: null,
      expectedProfit: null,
      spent: 35_000,
      expenseCount: 2,
    });
    expect(bilal.body.spentByCategory).toHaveLength(2);

    const omar = await summaryOf('omar', runId).expect(403);
    expect(omar.body.message).toBe('You are not assigned to this trip run');
  });

  it('M6-01b AC-5 summary follows the staff list', async () => {
    const runId = await hunzaRun();
    await agent('operations')
      .put(`/api/v1/admin/trip-runs/${runId}/staff`)
      .send({ userIds: [idOf('omar')] })
      .expect(200);

    const omar = await summaryOf('omar', runId).expect(200);
    expect(omar.body).toMatchObject({ received: null, profit: null, spent: 35_000 });
    const bilal = await summaryOf('operations', runId).expect(403);
    expect(bilal.body.message).toBe('You are not assigned to this trip run');
  });

  it('AC-8 archived run 404, any status allowed', async () => {
    const archived = await createRun({ archived: true });
    const missing = await summaryOf('accounts', archived).expect(404);
    expect(missing.body.message).toBe('Trip run not found');
    await summaryOf('operations', archived).expect(404);
    await summaryOf('accounts', '00000000-0000-4000-8000-000000000000').expect(404);
    await summaryOf('accounts', 'not-a-uuid').expect(404);

    for (const status of ['planned', 'ongoing', 'completed', 'cancelled'] as const) {
      const runId = await createRun({ status });
      const res = await summaryOf('accounts', runId).expect(200);
      expect(res.body.tripRun.status).toBe(status);
    }
  });

  it('AC-9 each role allowed or forbidden', async () => {
    const runId = await hunzaRun();

    for (const role of ['super_admin', 'admin', 'accounts'] as const) {
      const res = await summaryOf(role, runId).expect(200);
      expect(res.body.received).toBe(80_000);
      expect(res.body.profit).toBe(45_000);
    }
    await summaryOf('operations', runId).expect(200);
    for (const role of ['sales', 'customer'] as const) {
      await summaryOf(role, runId).expect(403);
    }
    await request(app.getHttpServer()).get(`${ADMIN}/trip-runs/${runId}/summary`).expect(401);
  });
});
