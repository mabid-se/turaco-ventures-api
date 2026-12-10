import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { createLead, createTrip } from './factories/public-content.factory.js';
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
type Who = 'admin' | 'sales' | 'hina' | 'bilal';

const LIST = '/api/v1/admin/quotations';

describe('M5-09 customer filter on the staff quotations list (e2e)', () => {
  let app: INestApplication;
  let prisma: Prisma;
  let content: PricedContent;
  let tripId: string;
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
      ['admin', 'admin'],
      ['sales', 'sales'],
      ['hina', 'customer'],
      ['bilal', 'customer'],
    ];
    for (const [who, role] of roles) {
      const signed = await signInAs(app, role);
      agents.set(who, signed);
      const session = await signed.get('/api/auth/get-session').expect(200);
      ids.set(who, session.body.user.id as string);
    }
    content = await createPricedContent(prisma);
    tripId = (await createTrip(prisma, { title: 'Skardu Valley' })).id;
  });

  afterAll(async () => {
    if (app !== undefined) {
      await app.close();
    }
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.bookingRequest.deleteMany({});
    await prisma.quotation.deleteMany({});
  });

  function agent(who: Who): SignedInAgent {
    const found = agents.get(who);
    if (found === undefined) {
      throw new Error(`No signed-in agent for ${who}`);
    }
    return found;
  }

  /** A quotation on a new lead of `owner` (no account when undefined). */
  async function quotation(
    owner: Who | undefined,
    lead: { assignedToId?: string; name?: string } = {},
  ): Promise<{ id: string; number: string }> {
    const created = await createLead(prisma, {
      ...lead,
      userId: owner === undefined ? undefined : ids.get(owner),
    });
    const response = await agent('admin')
      .post(LIST)
      .send(quotationBody(created.id, content))
      .expect(201);
    return { id: response.body.id as string, number: response.body.number as string };
  }

  async function listNumbers(who: Who, query: Record<string, unknown>): Promise<string[]> {
    const response = await agent(who).get(LIST).query(query).expect(200);
    return (response.body.data as Array<{ number: string }>).map((row) => row.number);
  }

  it("AC-1 lists only that customer's quotations", async () => {
    const first = await quotation('hina');
    await quotation('bilal');
    await quotation(undefined);
    const second = await quotation('hina');

    const response = await agent('admin')
      .get(LIST)
      .query({ customerId: ids.get('hina') })
      .expect(200);
    expect(response.body.data.map((row: { number: string }) => row.number)).toEqual([
      second.number,
      first.number,
    ]);
    expect(response.body.meta).toEqual({ page: 1, pageSize: 20, total: 2 });
  });

  it('AC-2 every listed quotation can be linked', async () => {
    await quotation('hina');
    await quotation('hina');
    const bilals = await quotation('bilal');
    const booking = await agent('hina')
      .post('/api/v1/me/booking-requests')
      .send({ tripId, travelStartDate: pakistanDayPlus(20), people: 2 })
      .expect(201);
    const bookingUrl = `/api/v1/admin/booking-requests/${booking.body.id}`;

    const listed = await agent('admin')
      .get(LIST)
      .query({ customerId: ids.get('hina') })
      .expect(200);
    expect(listed.body.data).toHaveLength(2);
    for (const row of listed.body.data as Array<{ id: string }>) {
      await agent('admin').patch(bookingUrl).send({ quotationId: row.id }).expect(200);
    }
    await agent('admin').patch(bookingUrl).send({ quotationId: bilals.id }).expect(422);
  });

  it('AC-3 combines with q and status', async () => {
    const sent = await quotation('hina');
    const draft = await quotation('hina');
    await quotation('bilal');
    await prisma.quotation.update({ where: { id: sent.id }, data: { status: 'sent' } });
    const customerId = ids.get('hina');

    expect(await listNumbers('admin', { customerId, q: sent.number.slice(-4) })).toEqual([
      sent.number,
    ]);
    expect(await listNumbers('admin', { customerId, status: 'draft' })).toEqual([draft.number]);
  });

  it("AC-4 sales sees only their leads'", async () => {
    const own = await quotation('hina', { assignedToId: ids.get('sales') });
    await quotation('hina');
    await quotation('bilal', { assignedToId: ids.get('sales') });

    expect(await listNumbers('sales', { customerId: ids.get('hina') })).toEqual([own.number]);
  });

  it('AC-5 no match is an empty list', async () => {
    await quotation('hina');

    for (const customerId of [ids.get('bilal'), randomUUID()]) {
      const response = await agent('admin').get(LIST).query({ customerId }).expect(200);
      expect(response.body.data).toEqual([]);
      expect(response.body.meta.total).toBe(0);
    }
  });

  it('AC-6 archived quotation hidden', async () => {
    const kept = await quotation('hina');
    const archived = await quotation('hina');
    await quotation('bilal');
    await prisma.quotation.update({ where: { id: archived.id }, data: { deletedAt: new Date() } });

    expect(await listNumbers('admin', { customerId: ids.get('hina') })).toEqual([kept.number]);
  });

  it('AC-7 non-UUID customerId is 400', async () => {
    const response = await agent('admin').get(LIST).query({ customerId: 'abc' }).expect(400);
    expect(response.body.message).toEqual(expect.any(String));
  });
});
