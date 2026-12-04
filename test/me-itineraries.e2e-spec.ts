import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import {
  createLead,
  createTripDay,
  createTripDayStop,
} from './factories/public-content.factory.js';
import {
  createPricedContent,
  quotationBody,
  type PricedContent,
} from './factories/quotation.factory.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

type Prisma = ReturnType<typeof createTestPrismaClient>;
type Who = 'ayesha' | 'bilal' | 'sales';

const BASE = '/api/v1/me/itineraries';

describe('M5-02 customer itineraries (e2e)', () => {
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
    await prisma.trip.update({ where: { id: content.tripId }, data: { durationDays: 3 } });
    const day1 = await createTripDay(prisma, content.tripId, {
      dayNumber: 1,
      title: 'Islamabad to Naran',
      meals: ['dinner'],
      overnightPlace: 'Naran',
      travelTime: 'About 7 hours on the road',
    });
    await createTripDayStop(prisma, day1.id, { time: '14:00', label: 'Lunch', sortOrder: 1 });
    await createTripDayStop(prisma, day1.id, { time: '07:00', label: 'Pickup', sortOrder: 0 });
    await createTripDay(prisma, content.tripId, { dayNumber: 2, title: 'Lake Saif ul Malook' });
    await createTripDay(prisma, content.tripId, { dayNumber: 3, title: 'Back home' });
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

  /** A quotation of the customer moved to the given status; `items` replaces the lines. */
  async function quotation(
    who: Who,
    status: 'sent' | 'accepted',
    overrides: Record<string, unknown> = {},
  ): Promise<string> {
    const lead = await createLead(prisma, { assignedToId: ids.get('sales'), userId: ids.get(who) });
    const created = await agent('sales')
      .post('/api/v1/admin/quotations')
      .send(quotationBody(lead.id, content, overrides))
      .expect(201);
    const id = created.body.id as string;
    await agent('sales')
      .patch(`/api/v1/admin/quotations/${id}/status`)
      .send({ status: 'sent' })
      .expect(200);
    if (status === 'accepted') {
      await agent('sales')
        .patch(`/api/v1/admin/quotations/${id}/status`)
        .send({ status: 'accepted' })
        .expect(200);
    }
    return id;
  }

  async function itineraries(who: Who) {
    const response = await agent(who).get(`${BASE}?pageSize=50`).expect(200);
    return response.body.data as Array<Record<string, unknown> & { quotationId: string }>;
  }

  it('AC-1 accepted trip quotations only', async () => {
    const accepted = await quotation('ayesha', 'accepted', { travelStartDate: '2027-07-05' });
    const sent = await quotation('ayesha', 'sent');
    const hotelOnly = await quotation('ayesha', 'accepted', {
      type: 'hotel',
      items: [{ kind: 'hotel', roomTypeId: content.roomTypeId, rooms: 1, nights: 2 }],
      discount: 0,
    });
    const rows = await itineraries('ayesha');
    const quotationIds = rows.map((row) => row.quotationId);
    expect(quotationIds).toContain(accepted);
    expect(quotationIds).not.toContain(sent);
    expect(quotationIds).not.toContain(hotelOnly);
  });

  it("AC-2 two customers never see each other's", async () => {
    const bilals = await quotation('bilal', 'accepted');
    const quotationIds = (await itineraries('ayesha')).map((row) => row.quotationId);
    expect(quotationIds).not.toContain(bilals);
    expect((await itineraries('bilal')).map((row) => row.quotationId)).toEqual([bilals]);
  });

  it('AC-3 AC-4 dated days with content and ordered stops', async () => {
    const id = await quotation('ayesha', 'accepted', { travelStartDate: '2027-12-20' });
    const row = (await itineraries('ayesha')).find((item) => item.quotationId === id);
    expect(row).toMatchObject({
      trip: { slug: expect.any(String), title: content.tripTitle },
      startDate: '2027-12-20',
      endDate: '2027-12-22',
      people: 2,
    });
    const days = row?.days as Array<Record<string, unknown>>;
    expect(days.map((day) => day.date)).toEqual(['2027-12-20', '2027-12-21', '2027-12-22']);
    expect(days[0]).toEqual({
      dayNumber: 1,
      date: '2027-12-20',
      title: 'Islamabad to Naran',
      details: expect.any(String),
      meals: ['dinner'],
      overnightPlace: 'Naran',
      travelTime: 'About 7 hours on the road',
      stops: [
        { time: '07:00', label: 'Pickup' },
        { time: '14:00', label: 'Lunch' },
      ],
    });
  });

  it('AC-5 no start date gives null dates', async () => {
    const id = await quotation('ayesha', 'accepted', { travelStartDate: null });
    const row = (await itineraries('ayesha')).find((item) => item.quotationId === id);
    expect(row).toMatchObject({ startDate: null, endDate: null });
    const days = (row?.days ?? []) as Array<{ date: unknown }>;
    expect(days).toHaveLength(3);
    expect(days.every((day) => day.date === null)).toBe(true);
  });

  it('M3-10 AC-8 a trip that starts the night before dates Day 0 on the start date', async () => {
    const dayZero = await createTripDay(prisma, content.tripId, {
      dayNumber: 0,
      title: 'Night bus',
    });
    try {
      const id = await quotation('ayesha', 'accepted', { travelStartDate: '2027-10-28' });
      const row = (await itineraries('ayesha')).find((item) => item.quotationId === id);
      expect(row).toMatchObject({ startDate: '2027-10-28', endDate: '2027-10-31' });
      const days = row?.days as Array<{ dayNumber: number; date: string }>;
      expect(days.map((day) => [day.dayNumber, day.date])).toEqual([
        [0, '2027-10-28'],
        [1, '2027-10-29'],
        [2, '2027-10-30'],
        [3, '2027-10-31'],
      ]);
    } finally {
      await prisma.tripDay.delete({ where: { id: dayZero.id } });
    }
  });

  it('customer allowed, staff 403, guest 401', async () => {
    await agent('sales').get(BASE).expect(403);
    await request(app.getHttpServer()).get(BASE).expect(401);
    await agent('ayesha').get(`${BASE}?pageSize=0`).expect(400);
  });
});
