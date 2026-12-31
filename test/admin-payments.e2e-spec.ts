import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { receiptNumberYear } from '../src/payments/payments.logic.js';
import { createLead, testNumber } from './factories/public-content.factory.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

const ADMIN = '/api/v1/admin';
const ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];
const RECEIPT = /^RC-\d{4}-\d{4,}$/;

type RunStatus = 'planned' | 'ongoing' | 'completed' | 'cancelled';
type Method = 'cash' | 'bank_transfer' | 'mobile_wallet' | 'cheque' | 'other';

describe('M6-03 payments (e2e)', () => {
  let app: INestApplication;
  const prisma = createTestPrismaClient();
  const agents = new Map<Role, SignedInAgent>();
  const ids = new Map<Role, string>();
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

  /** A quotation on a lead assigned to `assignee` (sales scope, AC-10). */
  async function createQuotation(total: number, assignee: Role | null): Promise<string> {
    quotationSerial += 1;
    const lead = await createLead(prisma, {
      assignedToId: assignee === null ? null : idOf(assignee),
    });
    const row = await prisma.quotation.create({
      data: {
        number: `QT-1999-${String(quotationSerial).padStart(4, '0')}`,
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

  async function createRun(
    options: { quotationId?: string; status?: RunStatus; archived?: boolean } = {},
  ): Promise<string> {
    const row = await prisma.tripRun.create({
      data: {
        number: testNumber('TR'),
        title: 'Hunza Valley',
        startDate: new Date('2026-10-28T00:00:00.000Z'),
        endDate: new Date('2026-11-01T00:00:00.000Z'),
        status: options.status ?? 'ongoing',
        customerName: 'Ayesha Khan',
        peopleCount: 4,
        quotationId: options.quotationId ?? null,
        createdById: idOf('super_admin'),
        deletedAt: options.archived === true ? new Date() : null,
      },
    });
    return row.id;
  }

  /** A payment saved straight to the database, with its own made-up receipt number. */
  async function createPayment(
    runId: string,
    data: { amount?: number; paidAt?: string; archived?: boolean } = {},
  ): Promise<string> {
    receiptSerial += 1;
    const row = await prisma.payment.create({
      data: {
        tripRunId: runId,
        receiptNumber: `RC-1999-${String(receiptSerial).padStart(4, '0')}`,
        amount: data.amount ?? 10_000,
        method: 'cash',
        paidAt: new Date(data.paidAt ?? '2026-10-20T06:00:00.000Z'),
        receivedById: idOf('accounts'),
        deletedAt: data.archived === true ? new Date() : null,
      },
    });
    return row.id;
  }

  /** Start this year's numbering from zero: no payments and no counters yet. */
  async function clearReceipts(): Promise<void> {
    await prisma.payment.deleteMany();
    await prisma.receiptNumberCounter.deleteMany();
  }

  function payment(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return { amount: 50_000, method: 'bank_transfer' as Method, ...overrides };
  }

  function fields(body: { errors?: Array<{ field: string }> }): string[] {
    return (body.errors ?? []).map((error) => error.field);
  }

  async function record(runId: string, body: Record<string, unknown> = payment()) {
    return agent('accounts').post(`${ADMIN}/trip-runs/${runId}/payments`).send(body);
  }

  it('AC-1 records a payment; paidAt defaults to now', async () => {
    const runId = await createRun();
    const before = Date.now();
    const response = await record(runId, payment({ reference: '  TRX-88213 ', note: 'Advance' }));

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      tripRun: { id: runId, title: 'Hunza Valley' },
      amount: 50_000,
      method: 'bank_transfer',
      reference: 'TRX-88213',
      note: 'Advance',
      receivedBy: { id: idOf('accounts'), name: 'accounts test user' },
    });
    expect(response.body.receiptNumber).toMatch(RECEIPT);
    const paidAt = Date.parse(response.body.paidAt as string);
    expect(paidAt).toBeGreaterThanOrEqual(before - 1000);
    expect(paidAt).toBeLessThanOrEqual(Date.now() + 1000);

    const detail = await agent('accounts')
      .get(`${ADMIN}/payments/${response.body.id as string}`)
      .expect(200);
    expect(detail.body).toEqual(response.body);

    const given = await record(runId, payment({ paidAt: '2026-11-01T06:30:00.000Z' }));
    expect(given.body).toMatchObject({ paidAt: '2026-11-01T06:30:00.000Z', reference: null });
  });

  it('AC-1 refuses bad amounts, methods, long text and a future paidAt', async () => {
    const runId = await createRun();
    const cases: Array<[Record<string, unknown>, string]> = [
      [payment({ amount: 0 }), 'amount'],
      [payment({ amount: -500 }), 'amount'],
      [payment({ amount: 12.5 }), 'amount'],
      [payment({ amount: 10_000_001 }), 'amount'],
      [payment({ method: 'card' }), 'method'],
      [payment({ method: undefined }), 'method'],
      [payment({ reference: 'x'.repeat(101) }), 'reference'],
      [payment({ note: 'x'.repeat(501) }), 'note'],
      [payment({ paidAt: 'yesterday' }), 'paidAt'],
      [payment({ paidAt: new Date(Date.now() + 86_400_000).toISOString() }), 'paidAt'],
    ];
    for (const [body, field] of cases) {
      const response = await record(runId, body);
      expect(response.status).toBe(400);
      expect(fields(response.body)).toContain(field);
    }
    expect(await prisma.payment.count({ where: { tripRunId: runId } })).toBe(0);
  });

  it('AC-2 next number, new year starts at 0001', async () => {
    const year = receiptNumberYear(new Date());
    const lastYear = String(Number(year) - 1);
    await clearReceipts();
    await prisma.receiptNumberCounter.create({ data: { year: lastYear, lastSerial: 50 } });
    const runId = await createRun();

    const first = await record(runId);
    expect(first.body.receiptNumber).toBe(`RC-${year}-0001`);

    await prisma.receiptNumberCounter.update({ where: { year }, data: { lastSerial: 7 } });
    const next = await record(runId);
    expect(next.body.receiptNumber).toBe(`RC-${year}-0008`);
    const old = await prisma.receiptNumberCounter.findUniqueOrThrow({ where: { year: lastYear } });
    expect(old.lastSerial).toBe(50);
  });

  it('AC-4 archived number not reused, no gap on fail', async () => {
    const year = receiptNumberYear(new Date());
    await clearReceipts();
    const runId = await createRun();
    const archivedRun = await createRun({ archived: true });

    const first = await record(runId);
    expect(first.body.receiptNumber).toBe(`RC-${year}-0001`);
    await agent('accounts')
      .delete(`${ADMIN}/payments/${first.body.id as string}`)
      .expect(204);
    await record(archivedRun).then((response) => expect(response.status).toBe(404));
    await record(runId, payment({ amount: 0 })).then((r) => expect(r.status).toBe(400));

    const second = await record(runId);
    expect(second.body.receiptNumber).toBe(`RC-${year}-0002`);
  });

  it('AC-5 list order and totals', async () => {
    const quotationId = await createQuotation(120_000, 'sales');
    const runId = await createRun({ quotationId });
    const first = await createPayment(runId, { amount: 50_000, paidAt: '2026-10-01T06:00:00Z' });
    const second = await createPayment(runId, { amount: 30_000, paidAt: '2026-10-20T06:00:00Z' });
    await createPayment(runId, { amount: 99_000, archived: true });

    const response = await agent('admin').get(`${ADMIN}/trip-runs/${runId}/payments`).expect(200);
    expect(response.body.data.map((row: { id: string }) => row.id)).toEqual([second, first]);
    expect(response.body.meta).toEqual({ page: 1, pageSize: 20, total: 2 });
    expect(response.body.totals).toEqual({
      expected: 120_000,
      received: 80_000,
      balanceDue: 40_000,
    });

    // Totals cover every live payment, not only the page shown.
    const paged = await agent('admin')
      .get(`${ADMIN}/trip-runs/${runId}/payments?pageSize=1&page=2`)
      .expect(200);
    expect(paged.body.data.map((row: { id: string }) => row.id)).toEqual([first]);
    expect(paged.body.totals.received).toBe(80_000);
  });

  it('AC-6 run without quotation: null expected', async () => {
    const runId = await createRun();
    await createPayment(runId, { amount: 50_000 });
    await createPayment(runId, { amount: 30_000 });

    const response = await agent('accounts')
      .get(`${ADMIN}/trip-runs/${runId}/payments`)
      .expect(200);
    expect(response.body.totals).toEqual({ expected: null, received: 80_000, balanceDue: null });

    const empty = await createRun();
    const none = await agent('accounts').get(`${ADMIN}/trip-runs/${empty}/payments`).expect(200);
    expect(none.body).toMatchObject({
      data: [],
      totals: { expected: null, received: 0, balanceDue: null },
    });
  });

  it('AC-7 edit keeps receipt number and run', async () => {
    const runId = await createRun();
    const otherRun = await createRun();
    const created = await record(runId, payment({ amount: 5_000, reference: 'TRX-1' }));
    const path = `${ADMIN}/payments/${created.body.id as string}`;

    const edited = await agent('accounts')
      .patch(path)
      .send({
        amount: 50_000,
        method: 'cheque',
        paidAt: '2026-11-02T05:00:00.000Z',
        reference: 'CHQ-0042',
        note: 'Typed 5,000 by mistake',
        receiptNumber: 'RC-1999-9999',
        tripRunId: otherRun,
      })
      .expect(200);
    expect(edited.body).toMatchObject({
      id: created.body.id,
      receiptNumber: created.body.receiptNumber,
      tripRun: { id: runId },
      amount: 50_000,
      method: 'cheque',
      paidAt: '2026-11-02T05:00:00.000Z',
      reference: 'CHQ-0042',
      note: 'Typed 5,000 by mistake',
    });

    const cleared = await agent('super_admin')
      .patch(path)
      .send({ reference: null, note: null })
      .expect(200);
    expect(cleared.body).toMatchObject({ reference: null, note: null, amount: 50_000 });

    const empty = await agent('accounts').patch(path).send({}).expect(400);
    expect(empty.body.errors).toEqual([
      { field: 'amount', message: 'Send at least one field to change' },
    ]);
    await agent('accounts').patch(path).send({ amount: 0 }).expect(400);
    await agent('accounts')
      .patch(path)
      .send({ paidAt: new Date(Date.now() + 86_400_000).toISOString() })
      .expect(400);
  });

  it('AC-8 archive hides it from list and totals', async () => {
    const runId = await createRun();
    const kept = await createPayment(runId, { amount: 10_000 });
    const paymentId = await createPayment(runId, { amount: 25_000 });

    await agent('accounts').delete(`${ADMIN}/payments/${paymentId}`).expect(204);
    const gone = await agent('accounts').get(`${ADMIN}/payments/${paymentId}`).expect(404);
    expect(gone.body.message).toBe('Payment not found');
    const list = await agent('accounts').get(`${ADMIN}/trip-runs/${runId}/payments`).expect(200);
    expect(list.body.data.map((row: { id: string }) => row.id)).toEqual([kept]);
    expect(list.body.totals.received).toBe(10_000);

    const row = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
    expect(row.deletedAt).not.toBeNull();
    await agent('accounts').delete(`${ADMIN}/payments/${paymentId}`).expect(404);
    await agent('accounts').patch(`${ADMIN}/payments/${paymentId}`).send({ amount: 1 }).expect(404);
    await agent('accounts').get(`${ADMIN}/payments/not-a-uuid`).expect(400);
  });

  it('AC-9 archived run 404, any status allowed', async () => {
    const archived = await createRun({ archived: true });
    const refused = await record(archived);
    expect(refused.status).toBe(404);
    expect(refused.body.message).toBe('Trip run not found');
    await agent('accounts').get(`${ADMIN}/trip-runs/${archived}/payments`).expect(404);
    await record('00000000-0000-4000-8000-000000000000').then((r) => expect(r.status).toBe(404));

    for (const status of ['planned', 'ongoing', 'completed', 'cancelled'] as const) {
      const runId = await createRun({ status });
      expect((await record(runId)).status).toBe(201);
    }

    // A payment on a run archived later is hidden with it.
    const runId = await createRun();
    const paymentId = await createPayment(runId);
    await prisma.tripRun.update({ where: { id: runId }, data: { deletedAt: new Date() } });
    await agent('accounts').get(`${ADMIN}/payments/${paymentId}`).expect(404);
    await agent('accounts').patch(`${ADMIN}/payments/${paymentId}`).send({ amount: 1 }).expect(404);
    await agent('accounts').delete(`${ADMIN}/payments/${paymentId}`).expect(404);
  });

  it('AC-10 sales own runs only; operations 403', async () => {
    const hunza = await createRun({ quotationId: await createQuotation(120_000, 'sales') });
    const skardu = await createRun({ quotationId: await createQuotation(90_000, 'admin') });
    const scratch = await createRun();
    const hunzaPayment = await createPayment(hunza);
    const skarduPayment = await createPayment(skardu);
    const scratchPayment = await createPayment(scratch);

    const own = await agent('sales').get(`${ADMIN}/trip-runs/${hunza}/payments`).expect(200);
    expect(own.body.data.map((row: { id: string }) => row.id)).toEqual([hunzaPayment]);
    await agent('sales').get(`${ADMIN}/payments/${hunzaPayment}`).expect(200);
    for (const runId of [skardu, scratch]) {
      const hidden = await agent('sales').get(`${ADMIN}/trip-runs/${runId}/payments`).expect(404);
      expect(hidden.body.message).toBe('Trip run not found');
    }
    for (const paymentId of [skarduPayment, scratchPayment]) {
      const hidden = await agent('sales').get(`${ADMIN}/payments/${paymentId}`).expect(404);
      expect(hidden.body.message).toBe('Payment not found');
    }

    await agent('operations').get(`${ADMIN}/trip-runs/${hunza}/payments`).expect(403);
    await agent('operations').get(`${ADMIN}/payments/${hunzaPayment}`).expect(403);
    await agent('operations')
      .post(`${ADMIN}/trip-runs/${hunza}/payments`)
      .send(payment())
      .expect(403);
  });

  it('each role allowed or forbidden', async () => {
    const runId = await createRun({ quotationId: await createQuotation(100_000, 'sales') });
    const listPath = `${ADMIN}/trip-runs/${runId}/payments`;
    const readers: Role[] = ['super_admin', 'admin', 'sales', 'accounts'];
    const writers: Role[] = ['super_admin', 'accounts'];
    for (const role of ROLES) {
      const reads = readers.includes(role);
      const writes = writers.includes(role);
      await agent(role)
        .get(listPath)
        .expect(reads ? 200 : 403);
      await agent(role)
        .post(listPath)
        .send(payment())
        .expect(writes ? 201 : 403);
      const paymentId = await createPayment(runId);
      await agent(role)
        .get(`${ADMIN}/payments/${paymentId}`)
        .expect(reads ? 200 : 403);
      await agent(role)
        .patch(`${ADMIN}/payments/${paymentId}`)
        .send({ amount: 1234 })
        .expect(writes ? 200 : 403);
      await agent(role)
        .delete(`${ADMIN}/payments/${paymentId}`)
        .expect(writes ? 204 : 403);
    }

    const paymentId = await createPayment(runId);
    const guest = request(app.getHttpServer());
    await guest.get(listPath).expect(401);
    await guest.post(listPath).send(payment()).expect(401);
    await guest.get(`${ADMIN}/payments/${paymentId}`).expect(401);
    await guest.patch(`${ADMIN}/payments/${paymentId}`).send({ amount: 1 }).expect(401);
    await guest.delete(`${ADMIN}/payments/${paymentId}`).expect(401);
  });
});
