import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/common/setup-app.js';
import { TurnstileVerifier } from './../src/common/turnstile/turnstile.service.js';
import type { PrismaClient } from './../src/generated/prisma/client.js';
import {
  createDestination,
  createHotel,
  createHotelRoomType,
  createLead,
} from './factories/public-content.factory.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 30_000 });

const DAY = 24 * 60 * 60 * 1000;
const VALID_TOKEN = 'valid-turnstile-token';

function daysFromToday(days: number): string {
  return new Date(Date.now() + days * DAY).toISOString().slice(0, 10);
}

async function createApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(TurnstileVerifier)
    .useValue({
      verify: (token: string) =>
        Promise.resolve({
          success: token === VALID_TOKEN,
          errorCodes: token === VALID_TOKEN ? [] : ['invalid-input-response'],
        }),
    })
    .compile();

  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  return app;
}

function hotelBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    turnstileToken: VALID_TOKEN,
    submissionKey: randomUUID(),
    name: 'Ayesha Khan',
    countryCode: '+92',
    phoneNumber: '0300 1234567',
    adults: 4,
    children: 1,
    requestType: 'hotel',
    travelStartDate: daysFromToday(10),
    travelEndDate: daysFromToday(13),
    city: 'Islamabad',
    preferredContact: 'whatsapp',
    ...overrides,
  };
}

