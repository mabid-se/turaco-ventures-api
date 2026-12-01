import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { createLead, createLeadNote } from './factories/public-content.factory.js';
import {
  createPricedContent,
  quotationBody,
  type PricedContent,
} from './factories/quotation.factory.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { binaryParser, pdfText, pdfTextLines } from './helpers/pdf-text.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

type Prisma = ReturnType<typeof createTestPrismaClient>;

const ALL_ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];
const FORBIDDEN_MESSAGE = 'You do not have permission to do this';

describe('M4-05 quotations: PDF download (e2e)', () => {
  let app: INestApplication;
  let prisma: Prisma;
  let content: PricedContent;
  const agents = new Map<Role, SignedInAgent>();
  const ids = new Map<Role, string>();

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();

    for (const role of ALL_ROLES) {
      const signed = await signInAs(app, role);
      agents.set(role, signed);
      const session = await signed.get('/api/auth/get-session').expect(200);
      ids.set(role, session.body.user.id as string);
    }
    content = await createPricedContent(prisma);
  });

  afterAll(async () => {
    if (app !== undefined) {
      await app.close();
    }
    await prisma.$disconnect();
  });

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) {
      throw new Error(`No signed-in agent for ${role}`);
    }
    return found;
  }

  type Saved = { id: string; number: string; leadId: string; leadName: string; phone: string };

  /** A saved draft (worked example, total PKR 330,000) on a lead of the sales user. */
  async function draft(
    overrides: Record<string, unknown> = {},
    priced: PricedContent = content,
  ): Promise<Saved> {
    const lead = await createLead(prisma, { assignedToId: ids.get('sales') });
    const response = await agent('sales')
      .post('/api/v1/admin/quotations')
      .send(quotationBody(lead.id, priced, overrides))
      .expect(201);
    return {
      id: response.body.id as string,
      number: response.body.number as string,
      leadId: lead.id,
      leadName: lead.name,
      phone: lead.phone,
    };
  }

  function download(id: string, role: Role = 'sales') {
    return agent(role).get(`/api/v1/admin/quotations/${id}/pdf`).buffer(true).parse(binaryParser);
  }

  async function textOf(id: string, role: Role = 'sales'): Promise<string> {
    const response = await download(id, role).expect(200);
    return pdfText(response.body as Buffer);
  }

  it('AC-1 downloads a PDF named by the number', async () => {
    const { id, number } = await draft();

    const response = await download(id).expect(200);
    expect(response.headers['content-type']).toBe('application/pdf');
    expect(response.headers['content-disposition']).toBe(`attachment; filename="${number}.pdf"`);
    const body = response.body as Buffer;
    expect(body.subarray(0, 4).toString('latin1')).toBe('%PDF');
  });

  it('AC-2 to AC-4, AC-7, AC-9 the PDF shows the saved quotation in words', async () => {
    const { id, number, leadName } = await draft({ notes: 'Breakfast included.' });

    const text = await textOf(id);
    for (const expected of [
      'Turaco Ventures',
      '+92 330 5978097',
      '+92 305 3554532',
      'turacoventures@gmail.com',
      number,
      leadName,
      'July 5th, 2027',
      'Valid until',
      'PKR 8,000',
      'PKR 336,000',
      '- PKR 6,000',
      'PKR 330,000',
      'Breakfast included.',
      'Full terms are signed at the start of the trip.',
    ]) {
      expect(text).toContain(expected);
    }
  });

  it('AC-5 rate change after save: PDF keeps totals', async () => {
    const own = await createPricedContent(prisma);
    const { id } = await draft({}, own);
    await prisma.hotelRate.update({
      where: { id: own.hotelRateId },
      data: { pricePerNight: 9_500 },
    });

    const detail = await agent('sales').get(`/api/v1/admin/quotations/${id}`).expect(200);
    expect(detail.body.total).toBe(330_000);
    const text = await textOf(id);
    expect(text).toContain('PKR 330,000');
    expect(text).toContain('PKR 8,000');
    expect(text).not.toContain('9,500');
  });

  it('AC-6 no cost, internal notes or contact data, even for super_admin', async () => {
    const { id, leadId, phone } = await draft();
    await createLeadNote(prisma, leadId, { text: 'Internal: customer is price sensitive' });

    const text = await textOf(id, 'super_admin');
    // Unit costs 25,000 (coaster) and the hotel and vehicle cost totals.
    for (const hidden of ['25,000', '72,000', '125,000', phone, 'Internal:', 'Margin', 'Cost']) {
      expect(text).not.toContain(hidden);
    }
  });

  it('AC-8 shown status printed', async () => {
    const { id } = await draft();
    expect(pdfTextLines((await download(id).expect(200)).body as Buffer)).toContain('Draft');

    await agent('sales')
      .patch(`/api/v1/admin/quotations/${id}/status`)
      .send({ status: 'sent' })
      .expect(200);
    expect(pdfTextLines((await download(id).expect(200)).body as Buffer)).not.toContain('Draft');
  });

  it('each role allowed or forbidden', async () => {
    const { id } = await draft();
    for (const role of ['super_admin', 'admin', 'sales', 'operations', 'accounts'] as const) {
      const response = await download(id, role);
      expect({ role, status: response.status }).toEqual({ role, status: 200 });
    }

    const customer = await agent('customer').get(`/api/v1/admin/quotations/${id}/pdf`);
    expect(customer.status).toBe(403);
    expect(customer.body.message).toBe(FORBIDDEN_MESSAGE);

    await request(app.getHttpServer()).get(`/api/v1/admin/quotations/${id}/pdf`).expect(401);

    // Another person's lead: sales gets "not found", in the JSON error shape.
    const lead = await createLead(prisma, { assignedToId: ids.get('admin') });
    const theirs = await agent('admin')
      .post('/api/v1/admin/quotations')
      .send(quotationBody(lead.id, content))
      .expect(201);
    const hidden = await agent('sales')
      .get(`/api/v1/admin/quotations/${theirs.body.id as string}/pdf`)
      .expect(404);
    expect(hidden.body.message).toBe('Quotation not found');
  });

  it('archived quotation is 404; a non-UUID id is 400', async () => {
    const { id } = await draft();
    await prisma.quotation.update({ where: { id }, data: { deletedAt: new Date() } });

    const archived = await agent('admin').get(`/api/v1/admin/quotations/${id}/pdf`).expect(404);
    expect(archived.body.message).toBe('Quotation not found');
    await agent('admin').get('/api/v1/admin/quotations/not-a-uuid/pdf').expect(400);
  });
});
