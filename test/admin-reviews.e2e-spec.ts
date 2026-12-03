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

const ADMIN = '/api/v1/admin/reviews';
const TEXT = 'A wonderful trip with a caring team, highly recommended.';
const ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];

describe('M5-08 review moderation (e2e)', () => {
  let app: INestApplication;
  let prisma: Prisma;
  const agents = new Map<Role, SignedInAgent>();
  const ids = new Map<Role, string>();

  beforeAll(async () => {
    prisma = createTestPrismaClient();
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

  /** A review row straight in the database (the customer route is M5-07's). */
  async function review(overrides: Record<string, unknown> = {}): Promise<string> {
    const trip = await createTrip(prisma);
    const row = await prisma.review.create({
      data: {
        userId: ids.get('customer') as string,
        tripId: trip.id,
        rating: 5,
        text: TEXT,
        ...overrides,
      },
    });
    return row.id;
  }

  function moderate(id: string, body: Record<string, unknown>, role: Role = 'sales') {
    return agent(role).patch(`${ADMIN}/${id}`).send(body);
  }

  it('AC-1 status, trip and featured filters', async () => {
    const pending = await review();
    const published = await review({
      status: 'published',
      publishedAt: new Date(),
      isFeatured: true,
    });
    const trip = await createTrip(prisma);
    const onTrip = await review({ tripId: trip.id });

    const pendingList = await agent('operations')
      .get(`${ADMIN}?status=pending&pageSize=50`)
      .expect(200);
    const pendingIds = (pendingList.body.data as Array<{ id: string }>).map((row) => row.id);
    expect(pendingIds).toContain(pending);
    expect(pendingIds).not.toContain(published);
    expect(pendingIds[0]).toBe(onTrip);

    const notPending = await agent('admin')
      .get(`${ADMIN}?status=pending&statusMode=exclude&pageSize=50`)
      .expect(200);
    expect((notPending.body.data as Array<{ id: string }>).map((row) => row.id)).toEqual([
      published,
    ]);

    const featured = await agent('admin').get(`${ADMIN}?featured=true`).expect(200);
    expect((featured.body.data as Array<{ id: string }>).map((row) => row.id)).toEqual([published]);

    const byTrip = await agent('admin').get(`${ADMIN}?tripId=${trip.id}`).expect(200);
    expect(byTrip.body.data).toHaveLength(1);
    expect(byTrip.body.data[0]).toMatchObject({
      id: onTrip,
      customer: { id: ids.get('customer') },
      moderatedBy: null,
    });
    expect(Object.keys(byTrip.body.data[0].customer as object).sort()).toEqual(
      ['email', 'id', 'image', 'name'].sort(),
    );
  });

  it('AC-2 publish makes it public', async () => {
    const id = await review();
    const response = await moderate(id, { status: 'published' }).expect(200);
    expect(response.body).toMatchObject({
      status: 'published',
      moderatedBy: { id: ids.get('sales') },
    });
    expect(typeof response.body.publishedAt).toBe('string');
    const list = await request(app.getHttpServer())
      .get('/api/v1/public/reviews?pageSize=50')
      .expect(200);
    expect((list.body.data as Array<{ id: string }>).map((row) => row.id)).toContain(id);
  });

  it('AC-3 reject needs a reason, unfeatures', async () => {
    const id = await review({ status: 'published', publishedAt: new Date(), isFeatured: true });
    await moderate(id, { status: 'rejected' }).expect(400);
    const response = await moderate(id, {
      status: 'rejected',
      rejectionReason: 'Please remove the phone number',
    }).expect(200);
    expect(response.body).toMatchObject({
      status: 'rejected',
      isFeatured: false,
      rejectionReason: 'Please remove the phone number',
    });
    const mine = await agent('customer').get('/api/v1/me/reviews?pageSize=50').expect(200);
    const seen = (mine.body.data as Array<{ id: string; rejectionReason: string }>).find(
      (row) => row.id === id,
    );
    expect(seen?.rejectionReason).toBe('Please remove the phone number');
  });

  it('AC-4 feature only a published review', async () => {
    const pending = await review();
    const refused = await moderate(pending, { isFeatured: true }).expect(409);
    expect(refused.body.message).toBe('Only published reviews can be featured');
    await moderate(pending, { status: 'published', isFeatured: true }).expect(200);
    await moderate(pending, { isFeatured: false }).expect(200);
    await moderate(pending, {}).expect(400);
    const missing = await moderate('00000000-0000-4000-8000-000000000000', {
      status: 'published',
    }).expect(404);
    expect(missing.body.message).toBe('Review not found');
  });

  it('each role allowed or forbidden', async () => {
    for (const role of ['super_admin', 'admin', 'sales', 'operations'] as const) {
      await agent(role).get(ADMIN).expect(200);
    }
    for (const role of ['accounts', 'customer'] as const) {
      await agent(role).get(ADMIN).expect(403);
    }
    const id = await review();
    for (const role of ['operations', 'accounts', 'customer'] as const) {
      await moderate(id, { status: 'published' }, role).expect(403);
    }
    for (const role of ['super_admin', 'admin'] as const) {
      await moderate(await review(), { status: 'published' }, role).expect(200);
    }
    await request(app.getHttpServer()).get(ADMIN).expect(401);
  });
});
