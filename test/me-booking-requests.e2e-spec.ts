import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import {
  createDestination,
  createHotel,
  createTrip,
  createTripImage,
  createVehicle,
} from './factories/public-content.factory.js';
import { pakistanDayPlus } from './factories/quotation.factory.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

type Prisma = ReturnType<typeof createTestPrismaClient>;
type Who = 'ayesha' | 'bilal' | 'busy' | 'sales';

const BASE = '/api/v1/me/booking-requests';
const SHAPE_KEYS = [
  'id',
  'number',
  'status',
  'kind',
  'item',
  'travelStartDate',
  'travelEndDate',
  'people',
  'notes',
  'cancelReason',
  'quotation',
  'createdAt',
  'cancelledAt',
].sort();

describe('M5-04 customer booking requests (e2e)', () => {
  let app: INestApplication;
  let prisma: Prisma;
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
      ['ayesha', 'customer'],
      ['bilal', 'customer'],
      ['busy', 'customer'],
      ['sales', 'sales'],
    ];
    for (const [who, role] of roles) {
      const signed = await signInAs(app, role);
      agents.set(who, signed);
      const session = await signed.get('/api/auth/get-session').expect(200);
      ids.set(who, session.body.user.id as string);
    }
    const trip = await createTrip(prisma, { title: 'Hunza Explorer' });
    await createTripImage(prisma, trip.id, 'https://cdn.example.com/hunza.jpg');
    tripId = trip.id;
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
  function body(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    dayOffset += 1;
    return { tripId, travelStartDate: pakistanDayPlus(dayOffset), people: 2, ...overrides };
  }

  function create(who: Who, payload: Record<string, unknown>) {
    return agent(who).post(BASE).send(payload);
  }

  it('AC-1 creates a pending request for a trip', async () => {
    const start = pakistanDayPlus(30);
    const response = await create(
      'ayesha',
      body({
        travelStartDate: start,
        travelEndDate: pakistanDayPlus(34),
        notes: '  Two rooms please  ',
        userId: ids.get('bilal'),
      }),
    ).expect(201);

    expect(Object.keys(response.body as object).sort()).toEqual(SHAPE_KEYS);
    expect(response.body).toMatchObject({
      status: 'pending',
      kind: 'trip',
      item: {
        id: tripId,
        name: 'Hunza Explorer',
        coverImageUrl: 'https://cdn.example.com/hunza.jpg',
      },
      travelStartDate: start,
      people: 2,
      notes: 'Two rooms please',
      cancelReason: null,
      quotation: null,
      cancelledAt: null,
    });
    const row = await prisma.bookingRequest.findUniqueOrThrow({ where: { id: response.body.id } });
    expect(row.userId).toBe(ids.get('ayesha'));
  });

  it('AC-1 hotel and vehicle requests', async () => {
    const destination = await createDestination(prisma);
    const hotel = await createHotel(prisma, destination.id);
    const vehicle = await createVehicle(prisma);
    const forHotel = await create('ayesha', body({ tripId: undefined, hotelId: hotel.id }));
    expect(forHotel.status).toBe(201);
    expect(forHotel.body).toMatchObject({
      kind: 'hotel',
      item: { id: hotel.id, slug: hotel.slug },
    });
    const forVehicle = await create('ayesha', body({ tripId: undefined, vehicleId: vehicle.id }));
    expect(forVehicle.status).toBe(201);
    expect(forVehicle.body).toMatchObject({
      kind: 'vehicle',
      item: { id: vehicle.id, slug: vehicle.slug },
    });
  });

  it('AC-2 exactly one item', async () => {
    const none = await create('ayesha', body({ tripId: undefined })).expect(400);
    expect(none.body.message).toBe('Choose one trip, hotel or vehicle');
    const vehicle = await createVehicle(prisma);
    await create('ayesha', body({ vehicleId: vehicle.id })).expect(400);
  });

  it('AC-3 unpublished or unknown item 404', async () => {
    const hidden = await createTrip(prisma, { isPublished: false });
    const response = await create('ayesha', body({ tripId: hidden.id })).expect(404);
    expect(response.body.message).toBe('Trip not found');
    const archived = await createTrip(prisma, { deletedAt: new Date() });
    await create('ayesha', body({ tripId: archived.id })).expect(404);
    const hotel = await create('ayesha', body({ tripId: undefined, hotelId: tripId }));
    expect(hotel.status).toBe(404);
    expect(hotel.body.message).toBe('Hotel not found');
  });

  it('AC-4 dates and people rules', async () => {
    const past = await create('ayesha', body({ travelStartDate: pakistanDayPlus(-1) })).expect(400);
    expect(past.body.errors[0].field).toBe('travelStartDate');
    const backwards = await create(
      'ayesha',
      body({ travelStartDate: pakistanDayPlus(20), travelEndDate: pakistanDayPlus(19) }),
    ).expect(400);
    expect(backwards.body.errors[0].field).toBe('travelEndDate');
    await create('ayesha', body({ people: 0 })).expect(400);
    await create('ayesha', body({ people: 51 })).expect(400);
    await create('ayesha', body({ travelStartDate: '12-05-2027' })).expect(400);
  });

  it('AC-5 same pending request 409', async () => {
    const payload = body();
    await create('ayesha', payload).expect(201);
    const again = await create('ayesha', payload).expect(409);
    expect(again.body.message).toBe('You already have a pending request for this');
    // Another customer may ask for the same trip and day.
    await create('bilal', payload).expect(201);
  });

  it("AC-6 two customers never see each other's", async () => {
    const mine = await create('ayesha', body()).expect(201);
    const theirs = await create('bilal', body()).expect(201);

    const list = await agent('ayesha').get(`${BASE}?pageSize=50`).expect(200);
    const listed = (list.body.data as Array<{ id: string }>).map((row) => row.id);
    expect(listed).toContain(mine.body.id);
    expect(listed).not.toContain(theirs.body.id);
    expect(listed[0]).toBe(mine.body.id);
    expect(list.body.meta).toMatchObject({ page: 1, pageSize: 50 });

    await agent('ayesha').get(`${BASE}/${mine.body.id}`).expect(200);
    const other = await agent('ayesha').get(`${BASE}/${theirs.body.id}`).expect(404);
    expect(other.body.message).toBe('Booking request not found');
    await agent('ayesha').patch(`${BASE}/${theirs.body.id}/cancel`).expect(404);

    const pendingOnly = await agent('ayesha').get(`${BASE}?status=cancelled`).expect(200);
    expect(
      (pendingOnly.body.data as Array<{ status: string }>).every(
        (row) => row.status === 'cancelled',
      ),
    ).toBe(true);
  });

  it('AC-7 cancels pending only', async () => {
    const created = await create('ayesha', body()).expect(201);
    const cancelled = await agent('ayesha').patch(`${BASE}/${created.body.id}/cancel`).expect(200);
    expect(cancelled.body.status).toBe('cancelled');
    expect(typeof cancelled.body.cancelledAt).toBe('string');

    const again = await agent('ayesha').patch(`${BASE}/${created.body.id}/cancel`).expect(409);
    expect(again.body.message).toBe('Only pending requests can be cancelled');

    const confirmed = await create('ayesha', body()).expect(201);
    await prisma.bookingRequest.update({
      where: { id: confirmed.body.id },
      data: { status: 'confirmed' },
    });
    await agent('ayesha').patch(`${BASE}/${confirmed.body.id}/cancel`).expect(409);
  });

  it('AC-8 eleventh request in a day 429', async () => {
    for (let index = 0; index < 10; index += 1) {
      await create('busy', body()).expect(201);
    }
    await create('busy', body()).expect(429);
  });

  it('customer allowed, staff 403, guest 401', async () => {
    await agent('sales').get(BASE).expect(403);
    await agent('sales').post(BASE).send(body()).expect(403);
    await request(app.getHttpServer()).get(BASE).expect(401);
    await request(app.getHttpServer()).post(BASE).send(body()).expect(401);
    await agent('ayesha').get(`${BASE}/not-a-uuid`).expect(404);
  });
});
