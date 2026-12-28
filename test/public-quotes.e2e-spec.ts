import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { quotationTerms } from '../src/common/company/company.constants.js';
import { configureApp } from '../src/common/setup-app.js';
import { AppConfigService } from '../src/config/app-config.service.js';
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

const PUBLIC_KEYS = [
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
];

describe('M4-06 public quote by share link (e2e)', () => {
  let app: INestApplication;
  let prisma: Prisma;
  let content: PricedContent;
  let sales: SignedInAgent;
  let salesId: string;

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();

    sales = await signInAs(app, 'sales' satisfies Role);
    const session = await sales.get('/api/auth/get-session').expect(200);
    salesId = session.body.user.id as string;
    content = await createPricedContent(prisma);
  });

  afterAll(async () => {
    if (app !== undefined) {
      await app.close();
    }
    await prisma.$disconnect();
  });

  type Shared = { id: string; number: string; token: string; leadName: string; phone: string };

  /** A saved draft (worked example, total PKR 330,000) with a share link. */
  async function shared(
    overrides: Record<string, unknown> = {},
    priced: PricedContent = content,
  ): Promise<Shared> {
    const lead = await createLead(prisma, { assignedToId: salesId });
    const created = await sales
      .post('/api/v1/admin/quotations')
      .send(quotationBody(lead.id, priced, overrides))
      .expect(201);
    const id = created.body.id as string;
    const link = await sales.post(`/api/v1/admin/quotations/${id}/share-link`).expect(201);
    const token = (link.body.shareUrl as string).split('/q/')[1];
    return {
      id,
      number: created.body.number as string,
      token,
      leadName: lead.name,
      phone: lead.phone,
    };
  }

  function read(token: string) {
    return request(app.getHttpServer()).get(`/api/v1/public/quotes/${token}`);
  }

  function mark(id: string, status: string) {
    return sales.patch(`/api/v1/admin/quotations/${id}/status`).send({ status }).expect(200);
  }

  it('AC-4 reads a quote without signing in', async () => {
    const { id, number, token, leadName, phone } = await shared({ notes: 'Breakfast included.' });
    const detail = await sales.get(`/api/v1/admin/quotations/${id}`).expect(200);

    const response = await read(token).expect(200);
    const body = response.body as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(PUBLIC_KEYS);
    expect(body).toMatchObject({
      number,
      status: 'draft',
      type: detail.body.type,
      customerName: leadName,
      travelStartDate: detail.body.travelStartDate,
      validUntil: detail.body.validUntil,
      total: 330_000,
      notes: 'Breakfast included.',
      terms: quotationTerms(app.get(AppConfigService).webUrl),
    });
    expect(body.issuedOn).toBe(pakistanDayPlus(0));
    const items = body.items as Array<Record<string, unknown>>;
    expect(items).toHaveLength((detail.body.items as unknown[]).length);
    for (const item of items) {
      expect(Object.keys(item).sort()).toEqual(['description']);
    }
    // AC-6: no contact data, no ids, no cost.
    const text = JSON.stringify(body);
    for (const hidden of [phone, id, 'unitCost', 'costTotal', 'margin', 'createdBy']) {
      expect(text).not.toContain(hidden);
    }
  });

  it('M9-10 AC-9 shows the plan with one total and no service price', async () => {
    const plan = {
      title: 'Naran in July',
      departureCity: 'Lahore',
      adults: 4,
      startsNightBefore: true,
      days: [{ title: 'Leave', details: '- Pickup', meals: ['dinner'] }, { title: 'Naran' }],
      inclusions: [{ kind: 'included', text: 'Transport' }],
    };
    const { token } = await shared(plan);
    const { body } = await read(token).expect(200);
    expect(body).toMatchObject({
      title: plan.title,
      departureCity: 'Lahore',
      adults: 4,
      children: null,
      startsNightBefore: true,
      days: [
        {
          dayNumber: 0,
          date: '2027-07-05',
          title: 'Leave',
          details: '- Pickup',
          meals: ['dinner'],
        },
        { dayNumber: 1, date: '2027-07-06', title: 'Naran', details: '', meals: [] },
      ],
      inclusions: plan.inclusions,
      total: 330_000,
      pricePerPerson: { amount: 82_500, isExact: true },
    });
    const text = JSON.stringify(body);
    for (const price of ['subtotal', 'discount', 'lineTotal', '8000', '96000', '336000', '40000']) {
      expect(text).not.toContain(price);
    }
  });

  it('AC-5 rate change after save: saved amounts', async () => {
    const own = await createPricedContent(prisma);
    const { token } = await shared({}, own);
    await prisma.hotelRate.update({
      where: { id: own.hotelRateId },
      data: { pricePerNight: 9_500 },
    });

    const response = await read(token).expect(200);
    expect(response.body.total).toBe(330_000);
    expect(JSON.stringify(response.body)).not.toContain('9500');
  });

  it('AC-7 unknown, replaced, archived: same 404', async () => {
    const replaced = await shared();
    await sales.post(`/api/v1/admin/quotations/${replaced.id}/share-link`).expect(201);
    const archived = await shared();
    await prisma.quotation.update({ where: { id: archived.id }, data: { deletedAt: new Date() } });

    for (const token of ['A'.repeat(43), 'not-a-token', replaced.token, archived.token]) {
      const response = await read(token).expect(404);
      expect(response.body.message).toBe('Quote not found');
    }
  });

  it('AC-8 every status shareable; expired shown', async () => {
    const draft = await shared();
    expect((await read(draft.token).expect(200)).body.status).toBe('draft');

    const sent = await shared();
    await mark(sent.id, 'sent');
    expect((await read(sent.token).expect(200)).body.status).toBe('sent');

    for (const decision of ['accepted', 'rejected']) {
      const decided = await shared();
      await mark(decided.id, 'sent');
      await mark(decided.id, decision);
      expect((await read(decided.token).expect(200)).body.status).toBe(decision);
    }
    expect((await read(sent.token).expect(200)).body.decidedOn).toBeNull();

    await prisma.quotation.update({
      where: { id: sent.id },
      data: { validUntil: new Date(`${pakistanDayPlus(-1)}T00:00:00.000Z`) },
    });
    expect((await read(sent.token).expect(200)).body.status).toBe('expired');
  });

  it('M4-14 AC-1 accepted quote shows its decided day', async () => {
    const accepted = await shared();
    await mark(accepted.id, 'sent');
    await mark(accepted.id, 'accepted');
    expect((await read(accepted.token).expect(200)).body.decidedOn).toBe(pakistanDayPlus(0));

    // M4-14 AC-2: an accepted quotation with no decided time kept answers null.
    await prisma.quotation.update({ where: { id: accepted.id }, data: { decidedAt: null } });
    expect((await read(accepted.token).expect(200)).body.decidedOn).toBeNull();
  });

  it('AC-9 answer is not cached', async () => {
    const { token } = await shared();
    const response = await read(token).expect(200);
    expect(response.headers['cache-control']).toBe('no-store');
  });
});
