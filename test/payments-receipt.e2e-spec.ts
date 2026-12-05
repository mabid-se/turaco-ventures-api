import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { createLead } from './factories/public-content.factory.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { binaryParser, pdfText } from './helpers/pdf-text.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

const ADMIN = '/api/v1/admin';
const ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];

describe('M6-04 receipt PDF and WhatsApp text (e2e)', () => {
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

  /** A quotation on a lead assigned to `assignee` (sales scope); the lead has a phone and email. */
  async function createQuotation(total: number, assignee: Role): Promise<string> {
    quotationSerial += 1;
    const lead = await createLead(prisma, {
      assignedToId: idOf(assignee),
      email: `lead${quotationSerial}@example.com`,
    });
    const row = await prisma.quotation.create({
      data: {
        number: `QT-1999-${String(quotationSerial).padStart(4, '0')}`,
        leadId: lead.id,
        createdById: idOf('admin'),
        type: 'trip',
        level: 'quick',
        status: 'accepted',
        validUntil: new Date('2027-01-01T00:00:00.000Z'),
        subtotal: total,
        total,
      },
    });
    return row.id;
  }

  async function createRun(options: { quotationId?: string; archived?: boolean } = {}) {
    const row = await prisma.tripRun.create({
      data: {
        title: 'Hunza Valley',
        startDate: new Date('2026-05-12T00:00:00.000Z'),
        endDate: new Date('2026-05-16T00:00:00.000Z'),
        status: 'ongoing',
        customerName: 'Ayesha Khan',
        peopleCount: 4,
        quotationId: options.quotationId ?? null,
        createdById: idOf('super_admin'),
        deletedAt: options.archived === true ? new Date() : null,
      },
    });
    return row.id;
  }

  type PaymentData = {
    amount?: number;
    paidAt?: string;
    reference?: string | null;
    note?: string | null;
    archived?: boolean;
  };

  async function createPayment(runId: string, data: PaymentData = {}) {
    receiptSerial += 1;
    return prisma.payment.create({
      data: {
        tripRunId: runId,
        receiptNumber: `RC-2026-${String(receiptSerial).padStart(4, '0')}`,
        amount: data.amount ?? 50_000,
        method: 'bank_transfer',
        paidAt: new Date(data.paidAt ?? '2026-05-11T20:30:00.000Z'),
        reference: data.reference === undefined ? 'TRX-88213' : data.reference,
        note: data.note ?? null,
        receivedById: idOf('accounts'),
        deletedAt: data.archived === true ? new Date() : null,
      },
      select: { id: true, receiptNumber: true },
    });
  }

  function receipt(id: string, role: Role = 'accounts') {
    return agent(role).get(`${ADMIN}/payments/${id}/receipt`).buffer(true).parse(binaryParser);
  }

  async function receiptText(id: string, role: Role = 'accounts'): Promise<string> {
    const response = await receipt(id, role).expect(200);
    return pdfText(response.body as Buffer);
  }

  function whatsapp(id: string, query = '', role: Role = 'accounts') {
    return agent(role).get(`${ADMIN}/payments/${id}/whatsapp-text${query}`);
  }

  it('AC-1 downloads a PDF named by receipt number', async () => {
    const run = await createRun();
    const { id, receiptNumber } = await createPayment(run);

    const response = await receipt(id).expect(200);
    expect(response.headers['content-type']).toBe('application/pdf');
    expect(response.headers['content-disposition']).toBe(
      `attachment; filename="${receiptNumber}.pdf"`,
    );
    expect((response.body as Buffer).subarray(0, 4).toString('latin1')).toBe('%PDF');
  });

  it('AC-2 to AC-4, AC-8 the PDF shows the saved payment in words', async () => {
    const run = await createRun({ quotationId: await createQuotation(120_000, 'sales') });
    const { id, receiptNumber } = await createPayment(run);

    const text = await receiptText(id);
    for (const expected of [
      'Turaco Ventures',
      '+92 330 5978097',
      '+92 305 3554532',
      'turacoventures@gmail.com',
      'Payment receipt',
      receiptNumber,
      'May 12th, 2026',
      'Ayesha Khan',
      'Hunza Valley',
      'May 12th, 2026 to May 16th, 2026',
      'PKR 50,000',
      'Bank transfer',
      'TRX-88213',
    ]) {
      expect(text).toContain(expected);
    }
  });

  it('AC-5 later payment does not change old receipt', async () => {
    const run = await createRun({ quotationId: await createQuotation(120_000, 'sales') });
    const first = await createPayment(run, { amount: 50_000, paidAt: '2026-05-12T06:00:00Z' });
    await createPayment(run, { amount: 30_000, paidAt: '2026-05-20T06:00:00Z' });
    await createPayment(run, { amount: 7_000, paidAt: '2026-05-01T06:00:00Z', archived: true });

    const text = await receiptText(first.id);
    expect(text).toContain('PKR 120,000');
    expect(text).toContain('PKR 70,000');
    expect(text).not.toContain('PKR 40,000');
    const message = await whatsapp(first.id).expect(200);
    expect(message.body.text).toContain('✅ Paid so far: PKR 50,000 of PKR 120,000');
    expect(message.body.text).toContain('⏳ Balance due: PKR 70,000');
  });

  it('AC-6 run without a quotation shows only paid so far; overpaid shows fully paid', async () => {
    const scratch = await createRun();
    const alone = await createPayment(scratch, { amount: 20_000 });
    const scratchText = await receiptText(alone.id);
    expect(scratchText).toContain('Paid so far');
    expect(scratchText).not.toContain('Balance due');

    const run = await createRun({ quotationId: await createQuotation(60_000, 'sales') });
    const over = await createPayment(run, { amount: 65_000 });
    expect(await receiptText(over.id)).toContain('Fully paid');
  });

  it('AC-7 no note, cost or contact data, even for super_admin', async () => {
    const quotationId = await createQuotation(120_000, 'sales');
    const lead = await prisma.quotation.findUniqueOrThrow({
      where: { id: quotationId },
      select: { lead: { select: { phone: true, email: true } } },
    });
    const run = await createRun({ quotationId });
    const { id } = await createPayment(run, { note: 'Internal: collected by the guide' });

    const pdf = await receiptText(id, 'super_admin');
    const message = await whatsapp(id, '', 'super_admin').expect(200);
    for (const text of [pdf, message.body.text as string]) {
      for (const hidden of ['Internal:', lead.lead.phone, lead.lead.email ?? '@', 'Received by']) {
        expect(text).not.toContain(hidden);
      }
    }
  });

  it('AC-9 English by default, Urdu with lang=ur', async () => {
    const run = await createRun({ quotationId: await createQuotation(120_000, 'sales') });
    const { id, receiptNumber } = await createPayment(run);

    for (const query of ['', '?lang=en']) {
      const response = await whatsapp(id, query).expect(200);
      expect(response.body.lang).toBe('en');
      expect(response.body.text).toContain('Assalam o Alaikum Ayesha Khan,');
      expect(response.body.text).toContain(`Receipt *${receiptNumber}*`);
      expect(response.body.text).toContain('💰 Amount: *PKR 50,000* on May 12th, 2026');
    }
    const urdu = await whatsapp(id, '?lang=ur').expect(200);
    expect(urdu.body.lang).toBe('ur');
    expect(urdu.body.text).toContain('السلام علیکم Ayesha Khan،');
    expect(urdu.body.text).toContain(`رسید *${receiptNumber}*`);
    expect(urdu.body.text).toContain('💰 رقم: *PKR 50,000*، تاریخ May 12th, 2026');

    const bad = await whatsapp(id, '?lang=fr').expect(400);
    expect(JSON.stringify(bad.body)).toContain('lang must be one of: en, ur');
  });

  it('AC-10 text leaves out empty rows', async () => {
    const run = await createRun();
    const { id } = await createPayment(run, { reference: null });

    const response = await whatsapp(id).expect(200);
    expect(response.body.text).not.toContain('Reference');
    expect(response.body.text).not.toContain('Balance');
  });

  it('archived payment or run, bad id: 404 and 400', async () => {
    const live = await createRun();
    const archivedPayment = await createPayment(live, { archived: true });
    const archivedRun = await createRun({ archived: true });
    const onArchivedRun = await createPayment(archivedRun);
    for (const id of [archivedPayment.id, onArchivedRun.id, crypto.randomUUID()]) {
      const pdf = await agent('accounts').get(`${ADMIN}/payments/${id}/receipt`).expect(404);
      expect(pdf.body.message).toBe('Payment not found');
      const text = await whatsapp(id).expect(404);
      expect(text.body.message).toBe('Payment not found');
    }
    await agent('accounts').get(`${ADMIN}/payments/not-a-uuid/receipt`).expect(400);
    await whatsapp('not-a-uuid').expect(400);
  });

  it('each role allowed or forbidden; sales own runs only', async () => {
    const hunza = await createRun({ quotationId: await createQuotation(120_000, 'sales') });
    const skardu = await createRun({ quotationId: await createQuotation(90_000, 'admin') });
    const own = await createPayment(hunza);
    const other = await createPayment(skardu);
    const readers: Role[] = ['super_admin', 'admin', 'sales', 'accounts'];

    for (const role of ROLES) {
      const status = readers.includes(role) ? 200 : 403;
      await receipt(own.id, role).expect(status);
      await whatsapp(own.id, '', role).expect(status);
    }
    for (const role of ['super_admin', 'admin', 'accounts'] as Role[]) {
      await receipt(other.id, role).expect(200);
    }
    const hidden = await agent('sales').get(`${ADMIN}/payments/${other.id}/receipt`).expect(404);
    expect(hidden.body.message).toBe('Payment not found');
    await whatsapp(other.id, '', 'sales').expect(404);

    const server = app.getHttpServer();
    await request(server).get(`${ADMIN}/payments/${own.id}/receipt`).expect(401);
    await request(server).get(`${ADMIN}/payments/${own.id}/whatsapp-text`).expect(401);
  });
});
