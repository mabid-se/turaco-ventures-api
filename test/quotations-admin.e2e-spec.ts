import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { createLead } from './factories/public-content.factory.js';
import {
  createPricedContent,
  pakistanDayPlus,
  quotationBody,
  type PricedContent,
} from './factories/quotation.factory.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

type Prisma = ReturnType<typeof createTestPrismaClient>;

const ALL_ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];
const FORBIDDEN_MESSAGE = 'You do not have permission to do this';

describe('M4-03 quotations: list, read, access and cost (e2e)', () => {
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

  beforeEach(async () => {
    await prisma.quotation.deleteMany({});
  });

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) {
      throw new Error(`No signed-in agent for ${role}`);
    }
    return found;
  }

  async function quotation(
    leadOverrides: Parameters<typeof createLead>[1] = {},
    body: Record<string, unknown> = {},
  ): Promise<{ id: string; number: string; leadId: string }> {
    const lead = await createLead(prisma, leadOverrides);
    const response = await agent('admin')
      .post('/api/v1/admin/quotations')
      .send(quotationBody(lead.id, content, body))
      .expect(201);
    return {
      id: response.body.id as string,
      number: response.body.number as string,
      leadId: lead.id,
    };
  }

  async function listNumbers(role: Role, query: Record<string, unknown> = {}): Promise<string[]> {
    const response = await agent(role).get('/api/v1/admin/quotations').query(query).expect(200);
    return (response.body.data as Array<{ number: string }>).map((row) => row.number);
  }

  it('AC-7 lists with filters and reads one', async () => {
    const first = await quotation({ name: 'Ayesha Khan' });
    const second = await quotation({ name: 'Bilal Ahmed' }, { type: 'hotel' });
    const third = await quotation({ name: 'Omar Farooq' }, { type: 'custom' });
    await prisma.quotation.update({ where: { id: third.id }, data: { status: 'sent' } });

    const all = await agent('admin').get('/api/v1/admin/quotations').expect(200);
    expect(all.body.meta).toEqual({ page: 1, pageSize: 20, total: 3 });
    expect(all.body.data.map((row: { number: string }) => row.number)).toEqual([
      third.number,
      second.number,
      first.number,
    ]);
    expect(all.body.data[2]).toEqual({
      id: first.id,
      number: first.number,
      lead: { id: first.leadId, leadNumber: expect.any(String), name: 'Ayesha Khan' },
      type: 'trip',
      status: 'draft',
      total: 330_000,
      validUntil: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      createdAt: expect.any(String),
    });

    expect(await listNumbers('admin', { status: 'sent' })).toEqual([third.number]);
    expect(await listNumbers('admin', { status: 'sent', statusMode: 'exclude' })).toEqual([
      second.number,
      first.number,
    ]);
    expect(await listNumbers('admin', { type: ['hotel', 'custom'] })).toEqual([
      third.number,
      second.number,
    ]);
    expect(await listNumbers('admin', { leadId: first.leadId })).toEqual([first.number]);
    expect(await listNumbers('admin', { q: 'bilal' })).toEqual([second.number]);
    expect(await listNumbers('admin', { q: first.number.toLowerCase() })).toEqual([first.number]);

    const page = await agent('admin')
      .get('/api/v1/admin/quotations')
      .query({ page: 2, pageSize: 2 })
      .expect(200);
    expect(page.body.meta).toEqual({ page: 2, pageSize: 2, total: 3 });
    expect(page.body.data.map((row: { number: string }) => row.number)).toEqual([first.number]);

    await agent('admin').get('/api/v1/admin/quotations').query({ status: 'lost' }).expect(400);
    await agent('admin').get('/api/v1/admin/quotations').query({ pageSize: 51 }).expect(400);

    const one = await agent('admin').get(`/api/v1/admin/quotations/${second.id}`).expect(200);
    expect(one.body).toMatchObject({ id: second.id, type: 'hotel' });
    expect(one.body.items).toHaveLength(4);
    await agent('admin').get(`/api/v1/admin/quotations/${randomUUID()}`).expect(404);
  });

  it('AC-4 M4-10 list and detail have no level', async () => {
    const made = await quotation();

    const list = await agent('admin').get('/api/v1/admin/quotations').expect(200);
    const one = await agent('admin').get(`/api/v1/admin/quotations/${made.id}`).expect(200);

    expect(list.body.data[0]).not.toHaveProperty('level');
    expect(one.body).not.toHaveProperty('level');
  });

  it('AC-5 M4-10 level filters are ignored', async () => {
    await quotation();
    await quotation({}, { type: 'hotel' });

    const all = await listNumbers('admin');
    expect(all).toHaveLength(2);
    expect(await listNumbers('admin', { level: 'quick', levelMode: 'exclude' })).toEqual(all);
    expect(await listNumbers('admin', { level: 'detailed' })).toEqual(all);
  });

  it('AC-6 M4-10 duplicate has no level', async () => {
    const made = await quotation();

    const copy = await agent('admin')
      .post(`/api/v1/admin/quotations/${made.id}/duplicate`)
      .expect(201);

    expect(copy.body.number).not.toBe(made.number);
    expect(copy.body).not.toHaveProperty('level');
  });

  it('AC-8 M4-10 OpenAPI has no level', async () => {
    const response = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const { paths, components } = response.body;
    const parameters = (paths['/api/v1/admin/quotations'].get.parameters ?? []) as Array<{
      name: string;
    }>;

    const names = parameters.map((parameter) => parameter.name);
    expect(names).toContain('type');
    expect(names).not.toContain('level');
    expect(names).not.toContain('levelMode');
    for (const name of [
      'CreateQuotationDto',
      'UpdateQuotationDto',
      'QuotationDetailDto',
      'QuotationListItemDto',
    ]) {
      expect(components.schemas[name].properties).not.toHaveProperty('level');
    }
    expect(components.schemas).not.toHaveProperty('QuotationLevel');
  });

  it('M4-04 AC-6 status filter matches the shown status', async () => {
    const open = await quotation();
    const late = await quotation();
    const draftOnly = await quotation();
    for (const id of [open.id, late.id]) {
      await agent('admin').patch(`/api/v1/admin/quotations/${id}/status`).send({ status: 'sent' });
    }
    await prisma.quotation.update({
      where: { id: late.id },
      data: { validUntil: new Date(`${pakistanDayPlus(-1)}T00:00:00.000Z`) },
    });

    expect(await listNumbers('admin', { status: 'sent' })).toEqual([open.number]);
    expect(await listNumbers('admin', { status: 'expired' })).toEqual([late.number]);
    expect(await listNumbers('admin', { status: ['draft', 'expired'] })).toEqual([
      draftOnly.number,
      late.number,
    ]);
    expect(await listNumbers('admin', { status: 'expired', statusMode: 'exclude' })).toEqual([
      draftOnly.number,
      open.number,
    ]);

    const expired = await agent('admin')
      .get('/api/v1/admin/quotations')
      .query({ status: 'expired' })
      .expect(200);
    expect(expired.body.meta.total).toBe(1);
    expect(expired.body.data[0].status).toBe('expired');
  });

  it("AC-8 sales sees only their leads' quotations", async () => {
    const mine = await quotation({ assignedToId: ids.get('sales') });
    const theirs = await quotation({ assignedToId: ids.get('admin') });
    const sales = agent('sales');

    expect(await listNumbers('sales')).toEqual([mine.number]);
    await sales.get(`/api/v1/admin/quotations/${mine.id}`).expect(200);

    const read = await sales.get(`/api/v1/admin/quotations/${theirs.id}`).expect(404);
    expect(read.body.message).toBe('Quotation not found');
    await sales.patch(`/api/v1/admin/quotations/${theirs.id}`).send({ discount: 0 }).expect(404);
    await sales.post(`/api/v1/admin/quotations/${theirs.id}/duplicate`).expect(404);

    for (const path of ['/api/v1/admin/quotations', '/api/v1/admin/quotations/preview']) {
      const response = await sales
        .post(path)
        .send(quotationBody(theirs.leadId, content))
        .expect(404);
      expect(response.body.message).toBe('Lead not found');
    }
  });

  it('AC-8 an archived lead keeps its quotations but gets no new one (Q4 A)', async () => {
    const kept = await quotation();
    await prisma.lead.update({ where: { id: kept.leadId }, data: { deletedAt: new Date() } });

    expect(await listNumbers('admin')).toEqual([kept.number]);
    await agent('admin').get(`/api/v1/admin/quotations/${kept.id}`).expect(200);
    const refused = await agent('admin')
      .post('/api/v1/admin/quotations')
      .send(quotationBody(kept.leadId, content))
      .expect(404);
    expect(refused.body.message).toBe('Lead not found');
  });

  it('AC-9 cost and margin only for super_admin', async () => {
    const lead = await createLead(prisma);
    // Hotel and vehicle only: both have costs (72,000 + 125,000).
    const body = quotationBody(lead.id, content, {
      items: [
        { kind: 'hotel', roomTypeId: content.roomTypeId, rooms: 3, nights: 4 },
        { kind: 'vehicle', vehicleId: content.vehicleId, vehicles: 1, days: 5 },
      ],
      discount: 6_000,
    });

    const preview = await agent('super_admin')
      .post('/api/v1/admin/quotations/preview')
      .send(body)
      .expect(200);
    expect(preview.body).toMatchObject({ total: 240_000, costTotal: 197_000, margin: 43_000 });
    expect(preview.body.items.map((item: { unitCost: number }) => item.unitCost)).toEqual([
      6_000, 25_000,
    ]);

    const created = await agent('super_admin')
      .post('/api/v1/admin/quotations')
      .send(body)
      .expect(201);
    expect(created.body).toMatchObject({ costTotal: 197_000, margin: 43_000 });

    const owner = await agent('super_admin')
      .get(`/api/v1/admin/quotations/${created.body.id}`)
      .expect(200);
    expect(owner.body).toMatchObject({ costTotal: 197_000, margin: 43_000 });
    expect(owner.body.items[0].unitCost).toBe(6_000);

    for (const role of ['admin', 'operations', 'accounts'] as const) {
      const read = await agent(role).get(`/api/v1/admin/quotations/${created.body.id}`).expect(200);
      expect(read.body).not.toHaveProperty('costTotal');
      expect(read.body).not.toHaveProperty('margin');
      expect(read.body.items[0]).not.toHaveProperty('unitCost');
    }
    const adminPreview = await agent('admin')
      .post('/api/v1/admin/quotations/preview')
      .send(body)
      .expect(200);
    expect(adminPreview.body).not.toHaveProperty('margin');
    expect(adminPreview.body.items[0]).not.toHaveProperty('unitCost');
  });

  it('each role allowed or forbidden per route', async () => {
    const target = await quotation();
    const body = quotationBody(target.leadId, content);
    const routes = [
      { name: 'list', call: (a: SignedInAgent) => a.get('/api/v1/admin/quotations'), ok: 200 },
      {
        name: 'read',
        call: (a: SignedInAgent) => a.get(`/api/v1/admin/quotations/${target.id}`),
        ok: 200,
      },
      {
        name: 'preview',
        call: (a: SignedInAgent) => a.post('/api/v1/admin/quotations/preview').send(body),
        ok: 200,
      },
      {
        name: 'create',
        call: (a: SignedInAgent) => a.post('/api/v1/admin/quotations').send(body),
        ok: 201,
      },
      {
        name: 'change',
        call: (a: SignedInAgent) =>
          a.patch(`/api/v1/admin/quotations/${target.id}`).send({ notes: 'x' }),
        ok: 200,
      },
      {
        name: 'duplicate',
        call: (a: SignedInAgent) => a.post(`/api/v1/admin/quotations/${target.id}/duplicate`),
        ok: 201,
      },
    ];
    const readers: Role[] = ['super_admin', 'admin', 'operations', 'accounts'];
    const writers: Role[] = ['super_admin', 'admin'];

    for (const route of routes) {
      const allowed = route.name === 'list' || route.name === 'read' ? readers : writers;
      for (const role of ['super_admin', 'admin', 'operations', 'accounts', 'customer'] as const) {
        const response = await route.call(agent(role));
        const expected = allowed.includes(role) ? route.ok : 403;
        expect(response.status, `${role} ${route.name}`).toBe(expected);
        if (expected === 403) {
          expect(response.body.message).toBe(FORBIDDEN_MESSAGE);
        }
      }
      // Sales: the lead is not theirs, so the quotation and the lead are "not found".
      const sales = await route.call(agent('sales'));
      expect(sales.status, `sales ${route.name}`).toBe(route.name === 'list' ? 200 : 404);
    }

    const guest = request(app.getHttpServer());
    await guest.get('/api/v1/admin/quotations').expect(401);
    await guest.get(`/api/v1/admin/quotations/${target.id}`).expect(401);
    await guest.post('/api/v1/admin/quotations/preview').send(body).expect(401);
    await guest.post('/api/v1/admin/quotations').send(body).expect(401);
    await guest.patch(`/api/v1/admin/quotations/${target.id}`).send({ notes: 'x' }).expect(401);
    await guest.post(`/api/v1/admin/quotations/${target.id}/duplicate`).expect(401);
  });
});
