import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import {
  createLead,
  createTrip,
  createTripDay,
  createTripDayStop,
  createTripInclusion,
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

const ALL_ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];

const PLAN = {
  title: '5-Day Family Tour to Naran',
  departureCity: 'Islamabad',
  adults: 10,
  children: 2,
  startsNightBefore: false,
  days: [
    {
      title: 'Islamabad to Shogran',
      details: 'Drive.\n- Tea stop',
      meals: ['dinner'],
      overnightPlace: 'Shogran',
      travelTime: 'About 7 hours',
    },
    { title: 'Naran', details: '', meals: [], overnightPlace: null, travelTime: null },
  ],
  inclusions: [
    { kind: 'included', text: 'Transport' },
    { kind: 'excluded', text: 'Lunches' },
    { kind: 'included', text: 'Hotels' },
  ],
};
const PLAN_KEYS = Object.keys(PLAN);
const EMPTY_PLAN = {
  title: null,
  departureCity: null,
  adults: null,
  children: null,
  startsNightBefore: false,
  days: [],
  inclusions: [],
};

describe('M9-10 quotation plan (e2e)', () => {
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
    if (app !== undefined) await app.close();
    await prisma.$disconnect();
  });

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) throw new Error(`No signed-in agent for ${role}`);
    return found;
  }

  async function newLead(owner: Role = 'sales'): Promise<string> {
    return (await createLead(prisma, { assignedToId: ids.get(owner) })).id;
  }

  async function post(overrides: Record<string, unknown>, role: Role = 'sales') {
    const body = quotationBody(await newLead(), content, overrides);
    return agent(role).post('/api/v1/admin/quotations').send(body);
  }

  async function draft(overrides: Record<string, unknown> = PLAN): Promise<string> {
    const response = await post(overrides);
    expect(response.status).toBe(201);
    return response.body.id as string;
  }

  const patch = (id: string, body: Record<string, unknown>, role: Role = 'sales') =>
    agent(role).patch(`/api/v1/admin/quotations/${id}`).send(body);

  async function planOf(id: string): Promise<Record<string, unknown>> {
    const { body } = await agent('sales').get(`/api/v1/admin/quotations/${id}`).expect(200);
    return Object.fromEntries(PLAN_KEYS.map((key) => [key, (body as never)[key]]));
  }

  const tripPlan = (tripId: string, role: Role = 'sales') =>
    agent(role).get(`/api/v1/admin/trips/${tripId}/quotation-plan`);

  async function tripWithContent(): Promise<string> {
    const trip = await createTrip(prisma, {
      title: 'Shogran and Naran',
      durationDays: 1,
      departureCities: ['Lahore', 'Islamabad'],
    });
    const night = await createTripDay(prisma, trip.id, {
      dayNumber: 0,
      title: 'Night drive',
      details: '<p>Leave <strong>Lahore</strong> &amp; rest.</p><ul><li><p>Blanket</p></li></ul>',
      meals: ['dinner'],
      travelTime: 'About 7 hours',
    });
    await createTripDayStop(prisma, night.id, { time: '21:30', label: 'Pickup', sortOrder: 0 });
    await createTripDay(prisma, trip.id, { dayNumber: 1, title: 'Naran', details: '<p>Lake</p>' });
    await createTripInclusion(prisma, trip.id, { text: 'Transport', sortOrder: 0 });
    await createTripInclusion(prisma, trip.id, {
      text: 'Lunches',
      kind: 'excluded',
      sortOrder: 1,
    });
    return trip.id;
  }

  it('AC-1 saves a plan and returns it in the same order', async () => {
    const created = await post(PLAN);
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject(PLAN);
    expect(await planOf(created.body.id as string)).toEqual(PLAN);
    expect(await planOf(await draft({}))).toEqual(EMPTY_PLAN);
  });

  it('AC-1 a change replaces what is sent, keeps the rest, and an empty list clears', async () => {
    const id = await draft();
    await patch(id, { notes: 'Hello' }).expect(200);
    expect(await planOf(id)).toEqual(PLAN);

    const days = [PLAN.days[1], PLAN.days[0]];
    const changed = await patch(id, { title: '  New title ', days, adults: 4 }).expect(200);
    expect(changed.body).toMatchObject({ ...PLAN, title: 'New title', days, adults: 4 });

    // Day 0 is a choice about the saved days; it stays when new days are sent.
    await patch(id, { startsNightBefore: true }).expect(200);
    expect(await planOf(id)).toMatchObject({ startsNightBefore: true, days });
    await patch(id, { days: PLAN.days }).expect(200);
    expect(await planOf(id)).toMatchObject({ startsNightBefore: true, days: PLAN.days });

    // Together with new lines, which are priced again.
    const items = [{ kind: 'extra', description: 'Guide', quantity: 1, unitPrice: 9_000 }];
    await patch(id, { items, inclusions: [PLAN.inclusions[1]] }).expect(200);
    expect((await planOf(id)).inclusions).toEqual([PLAN.inclusions[1]]);

    const cleared = { title: null, departureCity: '', adults: null, children: null };
    await patch(id, { ...cleared, days: [], inclusions: [] }).expect(200);
    expect(await planOf(id)).toEqual(EMPTY_PLAN);
  });

  it('AC-1 refuses a field that breaks its rule, and saves nothing', async () => {
    const id = await draft();
    const day = PLAN.days[1];
    const line = { kind: 'included', text: 'A' };
    const bad: Array<Record<string, unknown>> = [
      { title: 'x'.repeat(121) },
      { departureCity: 'x'.repeat(81) },
      { adults: 0 },
      { adults: 1_001 },
      { adults: 2.5 },
      { children: -1 },
      { children: 1_001 },
      { startsNightBefore: 'yes' },
      { days: null },
      { days: Array.from({ length: 32 }, () => day) },
      { days: [{ ...day, title: ' ' }] },
      { days: [{ ...day, title: 'x'.repeat(121) }] },
      { days: [{ ...day, details: 'x'.repeat(8_001) }] },
      { days: [{ ...day, meals: ['snack'] }] },
      { days: [{ ...day, overnightPlace: 'x'.repeat(81) }] },
      { days: [{ ...day, travelTime: 'x'.repeat(81) }] },
      { inclusions: Array.from({ length: 41 }, () => line) },
      { inclusions: [{ ...line, text: '' }] },
      { inclusions: [{ ...line, text: 'x'.repeat(201) }] },
      { inclusions: [{ ...line, kind: 'maybe' }] },
    ];
    for (const body of bad) {
      const response = await patch(id, body);
      const seen = { field: Object.keys(body)[0], status: response.status };
      expect(seen).toEqual({ field: Object.keys(body)[0], status: 400 });
      expect(response.body.message).toBe('Validation failed');
    }
    expect(await planOf(id)).toEqual(PLAN);
    expect((await post({ adults: 0 })).status).toBe(400);
  });

  it('M9-12 AC-5 saves the largest plan, when changing and when creating', async () => {
    // Urdu letters take two bytes each, so this is about 500 KB.
    const largest = {
      days: Array.from({ length: 31 }, () => ({ ...PLAN.days[1], details: 'ک'.repeat(8_000) })),
      inclusions: Array.from({ length: 40 }, () => ({ kind: 'included', text: 'x'.repeat(200) })),
    };
    const id = await draft();
    await patch(id, largest).expect(200);
    expect(await planOf(id)).toMatchObject(largest);
    expect(await planOf(await draft(largest))).toMatchObject(largest);
  });

  it('M9-12 AC-6 a request that is too large answers 413 and saves nothing', async () => {
    const tooLarge = { statusCode: 413, message: 'Request is too large', errors: [] };
    const id = await draft();
    const overQuotationLimit = { notes: 'x'.repeat(1024 * 1024) };
    expect((await patch(id, overQuotationLimit).expect(413)).body).toEqual(tooLarge);
    expect((await post(overQuotationLimit)).body).toEqual(tooLarge);
    expect(await planOf(id)).toEqual(PLAN);

    // Every other route keeps 100 KB, also one whose address starts the same.
    const over100Kb = { message: 'x'.repeat(100 * 1024) };
    const server = app.getHttpServer();
    for (const path of ['public/contact', 'admin/leads', 'admin/quotations-other']) {
      const refused = await request(server).post(`/api/v1/${path}`).send(over100Kb);
      expect({ path, body: refused.body }).toEqual({ path, body: tooLarge });
    }
  });

  it('AC-1 a sent quotation refuses a new plan', async () => {
    const id = await draft();
    await agent('sales')
      .patch(`/api/v1/admin/quotations/${id}/status`)
      .send({ status: 'sent' })
      .expect(200);
    const refused = await patch(id, { title: 'Later' }).expect(409);
    expect(refused.body.message).toBe('Only a draft quotation can be changed');
    expect(await planOf(id)).toEqual(PLAN);
  });

  it('AC-2 a trip as a plan: plain text, stops as bullets, nothing saved', async () => {
    const tripId = await tripWithContent();
    const before = await prisma.quotation.count();
    const response = await tripPlan(tripId).expect(200);
    expect(response.body).toEqual({
      title: 'Shogran and Naran',
      departureCity: 'Lahore',
      startsNightBefore: true,
      days: [
        {
          title: 'Night drive',
          details: 'Leave Lahore & rest.\n- Blanket\n- 9:30 PM: Pickup',
          meals: ['dinner'],
          overnightPlace: null,
          travelTime: 'About 7 hours',
        },
        { title: 'Naran', details: 'Lake', meals: [], overnightPlace: null, travelTime: null },
      ],
      inclusions: [
        { kind: 'included', text: 'Transport' },
        { kind: 'excluded', text: 'Lunches' },
      ],
    });
    expect(await prisma.quotation.count()).toBe(before);
    // What the copy answers can be saved as it is.
    expect(await planOf(await draft(response.body as Record<string, unknown>))).toMatchObject(
      response.body as object,
    );
  });

  it('AC-2 a missing or archived trip is 404, a mistyped id too', async () => {
    const archived = await createTrip(prisma, { deletedAt: new Date() });
    for (const id of [archived.id, '00000000-0000-4000-8000-000000000000']) {
      expect((await tripPlan(id).expect(404)).body.message).toBe('Trip not found');
    }
    await tripPlan('not-a-uuid').expect(404);
  });

  it('AC-3 the plan stays when the trip changes, and a duplicate copies it', async () => {
    const tripId = await tripWithContent();
    const plan = (await tripPlan(tripId).expect(200)).body as Record<string, unknown>;
    const id = await draft({ ...plan, adults: 3 });
    await prisma.tripDay.deleteMany({ where: { tripId } });
    await prisma.trip.update({
      where: { id: tripId },
      data: { title: 'Renamed', deletedAt: new Date() },
    });
    expect(await planOf(id)).toMatchObject(plan);

    const copy = await agent('sales').post(`/api/v1/admin/quotations/${id}/duplicate`).expect(201);
    expect(copy.body).toMatchObject({ ...plan, adults: 3, children: null });
    await patch(copy.body.id as string, { days: [] }).expect(200);
    expect(await planOf(id)).toMatchObject(plan);
  });

  it('each role allowed or forbidden to write a plan or copy a trip', async () => {
    const tripId = await tripWithContent();
    const id = await draft();
    const write = { super_admin: 200, admin: 200, sales: 200 } as Partial<Record<Role, number>>;
    for (const role of ALL_ROLES) {
      const expected = write[role] ?? 403;
      const copied = await tripPlan(tripId, role);
      const changed = await patch(id, { title: `By ${role}` }, role);
      const statuses = { role, copy: copied.status, change: changed.status };
      expect(statuses).toEqual({ role, copy: expected, change: expected });
    }
    const server = app.getHttpServer();
    await request(server).get(`/api/v1/admin/trips/${tripId}/quotation-plan`).expect(401);
    await request(server).patch(`/api/v1/admin/quotations/${id}`).send({}).expect(401);

    // Another person's lead: sales gets "not found".
    const theirs = await agent('admin')
      .post('/api/v1/admin/quotations')
      .send(quotationBody(await newLead('admin'), content, PLAN))
      .expect(201);
    await patch(theirs.body.id as string, { title: 'Mine' }).expect(404);
  });
});
