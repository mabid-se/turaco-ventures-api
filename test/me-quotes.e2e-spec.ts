import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { createLead } from './factories/public-content.factory.js';
import {
  createPricedContent,
  quotationBody,
  type PricedContent,
} from './factories/quotation.factory.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { binaryParser, pdfText } from './helpers/pdf-text.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

type Prisma = ReturnType<typeof createTestPrismaClient>;
type Who = 'ayesha' | 'bilal' | 'sales';

const LIST_KEYS = [
  'id',
  'number',
  'status',
  'type',
  'issuedOn',
  'travelStartDate',
  'validUntil',
  'total',
].sort();

describe('M5-01 customer quotes (e2e)', () => {
  let app: INestApplication;
  let prisma: Prisma;
  let content: PricedContent;
  const agents = new Map<Who, SignedInAgent>();
  const ids = new Map<Who, string>();

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();

    const roles: Array<[Who, Role]> = [
      ['ayesha', 'customer'],
      ['bilal', 'customer'],
      ['sales', 'sales'],
    ];
    for (const [who, role] of roles) {
      const signed = await signInAs(app, role);
      agents.set(who, signed);
      const session = await signed.get('/api/auth/get-session').expect(200);
      ids.set(who, session.body.user.id as string);
    }
    content = await createPricedContent(prisma);
  });

  afterAll(async () => {
    if (app !== undefined) {
      await app.close();
    }
    await prisma.$disconnect();
  });

  function agent(who: Who): SignedInAgent {
    const found = agents.get(who);
    if (found === undefined) {
      throw new Error(`No signed-in agent for ${who}`);
    }
    return found;
  }

  /** A quotation on a lead linked to the customer, in the given status. */
  async function quoteFor(
    who: Who,
    status: 'draft' | 'sent' | 'accepted' = 'sent',
    overrides: Record<string, unknown> = {},
  ): Promise<string> {
    const lead = await createLead(prisma, {
      assignedToId: ids.get('sales'),
      userId: ids.get(who),
      name: who === 'ayesha' ? 'Ayesha Khan' : 'Bilal Ahmed',
    });
    const created = await agent('sales')
      .post('/api/v1/admin/quotations')
      .send(quotationBody(lead.id, content, overrides))
      .expect(201);
    const id = created.body.id as string;
    if (status !== 'draft') {
      await agent('sales')
        .patch(`/api/v1/admin/quotations/${id}/status`)
        .send({ status: 'sent' })
        .expect(200);
    }
    if (status === 'accepted') {
      await agent('sales')
        .patch(`/api/v1/admin/quotations/${id}/status`)
        .send({ status: 'accepted' })
        .expect(200);
    }
    return id;
  }

  async function listIds(who: Who): Promise<string[]> {
    const response = await agent(who).get('/api/v1/me/quotes?pageSize=50').expect(200);
    return (response.body.data as Array<{ id: string }>).map((row) => row.id);
  }

  it("AC-1 two customers never see each other's", async () => {
    const ayeshaQuote = await quoteFor('ayesha');
    const bilalQuote = await quoteFor('bilal');

    const ayeshaIds = await listIds('ayesha');
    expect(ayeshaIds).toContain(ayeshaQuote);
    expect(ayeshaIds).not.toContain(bilalQuote);

    const response = await agent('ayesha').get(`/api/v1/me/quotes/${bilalQuote}`).expect(404);
    expect(response.body.message).toBe('Quote not found');
    await agent('ayesha').get(`/api/v1/me/quotes/${bilalQuote}/pdf`).expect(404);
  });

  it('AC-2 drafts and archived are hidden', async () => {
    const draft = await quoteFor('ayesha', 'draft');
    const archived = await quoteFor('ayesha');
    await prisma.quotation.update({ where: { id: archived }, data: { deletedAt: new Date() } });

    const ayeshaIds = await listIds('ayesha');
    expect(ayeshaIds).not.toContain(draft);
    expect(ayeshaIds).not.toContain(archived);
    await agent('ayesha').get(`/api/v1/me/quotes/${draft}`).expect(404);
    await agent('ayesha').get(`/api/v1/me/quotes/${archived}`).expect(404);
  });

  it('AC-3 list rows, shown status, newest first', async () => {
    const older = await quoteFor('ayesha');
    const expired = await quoteFor('ayesha');
    await prisma.quotation.update({
      where: { id: older },
      data: { sentAt: new Date('2026-01-01T09:00:00Z') },
    });
    await prisma.quotation.update({
      where: { id: expired },
      data: { validUntil: new Date('2026-01-02T00:00:00Z') },
    });

    const response = await agent('ayesha').get('/api/v1/me/quotes?pageSize=50').expect(200);
    const rows = response.body.data as Array<Record<string, unknown>>;
    expect(Object.keys(rows[0] as object).sort()).toEqual(LIST_KEYS);
    expect(response.body.meta).toMatchObject({ page: 1, pageSize: 50 });
    expect(rows.find((row) => row.id === expired)?.status).toBe('expired');
    expect(rows.at(-1)?.id).toBe(older);
    expect(rows.find((row) => row.id === older)?.issuedOn).toBe('2026-01-01');
  });

  it('AC-4 detail equals the public quote fields', async () => {
    const id = await quoteFor('ayesha');
    const response = await agent('ayesha').get(`/api/v1/me/quotes/${id}`).expect(200);
    expect(Object.keys(response.body as object).sort()).toEqual(
      [
        'id',
        'adults',
        'children',
        'closing',
        'customerName',
        'days',
        'decidedOn',
        'departureCity',
        'inclusions',
        'issuedOn',
        'items',
        'notes',
        'number',
        'pricePerPerson',
        'startsNightBefore',
        'status',
        'terms',
        'title',
        'total',
        'travelStartDate',
        'type',
        'validUntil',
        'welcome',
      ].sort(),
    );
    expect(response.body).toMatchObject({
      id,
      status: 'sent',
      customerName: 'Ayesha Khan',
      total: 330_000,
      title: expect.stringMatching(/^Quotation QT-/) as string,
    });
  });

  it('AC-5 no cost, margin, token or staff data', async () => {
    const id = await quoteFor('ayesha');
    await agent('sales').post(`/api/v1/admin/quotations/${id}/share-link`).expect(201);
    const detail = await agent('ayesha').get(`/api/v1/me/quotes/${id}`).expect(200);
    const list = await agent('ayesha').get('/api/v1/me/quotes').expect(200);
    const text = JSON.stringify([detail.body, list.body]);
    for (const banned of [
      'costTotal',
      'unitCost',
      'margin',
      'shareUrl',
      'shareToken',
      'leadId',
      'subtotal',
      'discount',
      'unitPrice',
      'lineTotal',
    ]) {
      expect(text).not.toContain(banned);
    }
    expect(text).not.toContain('sales test user');
  });

  it('AC-6 downloads own PDF', async () => {
    const id = await quoteFor('ayesha');
    const response = await agent('ayesha')
      .get(`/api/v1/me/quotes/${id}/pdf`)
      .buffer(true)
      .parse(binaryParser)
      .expect(200);
    expect(response.headers['content-type']).toContain('application/pdf');
    const number = (await prisma.quotation.findUniqueOrThrow({ where: { id } })).number;
    expect(pdfText(response.body as Buffer)).toContain(number);
  });

  it('customer allowed, staff 403, guest 401', async () => {
    const id = await quoteFor('ayesha');
    await agent('sales').get('/api/v1/me/quotes').expect(403);
    await agent('sales').get(`/api/v1/me/quotes/${id}`).expect(403);
    await request(app.getHttpServer()).get('/api/v1/me/quotes').expect(401);
    await request(app.getHttpServer()).get(`/api/v1/me/quotes/${id}/pdf`).expect(401);
    await agent('ayesha').get('/api/v1/me/quotes/not-a-uuid').expect(404);
  });
});
