import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { createTrip } from './factories/public-content.factory.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

type Prisma = ReturnType<typeof createTestPrismaClient>;
type Who = 'ayesha' | 'bilal' | 'chris' | 'busy' | 'sales';

const BASE = '/api/v1/me/reviews';
const TEXT = 'A wonderful trip with a caring team, highly recommended.';
const SHAPE_KEYS = [
  'id',
  'rating',
  'text',
  'travelMonth',
  'trip',
  'status',
  'rejectionReason',
  'travelledWithUs',
  'createdAt',
  'publishedAt',
].sort();

describe('M5-07 customer reviews (e2e)', () => {
  let app: INestApplication;
  let prisma: Prisma;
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
      ['chris', 'customer'],
      ['busy', 'customer'],
      ['sales', 'sales'],
    ];
    for (const [who, role] of roles) {
      const signed = await signInAs(app, role);
      agents.set(who, signed);
      const session = await signed.get('/api/auth/get-session').expect(200);
      ids.set(who, session.body.user.id as string);
    }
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

  async function tripId(overrides: Record<string, unknown> = {}): Promise<string> {
    return (await createTrip(prisma, overrides)).id;
  }

  function post(who: Who, body: Record<string, unknown>) {
    return agent(who).post(BASE).send(body);
  }

  it('AC-1 posts a pending review', async () => {
    const trip = await tripId({ title: 'Hunza Explorer' });
    const response = await post('ayesha', {
      rating: 5,
      text: `  ${TEXT}  `,
      tripId: trip,
      travelMonth: '2026-08',
    }).expect(201);
    expect(Object.keys(response.body as object).sort()).toEqual(SHAPE_KEYS);
    expect(response.body).toMatchObject({
      rating: 5,
      text: TEXT,
      travelMonth: '2026-08',
      trip: { id: trip, title: 'Hunza Explorer' },
      status: 'pending',
      rejectionReason: null,
      travelledWithUs: false,
      publishedAt: null,
    });
    const row = await prisma.review.findUniqueOrThrow({ where: { id: response.body.id } });
    expect(row.userId).toBe(ids.get('ayesha'));
  });

  it('AC-1 field rules', async () => {
    await post('bilal', { rating: 0, text: TEXT }).expect(400);
    await post('bilal', { rating: 6, text: TEXT }).expect(400);
    await post('bilal', { rating: 4.5, text: TEXT }).expect(400);
    const short = await post('bilal', { rating: 4, text: '   too short text   ' }).expect(400);
    expect(short.body.errors[0].field).toBe('text');
    await post('bilal', { rating: 4, text: 'x'.repeat(1001) }).expect(400);
    await post('bilal', { rating: 4, text: TEXT, travelMonth: '2026-13' }).expect(400);
  });

  it('AC-2 unpublished trip 404', async () => {
    const hidden = await tripId({ isPublished: false });
    const response = await post('bilal', { rating: 4, text: TEXT, tripId: hidden }).expect(404);
    expect(response.body.message).toBe('Trip not found');
  });

  it('AC-3 second review of a trip or general 409', async () => {
    const trip = await tripId();
    await post('bilal', { rating: 4, text: TEXT, tripId: trip }).expect(201);
    const again = await post('bilal', { rating: 3, text: TEXT, tripId: trip }).expect(409);
    expect(again.body.message).toBe('You have already reviewed this trip');

    await post('bilal', { rating: 5, text: TEXT }).expect(201);
    const general = await post('bilal', { rating: 5, text: TEXT }).expect(409);
    expect(general.body.message).toBe('You have already posted a general review');
  });

  it("AC-4 two customers never see each other's", async () => {
    const trip = await tripId();
    const mine = await post('ayesha', { rating: 4, text: TEXT, tripId: trip }).expect(201);
    await prisma.review.update({
      where: { id: mine.body.id },
      data: { status: 'rejected', rejectionReason: 'Please remove the phone number' },
    });
    const theirs = await post('bilal', { rating: 4, text: TEXT, tripId: trip }).expect(201);

    const list = await agent('ayesha').get(`${BASE}?pageSize=50`).expect(200);
    const rows = list.body.data as Array<{ id: string; rejectionReason: string | null }>;
    expect(rows.map((row) => row.id)).not.toContain(theirs.body.id);
    expect(rows[0]).toMatchObject({
      id: mine.body.id,
      rejectionReason: 'Please remove the phone number',
    });
    expect(list.body.meta).toMatchObject({ page: 1, pageSize: 50 });
  });

  it('AC-5 edits pending or rejected, now pending', async () => {
    const trip = await tripId();
    const created = await post('ayesha', { rating: 3, text: TEXT, tripId: trip }).expect(201);
    const edited = await agent('ayesha')
      .patch(`${BASE}/${created.body.id}`)
      .send({ rating: 4, travelMonth: '2026-07', tripId: await tripId() })
      .expect(200);
    expect(edited.body).toMatchObject({ rating: 4, travelMonth: '2026-07', status: 'pending' });
    expect(edited.body.trip.id).toBe(trip);

    await prisma.review.update({
      where: { id: created.body.id },
      data: { status: 'rejected', rejectionReason: 'Please remove the phone number' },
    });
    const resent = await agent('ayesha')
      .patch(`${BASE}/${created.body.id}`)
      .send({ text: `${TEXT} Edited.` })
      .expect(200);
    expect(resent.body).toMatchObject({ status: 'pending', rejectionReason: null });
    await agent('ayesha').patch(`${BASE}/${created.body.id}`).send({}).expect(400);
  });

  it('AC-6 deletes, may post again', async () => {
    const trip = await tripId();
    const created = await post('chris', { rating: 2, text: TEXT, tripId: trip }).expect(201);
    await agent('chris').delete(`${BASE}/${created.body.id}`).expect(204);
    const row = await prisma.review.findUniqueOrThrow({ where: { id: created.body.id } });
    expect(row.deletedAt).not.toBeNull();
    await post('chris', { rating: 4, text: TEXT, tripId: trip }).expect(201);
  });

  it("AC-7 published 409, other's 404", async () => {
    const trip = await tripId();
    const created = await post('ayesha', { rating: 5, text: TEXT, tripId: trip }).expect(201);
    await prisma.review.update({ where: { id: created.body.id }, data: { status: 'published' } });
    const edit = await agent('ayesha')
      .patch(`${BASE}/${created.body.id}`)
      .send({ rating: 1 })
      .expect(409);
    expect(edit.body.message).toBe('Published reviews cannot be changed');
    await agent('ayesha').delete(`${BASE}/${created.body.id}`).expect(409);

    const theirs = await post('bilal', { rating: 5, text: TEXT, tripId: trip }).expect(201);
    const other = await agent('ayesha')
      .patch(`${BASE}/${theirs.body.id}`)
      .send({ rating: 1 })
      .expect(404);
    expect(other.body.message).toBe('Review not found');
    await agent('ayesha').delete(`${BASE}/${theirs.body.id}`).expect(404);
  });

  it('AC-8 sixth review in a day 429', async () => {
    for (let index = 0; index < 5; index += 1) {
      await post('busy', { rating: 5, text: TEXT, tripId: await tripId() }).expect(201);
    }
    await post('busy', { rating: 5, text: TEXT, tripId: await tripId() }).expect(429);
  });

  it('customer allowed, staff 403, guest 401', async () => {
    await agent('sales').get(BASE).expect(403);
    await post('sales', { rating: 5, text: TEXT }).expect(403);
    await request(app.getHttpServer()).get(BASE).expect(401);
    await agent('ayesha').patch(`${BASE}/not-a-uuid`).send({ rating: 3 }).expect(400);
  });
});
