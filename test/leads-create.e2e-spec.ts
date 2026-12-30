import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import {
  ASSIGNEE_INELIGIBLE_MESSAGE,
  ASSIGN_NOT_ALLOWED_MESSAGE,
} from '../src/leads/leads.logic.js';
import {
  createDeparture,
  createDestination,
  createHotel,
  createHotelRoomType,
  createLead,
  createTrip,
  createVehicle,
} from './factories/public-content.factory.js';
import type { SignedInAgent } from './helpers/auth-session.js';
import { signInAs } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

type Prisma = ReturnType<typeof createTestPrismaClient>;

const NAMES: Partial<Record<Role, string>> = {
  super_admin: 'Owner Test',
  admin: 'Bilal Ahmed',
  sales: 'Sara Khan',
};

/** The four things AC-4 requires. */
const MINIMAL = {
  name: 'Hamza Ali',
  countryCode: '+92',
  phoneNumber: '0300 1112233',
  source: 'call',
  requestType: 'trip',
};

describe('M4-01 manual leads: create (e2e)', () => {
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

    const roles: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];
    for (const role of roles) {
      const signed = await signInAs(app, role, { name: NAMES[role] });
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

  beforeEach(async () => {
    await prisma.lead.deleteMany({});
  });

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) {
      throw new Error(`No signed-in agent for ${role}`);
    }
    return found;
  }

  function id(role: Role): string {
    return ids.get(role) as string;
  }

  function create(body: Record<string, unknown>, role: Role = 'super_admin') {
    return agent(role).post('/api/v1/admin/leads').send(body);
  }

  it('AC-1 sales adds a call lead, assigned to them, with a number', async () => {
    const response = await create(MINIMAL, 'sales').expect(201);

    expect(response.body).toMatchObject({
      name: 'Hamza Ali',
      phone: '+923001112233',
      source: 'call',
      requestType: 'trip',
      status: 'new',
      assignedTo: { id: id('sales'), name: 'Sara Khan' },
      archivedAt: null,
    });
    expect(response.body.leadNumber).toMatch(/^TV \d{4}\.\d+$/);

    const inbox = await agent('sales').get('/api/v1/admin/leads').expect(200);
    expect(inbox.body.data.map((row: { id: string }) => row.id)).toEqual([response.body.id]);
  });

  it('AC-2 admin and super admin assign or leave unassigned', async () => {
    const assigned = await create({ ...MINIMAL, assignedToId: id('sales') }, 'admin').expect(201);
    expect(assigned.body.assignedTo).toMatchObject({ id: id('sales') });

    const unassigned = await create(MINIMAL, 'super_admin').expect(201);
    expect(unassigned.body.assignedTo).toBeNull();

    const toAdmin = await create({ ...MINIMAL, assignedToId: id('admin') }, 'super_admin').expect(
      201,
    );
    expect(toAdmin.body.assignedTo).toMatchObject({ id: id('admin') });
  });

  it('AC-3 sales assignee is 403; ineligible assignee is 400', async () => {
    const own = await create({ ...MINIMAL, assignedToId: id('sales') }, 'sales').expect(403);
    expect(own.body.message).toBe(ASSIGN_NOT_ALLOWED_MESSAGE);

    const inactive = await prisma.user.create({
      data: {
        id: randomUUID(),
        name: 'Gone Sales',
        email: `gone-${randomUUID()}@example.com`,
        role: 'sales',
        isActive: false,
        emailVerified: true,
      },
    });
    for (const assignedToId of [inactive.id, id('operations'), id('customer'), randomUUID()]) {
      const response = await create({ ...MINIMAL, assignedToId }, 'admin').expect(400);
      expect(response.body.errors).toEqual([
        { field: 'assignedToId', message: ASSIGNEE_INELIGIBLE_MESSAGE },
      ]);
    }

    expect(await prisma.lead.count()).toBe(0);
  });

  it('AC-4/5 four fields are enough; details and items are saved', async () => {
    const minimal = await create(MINIMAL).expect(201);
    expect(minimal.body).toMatchObject({
      adults: 1,
      children: 0,
      preferredContact: 'whatsapp',
      email: null,
      items: [],
    });

    // Q2 B: staff may pick unpublished items.
    const destination = await createDestination(prisma, { isPublished: false });
    const trip = await createTrip(prisma, { isPublished: false });
    const departure = await createDeparture(prisma, trip.id, { status: 'cancelled' });
    const hotel = await createHotel(prisma, destination.id, { isPublished: false });
    const roomType = await createHotelRoomType(prisma, hotel.id);
    const vehicle = await createVehicle(prisma, { isPublished: false });

    const full = await create({
      ...MINIMAL,
      source: 'walk_in',
      preferredContact: 'call',
      email: 'hamza@example.com',
      city: 'Lahore',
      tripId: trip.id,
      departureId: departure.id,
      destinationId: destination.id,
      startCity: 'Islamabad',
      travelStartDate: '2027-03-15',
      travelEndDate: '2027-03-19',
      adults: 3,
      children: 2,
      category: 'families',
      notes: 'Wants a quiet hotel.',
      hotels: [{ hotelId: hotel.id, roomTypeId: roomType.id, rooms: 2 }, { hotelId: hotel.id }],
      vehicles: [{ vehicleId: vehicle.id }],
    }).expect(201);

    expect(full.body).toMatchObject({
      source: 'walk_in',
      preferredContact: 'call',
      email: 'hamza@example.com',
      city: 'Lahore',
      trip: { id: trip.id },
      departure: { id: departure.id },
      destination: { id: destination.id },
      startCity: 'Islamabad',
      travelStartDate: '2027-03-15',
      travelEndDate: '2027-03-19',
      days: 4,
      adults: 3,
      children: 2,
      category: 'families',
      message: 'Wants a quiet hotel.',
    });
    expect(full.body.items).toEqual([
      expect.objectContaining({
        kind: 'hotel',
        hotel: { id: hotel.id, name: hotel.name, slug: hotel.slug },
        rooms: 2,
      }),
      expect.objectContaining({ kind: 'hotel', roomType: null, rooms: null }),
      expect.objectContaining({
        kind: 'vehicle',
        vehicle: { id: vehicle.id, name: vehicle.name, slug: vehicle.slug },
      }),
    ]);
  });

  it('AC-6/7 bad references, details and sources are 400', async () => {
    const trip = await createTrip(prisma);
    const otherTrip = await createTrip(prisma);
    const departure = await createDeparture(prisma, otherTrip.id);
    const archivedHotel = await createHotel(prisma, (await createDestination(prisma)).id, {
      deletedAt: new Date(),
    });

    const cases: Array<[Record<string, unknown>, string]> = [
      [{ tripId: randomUUID() }, 'tripId'],
      [{ tripId: trip.id, departureId: departure.id }, 'departureId'],
      [{ requestType: 'hotel', hotels: [{ hotelId: archivedHotel.id }] }, 'hotels.0.hotelId'],
      [{ travelStartDate: '2020-01-01' }, 'travelStartDate'],
      [{ requestType: 'transport', rooms: 2 }, 'rooms'],
      [{ phoneNumber: '12' }, 'phoneNumber'],
      [{ source: 'website' }, 'source'],
      [{ source: undefined }, 'source'],
      [{ source: 'email' }, 'source'],
      [{ requestType: undefined }, 'requestType'],
      [{ name: undefined }, 'name'],
    ];

    for (const [overrides, field] of cases) {
      const response = await create({ ...MINIMAL, ...overrides }).expect(400);
      expect(response.body.message).toBe('Validation failed');
      expect(response.body.errors.map((error: { field: string }) => error.field)).toContain(field);
    }

    expect(await prisma.lead.count()).toBe(0);
  });

  it('AC-8 same phone saves; repeated submissionKey returns first', async () => {
    await createLead(prisma, { phone: '+923001112233', status: 'in_discussion' });
    await create(MINIMAL).expect(201);
    expect(await prisma.lead.count({ where: { phone: '+923001112233' } })).toBe(2);

    const submissionKey = randomUUID();
    const first = await create({ ...MINIMAL, submissionKey }, 'sales').expect(201);
    const second = await create({ ...MINIMAL, submissionKey }, 'sales').expect(201);
    expect(second.body.id).toBe(first.body.id);
    expect(second.body.leadNumber).toBe(first.body.leadNumber);
    expect(await prisma.lead.count({ where: { submissionKey } })).toBe(1);
  });

  it('AC-9 history notes on a new lead', async () => {
    const unassigned = await create(MINIMAL, 'super_admin').expect(201);
    expect(unassigned.body.notes).toEqual([
      expect.objectContaining({
        kind: 'history',
        text: 'Lead added by Owner Test from Call',
        author: expect.objectContaining({ id: id('super_admin') }),
      }),
    ]);

    const assigned = await create(
      { ...MINIMAL, source: 'whatsapp', assignedToId: id('sales') },
      'admin',
    ).expect(201);
    expect(
      assigned.body.notes.map((note: { kind: string; text: string }) => [note.kind, note.text]),
    ).toEqual([
      ['history', 'Lead added by Bilal Ahmed from WhatsApp'],
      ['history', 'Assigned to Sara Khan'],
    ]);
  });

  it('M9-11 AC-6 saves an optional profession of up to 80 characters', async () => {
    const saved = await create({ ...MINIMAL, profession: ' Entrepreneur ' }, 'sales').expect(201);
    expect(saved.body.profession).toBe('Entrepreneur');
    const detail = await agent('sales').get(`/api/v1/admin/leads/${saved.body.id}`).expect(200);
    expect(detail.body.profession).toBe('Entrepreneur');

    expect((await create(MINIMAL).expect(201)).body.profession).toBeNull();
    await create({ ...MINIMAL, profession: 'x'.repeat(80) }).expect(201);
    const long = await create({ ...MINIMAL, profession: 'x'.repeat(81) }).expect(400);
    expect(long.body.errors[0].field).toBe('profession');
  });

  it('each role allowed or forbidden on create', async () => {
    for (const role of ['super_admin', 'admin', 'sales'] as Role[]) {
      await create(MINIMAL, role).expect(201);
    }
    for (const role of ['operations', 'accounts', 'customer'] as Role[]) {
      await create(MINIMAL, role).expect(403);
    }
    await request(app.getHttpServer()).post('/api/v1/admin/leads').send(MINIMAL).expect(401);
  });
});
