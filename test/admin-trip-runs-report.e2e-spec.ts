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
const REPORT = `${ADMIN}/reports/trip-runs`;
const ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];

type RunStatus = 'planned' | 'ongoing' | 'completed' | 'cancelled';
type RunOptions = {
  title?: string;
  startDate: string;
  customerName?: string;
  quotationTotal?: number;
  status?: RunStatus;
  archived?: boolean;
};

/** Each test uses its own year, so the runs of one test never show in another. */
describe('M6-06 trip runs report and CSV (e2e)', () => {
  let app: INestApplication;
  const prisma = createTestPrismaClient();
  const agents = new Map<Role, SignedInAgent>();
  const ids = new Map<Role, string>();
  const categories = new Map<string, string>();
  let quotationSerial = 0;
  let receiptSerial = 0;

  beforeAll(async () => {
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    for (const role of ROLES) {
      const signed = await signInAs(app, role);
      agents.set(role, signed);
      const session = await signed.get('/api/auth/get-session').expect(200);
      ids.set(role, session.body.user.id as string);
    }
    for (const name of ['Fuel', 'Accommodation', 'Tips']) {
      const row = await prisma.expenseCategory.create({ data: { name } });
      categories.set(name, row.id);
    }
  });

  afterAll(async () => {
    await app?.close();
    await prisma.$disconnect();
  });

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) {
      throw new Error(`No signed-in agent for ${role}`);
    }
    return found;
  }

  function idOf(role: Role): string {
    return ids.get(role) as string;
  }

  function day(value: string): Date {
    return new Date(`${value}T00:00:00.000Z`);
  }

  async function createQuotation(total: number): Promise<string> {
    quotationSerial += 1;
    const lead = await createLead(prisma, { assignedToId: idOf('sales') });
    const row = await prisma.quotation.create({
      data: {
        number: `QT-1997-${String(quotationSerial).padStart(4, '0')}`,
        leadId: lead.id,
        createdById: idOf('admin'),
        type: 'trip',
        status: 'accepted',
        validUntil: day('2027-01-01'),
        subtotal: total,
        total,
      },
    });
    return row.id;
  }

  async function createRun(options: RunOptions): Promise<string> {
    const quotationId =
      options.quotationTotal === undefined ? null : await createQuotation(options.quotationTotal);
    const end = day(options.startDate);
    end.setUTCDate(end.getUTCDate() + 4);
    const row = await prisma.tripRun.create({
      data: {
        number: testNumber('TR'),
        title: options.title ?? 'Hunza Valley',
        startDate: day(options.startDate),
        endDate: end,
        status: options.status ?? 'ongoing',
        customerName: options.customerName ?? 'Ayesha Khan',
        peopleCount: 4,
        quotationId,
        createdById: idOf('operations'),
        deletedAt: options.archived === true ? new Date() : null,
      },
    });
    return row.id;
  }

  async function addPayment(
    runId: string,
    amount: number,
    options: { paidAt?: string; archived?: boolean } = {},
  ): Promise<void> {
    receiptSerial += 1;
    await prisma.payment.create({
      data: {
        tripRunId: runId,
        receiptNumber: `RC-1997-${String(receiptSerial).padStart(4, '0')}`,
        amount,
        method: 'cash',
        paidAt: new Date(`${options.paidAt ?? '2026-10-20'}T06:00:00.000Z`),
        receivedById: idOf('accounts'),
        deletedAt: options.archived === true ? new Date() : null,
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

  function reportOf(role: Role, query: string) {
    return agent(role).get(`${REPORT}?${query}`);
  }

  function csvOf(role: Role, query: string) {
    return agent(role)
      .get(`${REPORT}.csv?${query}`)
      .buffer(true)
      .parse((res, done) => {
        let text = '';
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => (text += chunk));
        res.on('end', () => done(null, text));
      });
  }

  it('AC-1 runs starting in range, oldest first', async () => {
    await createRun({ title: 'Skardu', startDate: '2031-01-20' });
    await createRun({ title: 'Hunza Valley', startDate: '2031-01-05' });
    await createRun({ title: 'Swat', startDate: '2031-02-02' });
    await createRun({ title: 'Murree', startDate: '2030-12-31' });

    const res = await reportOf('accounts', 'from=2031-01-01&to=2031-01-31').expect(200);

    expect(res.body.from).toBe('2031-01-01');
    expect(res.body.to).toBe('2031-01-31');
    expect(res.body.data.map((row: { title: string }) => row.title)).toEqual([
      'Hunza Valley',
      'Skardu',
    ]);
    expect(res.body.data[0]).toMatchObject({
      startDate: '2031-01-05',
      endDate: '2031-01-09',
      customerName: 'Ayesha Khan',
      status: 'ongoing',
    });
  });

  it('AC-2 row equals the run summary', async () => {
    const runId = await createRun({ startDate: '2032-01-28', quotationTotal: 120_000 });
    await addPayment(runId, 50_000, { paidAt: '2032-01-10' });
    await addPayment(runId, 30_000, { paidAt: '2032-02-03' });
    await addExpense(runId, 'Fuel', 20_000);
    await addExpense(runId, 'Accommodation', 15_000);

    const report = await reportOf('accounts', 'from=2032-01-01&to=2032-01-31').expect(200);
    const summary = await agent('accounts').get(`${ADMIN}/trip-runs/${runId}/summary`).expect(200);

    const row = report.body.data[0];
    expect(row.id).toBe(runId);
    for (const field of [
      'expected',
      'received',
      'balanceDue',
      'spent',
      'profit',
      'expectedProfit',
    ]) {
      expect(row[field]).toBe(summary.body[field]);
    }
    expect(row).toMatchObject({ received: 80_000, profit: 45_000, expectedProfit: 85_000 });
  });

  it('AC-3 range totals', async () => {
    const hunza = await createRun({ startDate: '2033-01-05', quotationTotal: 120_000 });
    await addPayment(hunza, 80_000);
    await addExpense(hunza, 'Fuel', 35_000);
    const skardu = await createRun({ title: 'Skardu', startDate: '2033-01-20' });
    await addPayment(skardu, 10_000);
    await addExpense(skardu, 'Fuel', 22_000);

    const res = await reportOf('accounts', 'from=2033-01-01&to=2033-01-31').expect(200);

    expect(res.body.data[1]).toMatchObject({ expected: null, balanceDue: null, profit: -12_000 });
    expect(res.body.totals).toEqual({
      runCount: 2,
      expected: 120_000,
      received: 90_000,
      balanceDue: 40_000,
      spent: 57_000,
      profit: 33_000,
      expectedProfit: 85_000,
    });
  });

  it('AC-4 spent by category across runs', async () => {
    const hunza = await createRun({ startDate: '2034-01-05' });
    await addExpense(hunza, 'Fuel', 20_000);
    const skardu = await createRun({ title: 'Skardu', startDate: '2034-01-20' });
    await addExpense(skardu, 'Fuel', 8_000);
    await addExpense(skardu, 'Accommodation', 15_000);
    const swat = await createRun({ title: 'Swat', startDate: '2034-02-02' });
    await addExpense(swat, 'Tips', 99_000);

    const res = await reportOf('accounts', 'from=2034-01-01&to=2034-01-31').expect(200);

    expect(res.body.spentByCategory).toEqual([
      {
        category: { id: categories.get('Fuel'), name: 'Fuel', isActive: true },
        amount: 28_000,
        count: 2,
      },
      {
        category: { id: categories.get('Accommodation'), name: 'Accommodation', isActive: true },
        amount: 15_000,
        count: 1,
      },
    ]);
  });

  it('AC-5 archived out, every status in', async () => {
    const statuses: RunStatus[] = ['planned', 'ongoing', 'completed', 'cancelled'];
    for (const [index, status] of statuses.entries()) {
      await createRun({ title: `Run ${index}`, startDate: '2035-01-05', status });
    }
    const cancelled = await createRun({
      title: 'Run 9',
      startDate: '2035-01-06',
      status: 'cancelled',
    });
    await addPayment(cancelled, 5_000);
    await addPayment(cancelled, 40_000, { archived: true });
    await addExpense(cancelled, 'Fuel', 3_000);
    await addExpense(cancelled, 'Fuel', 50_000, true);
    const archived = await createRun({ title: 'Gone', startDate: '2035-01-07', archived: true });
    await addPayment(archived, 70_000);

    const res = await reportOf('accounts', 'from=2035-01-01&to=2035-01-31').expect(200);

    expect(res.body.data.map((row: { status: string }) => row.status)).toEqual([
      ...statuses,
      'cancelled',
    ]);
    expect(res.body.data[4]).toMatchObject({ received: 5_000, spent: 3_000 });
    expect(res.body.totals).toMatchObject({ runCount: 5, received: 5_000, spent: 3_000 });
    expect(res.body.spentByCategory).toHaveLength(1);
    expect(res.body.spentByCategory[0].amount).toBe(3_000);
  });

  it('AC-6 empty range: no rows, zero totals', async () => {
    const res = await reportOf('accounts', 'from=2036-01-01&to=2036-01-31').expect(200);

    expect(res.body).toEqual({
      from: '2036-01-01',
      to: '2036-01-31',
      data: [],
      totals: {
        runCount: 0,
        expected: 0,
        received: 0,
        balanceDue: 0,
        spent: 0,
        profit: 0,
        expectedProfit: 0,
      },
      spentByCategory: [],
    });
  });

  it('AC-7 CSV file name, lines and total', async () => {
    const hunza = await createRun({
      startDate: '2037-01-05',
      quotationTotal: 120_000,
      customerName: 'Khan, Ali "Sons"',
      status: 'completed',
    });
    await addPayment(hunza, 80_000);
    await addExpense(hunza, 'Fuel', 35_000);
    const skardu = await createRun({ title: '=Skardu', startDate: '2037-01-20' });
    await addPayment(skardu, 10_000);
    await addExpense(skardu, 'Fuel', 22_000);

    const res = await csvOf('accounts', 'from=2037-01-01&to=2037-01-31').expect(200);

    expect(res.headers['content-type']).toMatch(/^text\/csv/);
    expect(res.headers['content-disposition']).toBe(
      'attachment; filename="trip-runs-2037-01-01-to-2037-01-31.csv"',
    );
    expect((res.body as string).split('\r\n')).toEqual([
      '﻿Start date,End date,Trip run,Customer,Status,Expected,Received,Balance due,Spent,Profit,Expected profit',
      '2037-01-05,2037-01-09,Hunza Valley,"Khan, Ali ""Sons""",Completed,120000,80000,40000,35000,45000,85000',
      "2037-01-20,2037-01-24,'=Skardu,Ayesha Khan,Ongoing,,10000,,22000,-12000,",
      'Total,,,,,120000,90000,40000,57000,33000,85000',
      '',
    ]);
  });

  it('AC-9 bad ranges answer 400', async () => {
    const cases: Array<[string, string, string?]> = [
      ['to=2038-01-31', 'from'],
      ['from=2038-01-01', 'to'],
      ['from=2038-1-1&to=2038-01-31', 'from'],
      ['from=2038-02-30&to=2038-03-31', 'from'],
      ['from=2038-02-01&to=2038-01-31', 'to', 'to must be on or after from'],
      ['from=2038-01-01&to=2039-01-02', 'to', 'The range can be at most 366 days'],
    ];
    for (const [query, field, message] of cases) {
      for (const send of [reportOf, csvOf]) {
        const res = await send('accounts', query).expect(400);
        const body = typeof res.body === 'string' ? JSON.parse(res.body) : res.body;
        expect(body.errors).toEqual([
          expect.objectContaining({ field, ...(message === undefined ? {} : { message }) }),
        ]);
      }
    }
  });

  it('AC-10 each role allowed or forbidden', async () => {
    const query = 'from=2039-01-01&to=2039-01-31';
    for (const role of ['super_admin', 'admin', 'accounts'] as const) {
      await reportOf(role, query).expect(200);
      await csvOf(role, query).expect(200);
    }
    for (const role of ['operations', 'sales', 'customer'] as const) {
      await reportOf(role, query).expect(403);
      await csvOf(role, query).expect(403);
    }
    const server = request(app.getHttpServer());
    await server.get(`${REPORT}?${query}`).expect(401);
    await server.get(`${REPORT}.csv?${query}`).expect(401);
  });
});
