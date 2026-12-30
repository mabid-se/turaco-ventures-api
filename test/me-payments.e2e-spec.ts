import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { createLead, testNumber } from './factories/public-content.factory.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { binaryParser, pdfText } from './helpers/pdf-text.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

const ME = '/api/v1/me/payments';
const UNKNOWN_ID = '9f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f';
const STAFF: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts'];
const CUSTOMERS = ['ayesha', 'bilal', 'carla'] as const;
type Customer = (typeof CUSTOMERS)[number];
type Who = Customer | Role;

const ROW_KEYS = [
  'id',
  'receiptNumber',
  'amount',
  'method',
  'paidAt',
  'reference',
  'quotationId',
  'quotationNumber',
  'tripTitle',
].sort();

type Row = Record<string, unknown> & { id: string };

describe('M5-03 customer payments and receipts (e2e)', () => {
  let app: INestApplication;
  const prisma = createTestPrismaClient();
  const agents = new Map<Who, SignedInAgent>();
  const ids = new Map<Who, string>();
  let serial = 0;

  beforeAll(async () => {
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    const people: Array<[Who, Role]> = [
      ...CUSTOMERS.map((who): [Who, Role] => [who, 'customer']),
      ...STAFF.map((role): [Who, Role] => [role, role]),
    ];
    for (const [who, role] of people) {
      const signed = await signInAs(app, role);
      agents.set(who, signed);
      const session = await signed.get('/api/auth/get-session').expect(200);
      ids.set(who, session.body.user.id as string);
    }
  });

  afterAll(async () => {
    await app?.close();
    await prisma.$disconnect();
  });

  function agent(who: Who): SignedInAgent {
    const found = agents.get(who);
    if (found === undefined) {
      throw new Error(`No signed-in agent for ${who}`);
    }
    return found;
  }

  function idOf(who: Who): string {
    return ids.get(who) as string;
  }

  function next(): string {
    serial += 1;
    return String(serial).padStart(4, '0');
  }

  /** An accepted quotation on the customer's account (`owner: null` leaves it unlinked). */
  async function createQuotation(owner: Customer | null, archived = false) {
    const userId = owner === null ? null : idOf(owner);
    const lead = await createLead(prisma, { assignedToId: idOf('sales'), userId });
    return prisma.quotation.create({
      data: {
        number: `QT-1999-${next()}`,
        leadId: lead.id,
        userId,
        createdById: idOf('admin'),
        type: 'trip',
        status: 'accepted',
        validUntil: new Date('2027-01-01T00:00:00.000Z'),
        subtotal: 120_000,
        total: 120_000,
        deletedAt: archived ? new Date() : null,
      },
      select: { id: true, number: true },
    });
  }

  type RunOptions = {
    owner?: Customer | null;
    quotationId?: string;
    archived?: boolean;
    status?: 'planned' | 'cancelled';
  };

  async function createRun(options: RunOptions = {}): Promise<string> {
    const owner = options.owner === undefined ? 'ayesha' : options.owner;
    const row = await prisma.tripRun.create({
      data: {
        number: testNumber('TR'),
        title: 'Skardu & Shangrila',
        startDate: new Date('2026-09-25T00:00:00.000Z'),
        endDate: new Date('2026-09-30T00:00:00.000Z'),
        status: options.status ?? 'planned',
        customerName: 'Ayesha Khan',
        peopleCount: 2,
        notes: 'RUN-NOTE-INTERNAL',
        quotationId: options.quotationId ?? null,
        userId: owner === null ? null : idOf(owner),
        createdById: idOf('operations'),
        deletedAt: options.archived === true ? new Date() : null,
      },
    });
    return row.id;
  }

  async function createPayment(runId: string, data: { paidAt?: string; archived?: boolean } = {}) {
    return prisma.payment.create({
      data: {
        tripRunId: runId,
        receiptNumber: `RC-1999-${next()}`,
        amount: 38_000,
        method: 'cash',
        paidAt: new Date(data.paidAt ?? '2026-09-23T08:00:00.000Z'),
        reference: 'TRX-71045',
        note: 'STAFF-NOTE-INTERNAL',
        receivedById: idOf('accounts'),
        deletedAt: data.archived === true ? new Date() : null,
      },
      select: { id: true, receiptNumber: true },
    });
  }

  async function listRows(who: Customer, query = '?pageSize=50'): Promise<Row[]> {
    const response = await agent(who).get(`${ME}${query}`).expect(200);
    return response.body.data as Row[];
  }

  async function listIds(who: Customer): Promise<string[]> {
    return (await listRows(who)).map((row) => row.id);
  }

  function receipt(id: string, who: Who = 'ayesha') {
    return agent(who).get(`${ME}/${id}/receipt`).buffer(true).parse(binaryParser);
  }

  it("AC-1 two customers never see each other's", async () => {
    const mine = await createPayment(await createRun());
    const bilals = await createPayment(await createRun({ owner: 'bilal' }));

    const ayeshaIds = await listIds('ayesha');
    expect(ayeshaIds).toContain(mine.id);
    expect(ayeshaIds).not.toContain(bilals.id);
    const bilalIds = await listIds('bilal');
    expect(bilalIds).toContain(bilals.id);
    expect(bilalIds).not.toContain(mine.id);
  });

  it('AC-2 row shape, newest first, paginated', async () => {
    const run = await createRun();
    const older = await createPayment(run, { paidAt: '2026-01-02T09:00:00.000Z' });
    const tieLow = await createPayment(run, { paidAt: '2026-11-22T09:00:00.000Z' });
    const tieHigh = await createPayment(run, { paidAt: '2026-11-22T09:00:00.000Z' });

    const rows = await listRows('ayesha');
    expect(Object.keys(rows[0] as object).sort()).toEqual(ROW_KEYS);
    const order = rows
      .map((row) => row.id)
      .filter((id) => [older.id, tieLow.id, tieHigh.id].includes(id));
    expect(order).toEqual([tieHigh.id, tieLow.id, older.id]);
    expect(rows.find((row) => row.id === older.id)).toMatchObject({
      receiptNumber: older.receiptNumber,
      amount: 38_000,
      method: 'cash',
      paidAt: '2026-01-02T09:00:00.000Z',
      reference: 'TRX-71045',
    });

    const page = await agent('ayesha').get(`${ME}?page=2&pageSize=1`).expect(200);
    expect(page.body.meta).toEqual({ page: 2, pageSize: 1, total: rows.length });
    expect((page.body.data as Row[]).map((row) => row.id)).toEqual([rows[1]?.id]);
  });

  it('AC-3 quotation number or null, trip title on both', async () => {
    const quotation = await createQuotation('ayesha');
    const fromQuote = await createPayment(await createRun({ quotationId: quotation.id }));
    const noQuote = await createPayment(await createRun());
    const archivedQuote = await createQuotation('ayesha', true);
    const hidden = await createPayment(await createRun({ quotationId: archivedQuote.id }));

    const rows = await listRows('ayesha');
    const byId = (id: string) => rows.find((row) => row.id === id);
    expect(byId(fromQuote.id)).toMatchObject({
      quotationId: quotation.id,
      quotationNumber: quotation.number,
      tripTitle: 'Skardu & Shangrila',
    });
    for (const id of [noQuote.id, hidden.id]) {
      expect(byId(id)).toMatchObject({
        quotationId: null,
        quotationNumber: null,
        tripTitle: 'Skardu & Shangrila',
      });
    }
  });

  it('AC-4 no staff note or receiver', async () => {
    const payment = await createPayment(await createRun());
    const list = await agent('ayesha').get(`${ME}?pageSize=50`).expect(200);
    const listText = JSON.stringify(list.body);
    for (const banned of [
      'STAFF-NOTE-INTERNAL',
      'RUN-NOTE-INTERNAL',
      'note',
      'receivedBy',
      idOf('accounts'),
    ]) {
      expect(listText).not.toContain(banned);
    }

    const pdf = pdfText((await receipt(payment.id).expect(200)).body as Buffer);
    expect(pdf).toContain(payment.receiptNumber);
    expect(pdf).not.toContain('STAFF-NOTE-INTERNAL');
    expect(pdf).not.toContain('RUN-NOTE-INTERNAL');
  });

  it('AC-5 archived hidden, cancelled run shown, empty list', async () => {
    const archived = await createPayment(await createRun(), { archived: true });
    const onArchivedRun = await createPayment(await createRun({ archived: true }));
    const onCancelledRun = await createPayment(await createRun({ status: 'cancelled' }));

    const ayeshaIds = await listIds('ayesha');
    expect(ayeshaIds).not.toContain(archived.id);
    expect(ayeshaIds).not.toContain(onArchivedRun.id);
    expect(ayeshaIds).toContain(onCancelledRun.id);

    const empty = await agent('carla').get(ME).expect(200);
    expect(empty.body).toEqual({ data: [], meta: { page: 1, pageSize: 20, total: 0 } });
  });

  it('AC-6 downloads own receipt PDF', async () => {
    const payment = await createPayment(await createRun());
    const response = await receipt(payment.id).expect(200);
    expect(response.headers['content-type']).toBe('application/pdf');
    expect(response.headers['content-disposition']).toBe(
      `attachment; filename="${payment.receiptNumber}.pdf"`,
    );
    expect((response.body as Buffer).subarray(0, 4).toString('latin1')).toBe('%PDF');
  });

  it("AC-7 other's, archived or unknown 404", async () => {
    const bilals = await createPayment(await createRun({ owner: 'bilal' }));
    const archived = await createPayment(await createRun(), { archived: true });
    const onArchivedRun = await createPayment(await createRun({ archived: true }));

    for (const id of [bilals.id, archived.id, onArchivedRun.id, UNKNOWN_ID]) {
      const response = await agent('ayesha').get(`${ME}/${id}/receipt`).expect(404);
      expect(response.body.message).toBe('Payment not found');
    }
    await agent('ayesha').get(`${ME}/not-a-uuid/receipt`).expect(400);
    await agent('ayesha').get(`${ME}?pageSize=0`).expect(400);
  });

  it('AC-8 run linked through its quotation', async () => {
    const quotation = await createQuotation('ayesha');
    const run = await createRun({ owner: null, quotationId: quotation.id });
    const payment = await createPayment(run);

    expect(await listIds('ayesha')).toContain(payment.id);
    expect(await listIds('bilal')).not.toContain(payment.id);
    await receipt(payment.id).expect(200);
    await receipt(payment.id, 'bilal').expect(404);
  });

  it('roles: customer allowed, staff 403, guest 401', async () => {
    const payment = await createPayment(await createRun());
    await agent('ayesha').get(ME).expect(200);
    await receipt(payment.id).expect(200);
    for (const role of STAFF) {
      await agent(role).get(ME).expect(403);
      await agent(role).get(`${ME}/${payment.id}/receipt`).expect(403);
    }
    await request(app.getHttpServer()).get(ME).expect(401);
    await request(app.getHttpServer()).get(`${ME}/${payment.id}/receipt`).expect(401);
  });
});
