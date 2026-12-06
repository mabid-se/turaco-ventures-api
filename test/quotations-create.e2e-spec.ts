import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import {
  createDeparture,
  createLead,
  createTrip,
  createVehicle,
} from './factories/public-content.factory.js';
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

const NUMBER_PATTERN = /^QT-\d{4}-\d{4}$/;

describe('M4-03 quotations: create, preview, snapshot, lead status (e2e)', () => {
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

    for (const role of ['super_admin', 'sales'] as const) {
      const signed = await signInAs(app, role, {
        name: role === 'sales' ? 'Sara Khan' : undefined,
      });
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

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) {
      throw new Error(`No signed-in agent for ${role}`);
    }
    return found;
  }

  function salesLead(overrides: Parameters<typeof createLead>[1] = {}) {
    return createLead(prisma, { assignedToId: ids.get('sales'), ...overrides });
  }

  function create(body: Record<string, unknown>, role: Role = 'sales') {
    return agent(role).post('/api/v1/admin/quotations').send(body);
  }

  const expectedLines = () => [
    {
      kind: 'hotel',
      description: `${content.hotelName} - ${content.roomTypeName}`,
      quantity: 12,
      unitPrice: 8_000,
      lineTotal: 96_000,
    },
    {
      kind: 'vehicle',
      description: content.vehicleName,
      quantity: 5,
      unitPrice: 30_000,
      lineTotal: 150_000,
    },
    { kind: 'extra', description: 'Guide', quantity: 1, unitPrice: 10_000, lineTotal: 10_000 },
    {
      kind: 'trip',
      description: content.tripTitle,
      quantity: 2,
      unitPrice: 40_000,
      lineTotal: 80_000,
    },
  ];

  it('AC-1 creates a priced draft with its number', async () => {
    const lead = await salesLead({ name: 'Ayesha Khan', phone: '+923001112233' });

    // A total sent by the browser is never trusted.
    const response = await create({ ...quotationBody(lead.id, content), total: 1 }).expect(201);

    expect(response.body).toMatchObject({
      number: expect.stringMatching(NUMBER_PATTERN),
      status: 'draft',
      type: 'trip',
      travelStartDate: '2027-07-05',
      validUntil: pakistanDayPlus(7),
      subtotal: 336_000,
      discount: 6_000,
      total: 330_000,
      notes: null,
      lead: {
        id: lead.id,
        leadNumber: lead.leadNumber,
        name: 'Ayesha Khan',
        phone: '+923001112233',
      },
      createdBy: { id: ids.get('sales'), name: 'Sara Khan' },
    });
    expect(response.body.number.slice(3, 7)).toBe(pakistanDayPlus(0).slice(0, 4));
    expect(response.body.items).toMatchObject(expectedLines());
    expect(response.body.items[0].choices).toEqual({
      kind: 'hotel',
      roomTypeId: content.roomTypeId,
      rooms: 3,
      nights: 4,
    });
    expect(response.body.items[3].choices).toEqual({
      kind: 'trip',
      tripId: content.tripId,
      departureId: content.departureId,
      adults: 2,
      children: 0,
    });
    expect(response.body).not.toHaveProperty('costTotal');

    const saved = await prisma.quotation.findUniqueOrThrow({
      where: { id: response.body.id },
      include: { items: true },
    });
    expect(saved.total).toBe(330_000);
    expect(saved.items).toHaveLength(4);
  });

  it('AC-1 a trip with a child price saves two lines; only the first carries the choices', async () => {
    const lead = await salesLead();
    const response = await create(
      quotationBody(lead.id, content, {
        items: [
          {
            kind: 'trip',
            tripId: content.tripId,
            adults: 2,
            children: 2,
            unitPrice: 45_000,
            childUnitPrice: 30_000,
          },
        ],
        discount: 0,
      }),
    ).expect(201);

    expect(response.body.items).toMatchObject([
      { description: `${content.tripTitle} (adults)`, quantity: 2, lineTotal: 90_000 },
      {
        description: `${content.tripTitle} (children)`,
        quantity: 2,
        lineTotal: 60_000,
        choices: null,
      },
    ]);
    expect(response.body.items[0].choices).toMatchObject({
      childUnitPrice: 30_000,
      unitPrice: 45_000,
    });
    expect(response.body.total).toBe(150_000);
  });

  it('AC-2 preview prices without saving', async () => {
    const lead = await salesLead();
    const before = await prisma.quotation.count();
    const counters = await prisma.quotationNumberCounter.findMany();

    const response = await agent('sales')
      .post('/api/v1/admin/quotations/preview')
      .send(quotationBody(lead.id, content))
      .expect(200);

    expect(response.body).toMatchObject({ subtotal: 336_000, discount: 6_000, total: 330_000 });
    expect(response.body.items).toMatchObject(expectedLines());
    expect(response.body).not.toHaveProperty('costTotal');
    expect(await prisma.quotation.count()).toBe(before);
    expect(await prisma.quotationNumberCounter.findMany()).toEqual(counters);
    const unchanged = await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } });
    expect(unchanged.status).toBe('new');
  });

  it('AC-3 later rate change keeps the snapshot', async () => {
    const own = await createPricedContent(prisma);
    const lead = await salesLead();
    const created = await create(quotationBody(lead.id, own)).expect(201);

    await prisma.hotelRate.update({
      where: { id: own.hotelRateId },
      data: { pricePerNight: 9_500 },
    });
    await prisma.hotelRoomType.update({
      where: { id: own.roomTypeId },
      data: { name: 'Renamed Room', deletedAt: new Date() },
    });
    await prisma.vehicleRate.update({
      where: { id: own.vehicleRateId },
      data: { deletedAt: new Date() },
    });

    const read = await agent('sales')
      .get(`/api/v1/admin/quotations/${created.body.id}`)
      .expect(200);
    expect(read.body.items[0]).toMatchObject({
      description: `${own.hotelName} - ${own.roomTypeName}`,
      unitPrice: 8_000,
      lineTotal: 96_000,
    });
    expect(read.body.total).toBe(330_000);
  });

  it('AC-4 lead moves to quoted with notes', async () => {
    const fresh = await salesLead({ status: 'new' });
    const talking = await salesLead({ status: 'in_discussion' });
    const confirmed = await salesLead({ status: 'confirmed' });

    const first = await create(quotationBody(fresh.id, content)).expect(201);
    const second = await create(quotationBody(fresh.id, content)).expect(201);
    await create(quotationBody(talking.id, content)).expect(201);
    const kept = await create(quotationBody(confirmed.id, content)).expect(201);

    expect(second.body.number).not.toBe(first.body.number);

    async function lead(id: string) {
      return prisma.lead.findUniqueOrThrow({
        where: { id },
        include: { leadNotes: { orderBy: { createdAt: 'asc' } } },
      });
    }

    const freshAfter = await lead(fresh.id);
    expect(freshAfter.status).toBe('quoted');
    expect(freshAfter.leadNotes.map((note) => [note.kind, note.text])).toEqual([
      ['history', 'Status changed from New to Quoted'],
      ['history', `Quotation ${first.body.number} created`],
      ['history', `Quotation ${second.body.number} created`],
    ]);
    expect((await lead(talking.id)).status).toBe('quoted');

    const confirmedAfter = await lead(confirmed.id);
    expect(confirmedAfter.status).toBe('confirmed');
    expect(confirmedAfter.leadNotes.map((note) => note.text)).toEqual([
      `Quotation ${kept.body.number} created`,
    ]);
  });

  it('AC-1 two quotations saved at once get different numbers (Q1 A)', async () => {
    const lead = await salesLead();
    const [a, b] = await Promise.all([
      create(quotationBody(lead.id, content)),
      create(quotationBody(lead.id, content)),
    ]);
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(a.body.number).not.toBe(b.body.number);
  });

  it('AC-10 archived or mismatched choices answer 400', async () => {
    const lead = await salesLead();
    const archivedTrip = await createTrip(prisma, { deletedAt: new Date() });
    const otherTrip = await createTrip(prisma);
    const otherDeparture = await createDeparture(prisma, otherTrip.id);
    const archivedVehicle = await createVehicle(prisma, { deletedAt: new Date() });
    const before = await prisma.quotation.count();

    const response = await create(
      quotationBody(lead.id, content, {
        items: [
          { kind: 'hotel', roomTypeId: randomUUID(), rooms: 1, nights: 1 },
          { kind: 'vehicle', vehicleId: archivedVehicle.id, vehicles: 1, days: 1 },
          { kind: 'trip', tripId: archivedTrip.id, adults: 1, children: 0 },
          {
            kind: 'trip',
            tripId: content.tripId,
            departureId: otherDeparture.id,
            adults: 1,
            children: 0,
          },
        ],
      }),
    ).expect(400);

    expect(response.body.message).toBe('Validation failed');
    expect(response.body.errors).toEqual([
      { field: 'items.0.roomTypeId', message: 'Choose an active room type' },
      { field: 'items.1.vehicleId', message: 'Choose an active vehicle' },
      { field: 'items.2.tripId', message: 'Choose an active trip' },
      { field: 'items.3.departureId', message: 'Choose an active departure' },
    ]);
    expect(await prisma.quotation.count()).toBe(before);

    // The same refusal on preview.
    await agent('sales')
      .post('/api/v1/admin/quotations/preview')
      .send(
        quotationBody(lead.id, content, {
          items: [{ kind: 'trip', tripId: archivedTrip.id, adults: 1, children: 0 }],
        }),
      )
      .expect(400);
  });

  it('AC-10 pricing refusals, a past validity and bad bodies answer 400', async () => {
    const lead = await salesLead();

    const discount = await create(quotationBody(lead.id, content, { discount: 999_999 })).expect(
      400,
    );
    expect(discount.body.errors).toEqual([
      { field: 'discount', message: 'The discount cannot be more than the subtotal' },
    ]);

    const past = await create(
      quotationBody(lead.id, content, { validUntil: pakistanDayPlus(-1) }),
    ).expect(400);
    expect(past.body.errors).toEqual([
      { field: 'validUntil', message: 'Choose today or a later date' },
    ]);

    const noRate = await createVehicle(prisma);
    const missingRate = await create(
      quotationBody(lead.id, content, {
        items: [{ kind: 'vehicle', vehicleId: noRate.id, vehicles: 1, days: 2 }],
        discount: 0,
      }),
    ).expect(400);
    expect(missingRate.body.errors).toEqual([
      { field: 'items.0', message: `No rate for ${noRate.name} on July 5th, 2027` },
    ]);

    for (const body of [
      quotationBody(lead.id, content, { items: [] }),
      quotationBody(lead.id, content, { items: [{ kind: 'boat' }] }),
      quotationBody(lead.id, content, {
        items: [{ kind: 'hotel', roomTypeId: content.roomTypeId, rooms: 0, nights: 1 }],
      }),
    ]) {
      const response = await create(body).expect(400);
      expect(response.body.message).toBe('Validation failed');
    }

    await create(quotationBody(randomUUID(), content)).expect(404);
  });

  it('AC-1 M4-10 creates a quotation with no level', async () => {
    const lead = await salesLead({ name: 'Ayesha Khan', phone: '+923001112244' });

    const response = await create(quotationBody(lead.id, content)).expect(201);

    expect(response.body).not.toHaveProperty('level');
    const row = await prisma.quotation.findUniqueOrThrow({ where: { id: response.body.id } });
    expect(row.level).toBeNull();
  });

  it('AC-2 M4-10 ignores a level sent on create', async () => {
    const lead = await salesLead({ name: 'Ayesha Khan', phone: '+923001112255' });

    for (const level of ['quick', 'huge']) {
      const response = await create(quotationBody(lead.id, content, { level })).expect(201);

      expect(response.body).not.toHaveProperty('level');
      const row = await prisma.quotation.findUniqueOrThrow({ where: { id: response.body.id } });
      expect(row.level).toBeNull();
    }
  });
});