describe('Public hotel request by destination (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  function postQuote(body: Record<string, unknown>) {
    return request(app.getHttpServer()).post('/api/v1/public/quote-requests').send(body);
  }

  beforeAll(() => {
    prisma = createTestPrismaClient();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    app = await createApp();
  });

  afterEach(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  it('AC-1 saves a hotel request for a destination with no listed hotels as one hotel line without a hotel', async () => {
    const destination = await createDestination(prisma);
    const start = daysFromToday(10);
    const end = daysFromToday(13);

    const response = await postQuote(
      hotelBody({
        destinationId: destination.id,
        rooms: 2,
        travelStartDate: start,
        travelEndDate: end,
      }),
    ).expect(201);

    expect(response.body).toEqual({
      data: { leadId: expect.any(String), requestType: 'hotel' },
    });

    const lead = await prisma.lead.findFirstOrThrow();
    expect(lead).toMatchObject({
      name: 'Ayesha Khan',
      requestType: 'hotel',
      source: 'website',
      status: 'new',
      destinationId: destination.id,
      destinationText: null,
      days: 3,
      adults: 4,
      children: 1,
    });

    const items = await prisma.leadItem.findMany();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      leadId: lead.id,
      kind: 'hotel',
      hotelId: null,
      roomTypeId: null,
      rooms: 2,
    });
  });

  it('AC-2 saves a hotel request with destination text normalized', async () => {
    await postQuote(hotelBody({ destinationText: '  fairy   meadows ', rooms: 1 })).expect(201);

    const lead = await prisma.lead.findFirstOrThrow();
    expect(lead.destinationId).toBeNull();
    expect(lead.destinationText).toBe('fairy meadows');

    const items = await prisma.leadItem.findMany();
    expect(items[0]).toMatchObject({ kind: 'hotel', hotelId: null, rooms: 1 });
  });

  it('AC-3 refuses a hotel request with no hotel and no destination', async () => {
    const response = await postQuote(hotelBody()).expect(400);

    expect(response.body).toEqual({
      statusCode: 400,
      message: 'Validation failed',
      errors: [{ field: 'destinationId', message: 'Choose a destination or a hotel' }],
    });
    expect(await prisma.lead.count()).toBe(0);
  });

  it('AC-4 refuses missing, zero and decimal rooms', async () => {
    const destination = await createDestination(prisma);

    const missing = await postQuote(hotelBody({ destinationId: destination.id })).expect(400);
    expect(missing.body.errors).toEqual([
      { field: 'rooms', message: 'At least one room is required' },
    ]);

    const zero = await postQuote(hotelBody({ destinationId: destination.id, rooms: 0 })).expect(
      400,
    );
    expect(zero.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'rooms', message: 'rooms must not be less than 1' }),
      ]),
    );

    const decimal = await postQuote(
      hotelBody({ destinationId: destination.id, rooms: 1.5 }),
    ).expect(400);
    expect(decimal.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'rooms', message: 'rooms must be an integer number' }),
      ]),
    );

    expect(await prisma.lead.count()).toBe(0);
  });

  it('AC-5 refuses top-level rooms with hotels and on trip and transport requests', async () => {
    const destination = await createDestination(prisma);
    const hotel = await createHotel(prisma, destination.id);
    const roomType = await createHotelRoomType(prisma, hotel.id);

    const withHotel = await postQuote(
      hotelBody({
        destinationId: destination.id,
        rooms: 2,
        hotels: [{ hotelId: hotel.id, roomTypeId: roomType.id, rooms: 1 }],
      }),
    ).expect(400);
    expect(withHotel.body.errors).toEqual([
      { field: 'rooms', message: 'Send the rooms with each chosen hotel' },
    ]);

    const trip = await postQuote(
      hotelBody({
        requestType: 'trip',
        destinationText: 'Hunza Valley',
        rooms: 1,
      }),
    ).expect(400);
    expect(trip.body.errors).toEqual([
      { field: 'rooms', message: 'Rooms are only for a hotel request' },
    ]);

    const transport = await postQuote(
      hotelBody({
        requestType: 'transport',
        rooms: 1,
        vehicles: [{ vehicleId: randomUUID(), vehicles: 1 }],
      }),
    ).expect(400);
    expect(transport.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'rooms', message: 'Rooms are only for a hotel request' }),
      ]),
    );

    expect(await prisma.lead.count()).toBe(0);
  });

  it('AC-6 refuses an unpublished or archived destination', async () => {
    const unpublished = await createDestination(prisma, { isPublished: false });
    const archived = await createDestination(prisma, { deletedAt: new Date() });

    for (const destination of [unpublished, archived]) {
      const response = await postQuote(
        hotelBody({ destinationId: destination.id, rooms: 1 }),
      ).expect(400);

      expect(response.body.errors).toEqual([
        { field: 'destinationId', message: 'Destination is not available' },
      ]);
    }

    expect(await prisma.lead.count()).toBe(0);
  });

  it('AC-8 returns 409 and adds a note for the same destination and check-in', async () => {
    const destination = await createDestination(prisma);

    await postQuote(hotelBody({ destinationId: destination.id, rooms: 1 })).expect(201);

    const second = await postQuote(
      hotelBody({
        destinationId: destination.id,
        rooms: 2,
        submissionKey: randomUUID(),
        countryCode: '92',
        phoneNumber: '923001234567',
      }),
    ).expect(409);

    expect(second.body).toEqual({
      statusCode: 409,
      message: 'This request is already with our team',
      errors: [],
    });
    expect(await prisma.lead.count()).toBe(1);
    const notes = await prisma.leadNote.findMany();
    expect(notes).toHaveLength(1);
    expect(notes[0].text).toMatch(
      /^The customer sent the same request again on [A-Z][a-z]+ \d{1,2}(st|nd|rd|th), \d{4}$/,
    );
  });

  it('AC-8 matches destination text ignoring case and extra spaces', async () => {
    await postQuote(hotelBody({ destinationText: 'Fairy Meadows', rooms: 1 })).expect(201);

    await postQuote(
      hotelBody({
        destinationText: '  fairy   meadows ',
        rooms: 1,
        submissionKey: randomUUID(),
      }),
    ).expect(409);

    expect(await prisma.lead.count()).toBe(1);
  });

  it('AC-8 does not block a different check-in or a different destination', async () => {
    const first = await createDestination(prisma);
    const second = await createDestination(prisma);

    await postQuote(
      hotelBody({
        destinationId: first.id,
        rooms: 1,
        travelStartDate: daysFromToday(10),
        travelEndDate: daysFromToday(12),
      }),
    ).expect(201);

    await postQuote(
      hotelBody({
        destinationId: first.id,
        rooms: 1,
        travelStartDate: daysFromToday(20),
        travelEndDate: daysFromToday(22),
        submissionKey: randomUUID(),
      }),
    ).expect(201);

    await postQuote(
      hotelBody({
        destinationId: second.id,
        rooms: 1,
        travelStartDate: daysFromToday(10),
        travelEndDate: daysFromToday(12),
        submissionKey: randomUUID(),
      }),
    ).expect(201);

    expect(await prisma.lead.count()).toBe(3);
  });

  it('AC-8 does not block when the open lead is closed', async () => {
    const destination = await createDestination(prisma);
    const start = daysFromToday(10);

    await createLead(prisma, {
      requestType: 'hotel',
      status: 'confirmed',
      phone: '+923001234567',
      destinationId: destination.id,
      travelStartDate: new Date(`${start}T00:00:00.000Z`),
    });

    await postQuote(
      hotelBody({
        destinationId: destination.id,
        rooms: 1,
        travelStartDate: start,
        travelEndDate: daysFromToday(13),
      }),
    ).expect(201);

    expect(await prisma.lead.count()).toBe(2);
  });

  it('AC-8 a named-hotel lead does not block a request without a hotel', async () => {
    const destination = await createDestination(prisma);
    const hotel = await createHotel(prisma, destination.id);

    await postQuote(
      hotelBody({ destinationId: destination.id, hotels: [{ hotelId: hotel.id, rooms: 1 }] }),
    ).expect(201);

    await postQuote(
      hotelBody({ destinationId: destination.id, rooms: 1, submissionKey: randomUUID() }),
    ).expect(201);

    expect(await prisma.lead.count()).toBe(2);
  });

  it('AC-8 a request without a hotel does not block a named-hotel lead', async () => {
    const destination = await createDestination(prisma);
    const hotel = await createHotel(prisma, destination.id);

    await postQuote(hotelBody({ destinationId: destination.id, rooms: 1 })).expect(201);

    await postQuote(
      hotelBody({
        destinationId: destination.id,
        hotels: [{ hotelId: hotel.id, rooms: 1 }],
        submissionKey: randomUUID(),
      }),
    ).expect(201);

    expect(await prisma.lead.count()).toBe(2);
  });

  it('AC-9 returns no add-on note and the first response for a retried submission key', async () => {
    const destination = await createDestination(prisma);
    const body = hotelBody({ destinationId: destination.id, rooms: 2 });

    const first = await postQuote(body).expect(201);
    const second = await postQuote(body).expect(201);

    expect(Object.keys(first.body.data).sort()).toEqual(['leadId', 'requestType']);
    expect(first.body.data.addOnNote).toBeUndefined();
    expect(second.body).toEqual(first.body);
    expect(await prisma.lead.count()).toBe(1);
    expect(await prisma.leadNote.count()).toBe(0);
  });

  it('AC-10 documents the new rooms field on CreateQuoteRequestDto', async () => {
    const response = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const schema = response.body.components.schemas.CreateQuoteRequestDto;

    expect(schema.properties.rooms).toMatchObject({ type: 'integer', minimum: 1 });
    expect(schema.required ?? []).not.toContain('rooms');
  });
});
