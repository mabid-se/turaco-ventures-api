import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { createLead, createTrip, createVehicle } from './factories/public-content.factory.js';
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
type Who = Role | 'bilal';

const ADMIN = '/api/v1/admin/booking-requests';
const ME = '/api/v1/me/booking-requests';
const STAFF: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts'];

describe('M5-05 staff booking requests (e2e)', () => {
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
      ...STAFF.map((role): [Who, Role] => [role, role]),
      ['customer', 'customer'],
      ['bilal', 'customer'],
    ];
    for (const [who, role] of roles) {
      const signed = await signInAs(app, role, {
        name: who === 'customer' ? 'Ayesha Khan' : undefined,
      });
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

  function agent(who: Who): SignedInAgent {
    const found = agents.get(who);
    if (found === undefined) {
      throw new Error(`No signed-in agent for ${who}`);
    }
    return found;
  }

  let dayOffset = 10;
  async function customerRequest(who: Who = 'customer', item: Record<string, unknown> = {}) {
    dayOffset += 1;
    const response = await agent(who)
      .post(ME)
      .send({ tripId, travelStartDate: pakistanDayPlus(dayOffset), people: 2, ...item })
      .expect(201);
    return response.body.id as string;
  }

  function change(id: string, body: Record<string, unknown>, who: Who = 'sales') {
    return agent(who).patch(`${ADMIN}/${id}`).send(body);
  }

  /** A quotation of the customer, on a lead assigned to the sales user. */
  async function quotationOf(who: Who, status: 'draft' | 'sent' = 'sent'): Promise<string> {
    const lead = await createLead(prisma, { assignedToId: ids.get('sales'), userId: ids.get(who) });
    const created = await agent('sales')
      .post('/api/v1/admin/quotations')
      .send(quotationBody(lead.id, content))
      .expect(201);
    if (status === 'sent') {
      await agent('sales')
        .patch(`/api/v1/admin/quotations/${created.body.id}/status`)
        .send({ status: 'sent' })
        .expect(200);
    }
    return created.body.id as string;
  }

  it('AC-1 new request is the first row', async () => {
    const id = await customerRequest();
    const response = await agent('operations').get(ADMIN).expect(200);
    expect(response.body.data[0]).toMatchObject({ id, status: 'pending' });
    expect(response.body.meta).toMatchObject({ page: 1, pageSize: 20 });
  });

  it('AC-2 status, kind and q filters', async () => {
    const pending = await customerRequest('bilal');
    const vehicle = await createVehicle(prisma);
    const vehicleRequest = await customerRequest('bilal', {
      tripId: undefined,
      vehicleId: vehicle.id,
    });
    const cancelled = await customerRequest('bilal');
    await change(cancelled, { status: 'cancelled', cancelReason: 'Dates not available' }).expect(
      200,
    );

    const onlyCancelled = await agent('admin')
      .get(`${ADMIN}?status=cancelled&pageSize=50`)
      .expect(200);
    const cancelledIds = (onlyCancelled.body.data as Array<{ id: string }>).map((row) => row.id);
    expect(cancelledIds).toContain(cancelled);
    expect(cancelledIds).not.toContain(pending);

    const notCancelled = await agent('admin')
      .get(`${ADMIN}?status=cancelled&statusMode=exclude&pageSize=50`)
      .expect(200);
    const notIds = (notCancelled.body.data as Array<{ id: string }>).map((row) => row.id);
    expect(notIds).toContain(pending);
    expect(notIds).not.toContain(cancelled);

    const vehicles = await agent('admin').get(`${ADMIN}?kind=vehicle&pageSize=50`).expect(200);
    expect((vehicles.body.data as Array<{ id: string }>).map((row) => row.id)).toEqual([
      vehicleRequest,
    ]);

    const bilalEmail = (await prisma.user.findUniqueOrThrow({ where: { id: ids.get('bilal') } }))
      .email;
    const byEmail = await agent('admin')
      .get(`${ADMIN}?q=${encodeURIComponent(bilalEmail)}&pageSize=50`)
      .expect(200);
    expect(byEmail.body.meta.total).toBe(3);

    const byName = await agent('admin').get(`${ADMIN}?q=ayesha&pageSize=50`).expect(200);
    expect(
      (byName.body.data as Array<{ customer: { id: string } }>).every(
        (row) => row.customer.id === ids.get('customer'),
      ),
    ).toBe(true);
    await agent('admin').get(`${ADMIN}?status=done`).expect(400);
  });

  it('AC-3 row and detail have the customer', async () => {
    const id = await customerRequest();
    const detail = await agent('accounts').get(`${ADMIN}/${id}`).expect(200);
    expect(detail.body).toMatchObject({
      id,
      kind: 'trip',
      customer: { id: ids.get('customer'), name: 'Ayesha Khan' },
      updatedBy: null,
    });
    expect(Object.keys(detail.body.customer as object).sort()).toEqual(
      ['email', 'id', 'image', 'name', 'phone'].sort(),
    );
    expect(typeof detail.body.updatedAt).toBe('string');
    await agent('accounts').get(`${ADMIN}/00000000-0000-4000-8000-000000000000`).expect(404);
  });

  it('AC-4 confirms pending, cancelled 409', async () => {
    const id = await customerRequest();
    const confirmed = await change(id, { status: 'confirmed' }).expect(200);
    expect(confirmed.body.status).toBe('confirmed');

    const again = await change(id, { status: 'confirmed' }).expect(409);
    expect(again.body.message).toBe('This request is already confirmed');

    const cancelled = await customerRequest();
    await agent('customer').patch(`${ME}/${cancelled}/cancel`).expect(200);
    const late = await change(cancelled, { status: 'confirmed' }).expect(409);
    expect(late.body.message).toBe('This request is already cancelled');
  });

  it('AC-5 cancel needs a reason; customer sees it', async () => {
    const id = await customerRequest();
    await change(id, { status: 'cancelled' }).expect(400);
    await change(id, { status: 'cancelled', cancelReason: 'no' }).expect(400);
    await change(id, { status: 'cancelled', cancelReason: 'x'.repeat(301) }).expect(400);

    await change(id, { status: 'confirmed' }).expect(200);
    await change(id, { status: 'cancelled', cancelReason: '  Hotel is fully booked  ' }).expect(
      200,
    );
    const seen = await agent('customer').get(`${ME}/${id}`).expect(200);
    expect(seen.body).toMatchObject({ status: 'cancelled', cancelReason: 'Hotel is fully booked' });
    expect(typeof seen.body.cancelledAt).toBe('string');
  });

  it("AC-6 links own customer's quotation only", async () => {
    const id = await customerRequest();
    const quotationId = await quotationOf('customer');
    const linked = await change(id, { quotationId }).expect(200);
    expect(linked.body.quotation.id).toBe(quotationId);
    const seen = await agent('customer').get(`${ME}/${id}`).expect(200);
    expect(seen.body.quotation.id).toBe(quotationId);

    await change(id, { quotationId: null }).expect(200);
    const cleared = await agent('admin').get(`${ADMIN}/${id}`).expect(200);
    expect(cleared.body.quotation).toBeNull();

    const bilalQuotation = await quotationOf('bilal');
    const refused = await change(id, { quotationId: bilalQuotation }).expect(422);
    expect(refused.body.message).toBe('This quotation belongs to another customer');

    // A draft is linked for staff but hidden from the customer until it is sent.
    const draft = await quotationOf('customer', 'draft');
    await change(id, { quotationId: draft }).expect(200);
    const hidden = await agent('customer').get(`${ME}/${id}`).expect(200);
    expect(hidden.body.quotation).toBeNull();

    // Sales only reach the quotations of their own leads.
    const otherLead = await createLead(prisma, { userId: ids.get('customer') });
    const adminQuote = await agent('admin')
      .post('/api/v1/admin/quotations')
      .send(quotationBody(otherLead.id, content))
      .expect(201);
    const notTheirs = await change(id, { quotationId: adminQuote.body.id }).expect(404);
    expect(notTheirs.body.message).toBe('Quotation not found');
    await change(id, {}).expect(400);
  });

  it('AC-7 records who changed it', async () => {
    const id = await customerRequest();
    const response = await change(id, { status: 'confirmed' }, 'operations').expect(200);
    expect(response.body.updatedBy).toMatchObject({ id: ids.get('operations') });
  });

  it('each role allowed or forbidden', async () => {
    const id = await customerRequest();
    for (const role of STAFF) {
      await agent(role).get(ADMIN).expect(200);
      await agent(role).get(`${ADMIN}/${id}`).expect(200);
    }
    await change(id, { status: 'confirmed' }, 'accounts').expect(403);
    await agent('customer').get(ADMIN).expect(403);
    await change(id, { status: 'confirmed' }, 'customer').expect(403);
    await request(app.getHttpServer()).get(ADMIN).expect(401);
    for (const role of ['super_admin', 'admin', 'sales', 'operations'] as const) {
      // Bilal sends these, so Ayesha stays under the daily limit of 10.
      const fresh = await customerRequest('bilal');
      await change(fresh, { status: 'confirmed' }, role).expect(200);
    }
  });
});
