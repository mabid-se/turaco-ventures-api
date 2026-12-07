import type { INestApplication } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/common/setup-app.js';
import { TurnstileVerifier } from './../src/common/turnstile/turnstile.service.js';
import type { LeadStatus, PrismaClient } from './../src/generated/prisma/client.js';
import {
  createDeparture,
  createDestination,
  createHotel,
  createHotelRoomType,
  createLead,
  createTrip,
  createVehicle,
} from './factories/public-content.factory.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 30_000 });

const DAY = 24 * 60 * 60 * 1000;
const VALID_TOKEN = 'valid-turnstile-token';
const ADD_ON_NOTE = 'This request does not include hotels or vehicles; they are optional add-ons.';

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

function quoteBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    turnstileToken: VALID_TOKEN,
    submissionKey: randomUUID(),
    name: 'Ayesha Khan',
    countryCode: '+92',
    phoneNumber: '0300 1234567',
    adults: 2,
    requestType: 'trip',
    travelStartDate: daysFromToday(10),
    travelEndDate: daysFromToday(14),
    city: 'Islamabad',
    preferredContact: 'whatsapp',
    ...overrides,
  };
}

function withoutField(body: Record<string, unknown>, field: string): Record<string, unknown> {
  const copy = { ...body };
  delete copy[field];
  return copy;
}

function contactBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    turnstileToken: VALID_TOKEN,
    name: 'Ayesha Khan',
    countryCode: '+92',
    phoneNumber: '0300 1234567',
    message: 'Please call me back.',
    ...overrides,
  };
}

describe('Public lead capture (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  function postQuote(body: Record<string, unknown>) {
    return request(app.getHttpServer()).post('/api/v1/public/quote-requests').send(body);
  }

  function postContact(body: Record<string, unknown>) {
    return request(app.getHttpServer()).post('/api/v1/public/contact').send(body);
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

  describe('POST /api/v1/public/quote-requests', () => {
    it('AC-1 creates exactly one website lead from a trip quote request', async () => {
      const trip = await createTrip(prisma, { title: 'Hunza Explorer' });
      const body = quoteBody({
        tripId: trip.id,
        travelStartDate: daysFromToday(10),
        travelEndDate: daysFromToday(14),
      });

      const response = await postQuote(body).expect(201);

      expect(response.body).toEqual({
        data: {
          leadId: expect.any(String),
          requestType: 'trip',
          addOnNote: ADD_ON_NOTE,
        },
      });

      const leads = await prisma.lead.findMany();
      expect(leads).toHaveLength(1);
      expect(leads[0]).toMatchObject({
        name: 'Ayesha Khan',
        phone: '+923001234567',
        requestType: 'trip',
        source: 'website',
        status: 'new',
        adults: 2,
        children: 0,
        tripId: trip.id,
        days: 4,
      });
      expect(leads[0].submissionKey).toBe(body.submissionKey);
    });

    it('AC-2 and AC-3 add the add-on note to a trip request without hotels or vehicles', async () => {
      const trip = await createTrip(prisma);

      const response = await postQuote(quoteBody({ tripId: trip.id })).expect(201);

      expect(response.body).toEqual({
        data: {
          leadId: expect.any(String),
          requestType: 'trip',
          addOnNote: ADD_ON_NOTE,
        },
      });
      expect(Object.keys(response.body.data).sort()).toEqual([
        'addOnNote',
        'leadId',
        'requestType',
      ]);
    });

    it('AC-4 omits the add-on note when a hotel or vehicle is chosen', async () => {
      const destination = await createDestination(prisma);
      const hotel = await createHotel(prisma, destination.id);
      const roomType = await createHotelRoomType(prisma, hotel.id);
      const vehicle = await createVehicle(prisma);
      const trip = await createTrip(prisma);

      const tripWithHotel = await postQuote(
        quoteBody({ tripId: trip.id, hotels: [{ hotelId: hotel.id }] }),
      ).expect(201);
      expect(tripWithHotel.body.data.addOnNote).toBeUndefined();

      const tripWithVehicle = await postQuote(
        quoteBody({
          tripId: trip.id,
          travelStartDate: daysFromToday(20),
          travelEndDate: daysFromToday(22),
          vehicles: [{ vehicleId: vehicle.id }],
        }),
      ).expect(201);
      expect(tripWithVehicle.body.data.addOnNote).toBeUndefined();

      const hotelRequest = await postQuote(
        quoteBody({
          requestType: 'hotel',
          hotels: [{ hotelId: hotel.id, roomTypeId: roomType.id, rooms: 1 }],
        }),
      ).expect(201);
      expect(hotelRequest.body.data.addOnNote).toBeUndefined();

      const transportRequest = await postQuote(
        quoteBody({
          requestType: 'transport',
          hotels: [],
          vehicles: [{ vehicleId: vehicle.id, vehicles: 1 }],
        }),
      ).expect(201);
      expect(transportRequest.body.data.addOnNote).toBeUndefined();
    });

    it('AC-5 returns a duplicate 409 with no add-on note', async () => {
      const trip = await createTrip(prisma);
      const start = daysFromToday(10);
      const end = daysFromToday(14);

      await postQuote(
        quoteBody({ tripId: trip.id, travelStartDate: start, travelEndDate: end }),
      ).expect(201);

      const duplicate = await postQuote(
        quoteBody({
          tripId: trip.id,
          travelStartDate: start,
          travelEndDate: end,
          submissionKey: randomUUID(),
        }),
      ).expect(409);

      expect(duplicate.body).toEqual({
        statusCode: 409,
        message: expect.any(String),
        errors: [],
      });
      expect(duplicate.body).not.toHaveProperty('data');
    });

    it('AC-3 rejects invalid per-request-type combinations', async () => {
      const transportMissing = await postQuote(
        withoutField(quoteBody({ requestType: 'transport' }), 'travelStartDate'),
      ).expect(400);
      expect(transportMissing.body.message).toBe('Validation failed');
      expect(transportMissing.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'travelStartDate' })]),
      );

      const generalOnQuote = await postQuote(quoteBody({ requestType: 'general' })).expect(400);
      expect(generalOnQuote.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'requestType' })]),
      );
    });

    it('AC-4 rejects a past start date and an end date before the start', async () => {
      const trip = await createTrip(prisma);

      const past = await postQuote(
        quoteBody({
          tripId: trip.id,
          travelStartDate: daysFromToday(-2),
          travelEndDate: daysFromToday(2),
        }),
      ).expect(400);
      expect(past.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: 'travelStartDate',
            message: 'Travel start date cannot be in the past',
          }),
        ]),
      );

      const backwards = await postQuote(
        quoteBody({
          tripId: trip.id,
          travelStartDate: daysFromToday(10),
          travelEndDate: daysFromToday(9),
        }),
      ).expect(400);
      expect(backwards.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: 'travelEndDate',
            message: 'Travel end date cannot be before the start date',
          }),
        ]),
      );
    });

    it('AC-4 and AC-5 count hotel nights and save the chosen room', async () => {
      const destination = await createDestination(prisma);
      const hotel = await createHotel(prisma, destination.id);
      const roomType = await createHotelRoomType(prisma, hotel.id);

      await postQuote(
        quoteBody({
          requestType: 'hotel',
          travelStartDate: daysFromToday(10),
          travelEndDate: daysFromToday(13),
          hotels: [{ hotelId: hotel.id, roomTypeId: roomType.id, rooms: 2 }],
        }),
      ).expect(201);

      const lead = await prisma.lead.findFirstOrThrow();
      expect(lead.days).toBe(3);

      const items = await prisma.leadItem.findMany();
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({
        leadId: lead.id,
        kind: 'hotel',
        hotelId: hotel.id,
        roomTypeId: roomType.id,
        rooms: 2,
        vehicleId: null,
        vehicles: null,
      });
    });

    it('AC-6 accepts a hotel item without a room type when rooms are given', async () => {
      const destination = await createDestination(prisma);
      const hotel = await createHotel(prisma, destination.id);

      await postQuote(
        quoteBody({
          requestType: 'hotel',
          travelStartDate: daysFromToday(10),
          travelEndDate: daysFromToday(12),
          hotels: [{ hotelId: hotel.id, rooms: 1 }],
        }),
      ).expect(201);

      const items = await prisma.leadItem.findMany();
      expect(items[0]).toMatchObject({
        kind: 'hotel',
        hotelId: hotel.id,
        roomTypeId: null,
        rooms: 1,
      });
    });

    it('AC-6 rejects a room type that belongs to another hotel', async () => {
      const destination = await createDestination(prisma);
      const chosenHotel = await createHotel(prisma, destination.id);
      const otherHotel = await createHotel(prisma, destination.id);
      const otherRoom = await createHotelRoomType(prisma, otherHotel.id);

      const response = await postQuote(
        quoteBody({
          requestType: 'hotel',
          travelStartDate: daysFromToday(10),
          travelEndDate: daysFromToday(12),
          hotels: [{ hotelId: chosenHotel.id, roomTypeId: otherRoom.id, rooms: 1 }],
        }),
      ).expect(400);

      expect(response.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'hotels.0.roomTypeId' })]),
      );
    });

    it('AC-5 saves optional hotel and vehicle choices on a trip request', async () => {
      const destination = await createDestination(prisma);
      const hotel = await createHotel(prisma, destination.id);
      const vehicle = await createVehicle(prisma);
      const trip = await createTrip(prisma);

      await postQuote(
        quoteBody({
          tripId: trip.id,
          hotels: [{ hotelId: hotel.id }],
          vehicles: [{ vehicleId: vehicle.id }],
        }),
      ).expect(201);

      const items = await prisma.leadItem.findMany({ orderBy: { kind: 'asc' } });
      expect(items).toHaveLength(2);
      expect(items[0]).toMatchObject({
        kind: 'hotel',
        hotelId: hotel.id,
        roomTypeId: null,
        rooms: null,
      });
      expect(items[1]).toMatchObject({
        kind: 'vehicle',
        vehicleId: vehicle.id,
        vehicles: null,
      });
    });

    it('AC-5 saves a transport request with vehicle counts', async () => {
      const vehicle = await createVehicle(prisma);

      await postQuote(
        quoteBody({
          requestType: 'transport',
          startCity: 'Islamabad',
          hotels: [],
          vehicles: [{ vehicleId: vehicle.id, vehicles: 3 }],
        }),
      ).expect(201);

      const lead = await prisma.lead.findFirstOrThrow();
      expect(lead.startCity).toBe('Islamabad');

      const items = await prisma.leadItem.findMany();
      expect(items[0]).toMatchObject({
        kind: 'vehicle',
        vehicleId: vehicle.id,
        vehicles: 3,
      });
    });

    it('AC-5 rejects unpublished and archived chosen items', async () => {
      const destination = await createDestination(prisma);
      const unpublishedHotel = await createHotel(prisma, destination.id, { isPublished: false });
      const archivedVehicle = await createVehicle(prisma, { deletedAt: new Date() });

      const hiddenHotel = await postQuote(
        quoteBody({
          requestType: 'hotel',
          hotels: [{ hotelId: unpublishedHotel.id, roomTypeId: randomUUID(), rooms: 1 }],
        }),
      ).expect(400);
      expect(hiddenHotel.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'hotels.0.hotelId' })]),
      );

      const hiddenVehicle = await postQuote(
        quoteBody({
          requestType: 'transport',
          hotels: [],
          vehicles: [{ vehicleId: archivedVehicle.id, vehicles: 1 }],
        }),
      ).expect(400);
      expect(hiddenVehicle.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'vehicles.0.vehicleId' })]),
      );
    });

    it('AC-5 hides a hotel whose destination is unpublished', async () => {
      const hiddenDestination = await createDestination(prisma, { isPublished: false });
      const hotel = await createHotel(prisma, hiddenDestination.id);
      const roomType = await createHotelRoomType(prisma, hotel.id);

      const response = await postQuote(
        quoteBody({
          requestType: 'hotel',
          hotels: [{ hotelId: hotel.id, roomTypeId: roomType.id, rooms: 1 }],
        }),
      ).expect(400);

      expect(response.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'hotels.0.hotelId' })]),
      );
    });

    it('AC-6 normalizes the phone before the duplicate check', async () => {
      const trip = await createTrip(prisma);
      const start = daysFromToday(10);
      const end = daysFromToday(14);

      await postQuote(
        quoteBody({
          tripId: trip.id,
          travelStartDate: start,
          travelEndDate: end,
          phoneNumber: '0300 1234567',
        }),
      ).expect(201);

      await postQuote(
        quoteBody({
          tripId: trip.id,
          travelStartDate: start,
          travelEndDate: end,
          countryCode: '92',
          phoneNumber: '923001234567',
          submissionKey: randomUUID(),
        }),
      ).expect(409);
    });

    it('AC-7 refuses a duplicate trip request and writes one system note', async () => {
      const trip = await createTrip(prisma);
      const start = daysFromToday(10);
      const end = daysFromToday(14);

      const first = await postQuote(
        quoteBody({ tripId: trip.id, travelStartDate: start, travelEndDate: end }),
      ).expect(201);

      const second = await postQuote(
        quoteBody({
          tripId: trip.id,
          travelStartDate: start,
          travelEndDate: end,
          submissionKey: randomUUID(),
        }),
      ).expect(409);

      expect(second.body).toEqual({
        statusCode: 409,
        message: expect.any(String),
        errors: [],
      });
      expect(second.body.message).not.toContain(first.body.data.leadId);

      expect(await prisma.lead.count()).toBe(1);
      const notes = await prisma.leadNote.findMany();
      expect(notes).toHaveLength(1);
      expect(notes[0]).toMatchObject({ authorId: null });
      expect(notes[0].text).toMatch(
        /^The customer sent the same request again on [A-Z][a-z]+ \d{1,2}(st|nd|rd|th), \d{4}$/,
      );
    });

    it('AC-7 matches a trip destination by text ignoring case and extra spaces', async () => {
      const start = daysFromToday(10);
      const end = daysFromToday(12);

      await postQuote(
        quoteBody({
          requestType: 'trip',
          destinationText: 'Hunza Valley',
          travelStartDate: start,
          travelEndDate: end,
        }),
      ).expect(201);

      await postQuote(
        quoteBody({
          requestType: 'trip',
          destinationText: '  hunza   valley ',
          travelStartDate: start,
          travelEndDate: end,
          submissionKey: randomUUID(),
        }),
      ).expect(409);
    });

    it('AC-7 matches a hotel request by a common hotel and check-in date', async () => {
      const destination = await createDestination(prisma);
      const firstHotel = await createHotel(prisma, destination.id);
      const secondHotel = await createHotel(prisma, destination.id);
      const firstRoom = await createHotelRoomType(prisma, firstHotel.id);
      const secondRoom = await createHotelRoomType(prisma, secondHotel.id);
      const checkIn = daysFromToday(10);
      const checkOut = daysFromToday(12);

      await postQuote(
        quoteBody({
          requestType: 'hotel',
          travelStartDate: checkIn,
          travelEndDate: checkOut,
          hotels: [
            { hotelId: firstHotel.id, roomTypeId: firstRoom.id, rooms: 1 },
            { hotelId: secondHotel.id, roomTypeId: secondRoom.id, rooms: 1 },
          ],
        }),
      ).expect(201);

      await postQuote(
        quoteBody({
          requestType: 'hotel',
          travelStartDate: checkIn,
          travelEndDate: checkOut,
          hotels: [{ hotelId: firstHotel.id, roomTypeId: firstRoom.id, rooms: 2 }],
          submissionKey: randomUUID(),
        }),
      ).expect(409);
    });

    it('AC-7 matches a transport request by a common vehicle and start date', async () => {
      const vehicle = await createVehicle(prisma);
      const start = daysFromToday(10);

      await postQuote(
        quoteBody({
          requestType: 'transport',
          travelStartDate: start,
          travelEndDate: daysFromToday(12),
          hotels: [],
          vehicles: [{ vehicleId: vehicle.id, vehicles: 1 }],
        }),
      ).expect(201);

      await postQuote(
        quoteBody({
          requestType: 'transport',
          travelStartDate: start,
          travelEndDate: daysFromToday(12),
          hotels: [],
          vehicles: [{ vehicleId: vehicle.id, vehicles: 2 }],
          submissionKey: randomUUID(),
        }),
      ).expect(409);
    });

    it('AC-7 lets a confirmed lead through and does not block a new request', async () => {
      const trip = await createTrip(prisma);
      const start = daysFromToday(10);
      const end = daysFromToday(12);

      await createLead(prisma, {
        status: 'confirmed',
        tripId: trip.id,
        phone: '+923001234567',
        travelStartDate: new Date(`${start}T00:00:00.000Z`),
        travelEndDate: new Date(`${end}T00:00:00.000Z`),
      });

      await postQuote(
        quoteBody({ tripId: trip.id, travelStartDate: start, travelEndDate: end }),
      ).expect(201);

      expect(await prisma.lead.count()).toBe(2);
    });

    it('AC-12 open statuses block a duplicate quote request', async () => {
      const trip = await createTrip(prisma);
      const start = daysFromToday(10);
      const end = daysFromToday(12);
      const openStatuses: LeadStatus[] = ['new', 'in_discussion', 'quoted', 'postponed'];

      for (const status of openStatuses) {
        await prisma.lead.deleteMany({});
        const existing = await createLead(prisma, {
          status,
          tripId: trip.id,
          phone: '+923001234567',
          travelStartDate: new Date(`${start}T00:00:00.000Z`),
          travelEndDate: new Date(`${end}T00:00:00.000Z`),
        });

        await postQuote(
          quoteBody({ tripId: trip.id, travelStartDate: start, travelEndDate: end }),
        ).expect(409);
        expect(await prisma.lead.count()).toBe(1);
        expect(await prisma.leadNote.count({ where: { leadId: existing.id } })).toBe(1);
      }
    });

    it('AC-12 finished statuses let a duplicate quote request through', async () => {
      const trip = await createTrip(prisma);
      const start = daysFromToday(10);
      const end = daysFromToday(12);
      const finishedStatuses: LeadStatus[] = [
        'confirmed',
        'no_response',
        'not_interested',
        'cancelled',
        'invalid',
      ];

      for (const status of finishedStatuses) {
        await prisma.lead.deleteMany({});
        await createLead(prisma, {
          status,
          tripId: trip.id,
          phone: '+923001234567',
          travelStartDate: new Date(`${start}T00:00:00.000Z`),
          travelEndDate: new Date(`${end}T00:00:00.000Z`),
        });

        await postQuote(
          quoteBody({ tripId: trip.id, travelStartDate: start, travelEndDate: end }),
        ).expect(201);
        expect(await prisma.lead.count()).toBe(2);
      }
    });

    it('AC-8 returns the first response for a retried submission_key', async () => {
      const trip = await createTrip(prisma);
      const body = quoteBody({ tripId: trip.id });

      const first = await postQuote(body).expect(201);
      const second = await postQuote(body).expect(201);

      expect(second.body.data.leadId).toBe(first.body.data.leadId);
      expect(second.body).toEqual(first.body);
      expect(second.body.data.addOnNote).toBe(ADD_ON_NOTE);
      expect(await prisma.lead.count()).toBe(1);
      expect(await prisma.leadNote.count()).toBe(0);
    });

    it('AC-10 creates at most one lead when identical requests race', async () => {
      const trip = await createTrip(prisma);
      const start = daysFromToday(10);
      const end = daysFromToday(14);
      const common = { tripId: trip.id, travelStartDate: start, travelEndDate: end };

      const responses = await Promise.all([
        postQuote(quoteBody({ ...common, submissionKey: randomUUID() })),
        postQuote(quoteBody({ ...common, submissionKey: randomUUID() })),
      ]);

      expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
      expect(await prisma.lead.count()).toBe(1);
    });

    it('AC-5 rejects an unpublished trip reference', async () => {
      const trip = await createTrip(prisma, { isPublished: false });
      const departure = await createDeparture(prisma, trip.id);

      const response = await postQuote(
        quoteBody({ tripId: trip.id, departureId: departure.id }),
      ).expect(400);

      expect(response.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'tripId' })]),
      );
    });
  });

  describe('M4-11 required city and preferred contact', () => {
    function fieldErrors(body: { errors?: { field: string }[] }): string[] {
      return (body.errors ?? []).map((error) => error.field);
    }

    it('AC-1 M4-11 refuses a quote request with no city', async () => {
      for (const requestType of ['trip', 'hotel', 'transport']) {
        const response = await postQuote(withoutField(quoteBody({ requestType }), 'city')).expect(
          400,
        );
        expect(response.body.message).toBe('Validation failed');
        expect(fieldErrors(response.body)).toContain('city');
      }
      expect(await prisma.lead.count()).toBe(0);
    });

    it('AC-2 M4-11 refuses a blank city', async () => {
      const trip = await createTrip(prisma, { title: 'Hunza Explorer' });
      const response = await postQuote(quoteBody({ tripId: trip.id, city: '   ' })).expect(400);
      expect(fieldErrors(response.body)).toContain('city');
      expect(await prisma.lead.count()).toBe(0);
    });

    it('AC-3 M4-11 refuses a missing or unknown preferred contact', async () => {
      const trip = await createTrip(prisma, { title: 'Hunza Explorer' });
      const missing = await postQuote(
        withoutField(quoteBody({ tripId: trip.id }), 'preferredContact'),
      ).expect(400);
      expect(fieldErrors(missing.body)).toContain('preferredContact');

      const unknown = await postQuote(
        quoteBody({ tripId: trip.id, preferredContact: 'email' }),
      ).expect(400);
      expect(fieldErrors(unknown.body)).toContain('preferredContact');
      expect(await prisma.lead.count()).toBe(0);
    });

    it('AC-4 M4-11 saves the trimmed city and the contact', async () => {
      const trip = await createTrip(prisma, { title: 'Hunza Explorer' });
      await postQuote(
        quoteBody({ tripId: trip.id, city: '  Lahore ', preferredContact: 'call' }),
      ).expect(201);

      const lead = await prisma.lead.findFirstOrThrow();
      expect(lead).toMatchObject({ city: 'Lahore', preferredContact: 'call' });
    });

    it('AC-5 M4-11 accepts a request with no email', async () => {
      const trip = await createTrip(prisma, { title: 'Hunza Explorer' });
      await postQuote(withoutField(quoteBody({ tripId: trip.id }), 'email')).expect(201);

      expect((await prisma.lead.findFirstOrThrow()).email).toBeNull();
    });

    it('AC-6 M4-11 contact form still needs neither field', async () => {
      await postContact(contactBody()).expect(201);

      const lead = await prisma.lead.findFirstOrThrow();
      expect(lead).toMatchObject({ city: null, preferredContact: 'whatsapp' });
    });

    it('AC-7 M4-11 OpenAPI marks city and contact required', async () => {
      const response = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
      const required: string[] = response.body.components.schemas.CreateQuoteRequestDto.required;

      expect(required).toEqual(expect.arrayContaining(['city', 'preferredContact']));
      expect(required).not.toContain('email');
    });
  });

  describe('M4-13 quick quote rules', () => {
    function notSure(requestType: string): Record<string, unknown> {
      // A hotel keeps check-in and check-out; transport keeps a pick-up date and days.
      const dates: Record<string, Record<string, unknown>> = {
        trip: { travelStartDate: undefined, travelEndDate: undefined },
        hotel: {},
        transport: { travelEndDate: undefined, days: 3 },
      };
      return quoteBody({ requestType, ...dates[requestType] });
    }

    it('AC-1 M4-13 saves a not-sure trip with no days and no dates', async () => {
      const response = await postQuote(notSure('trip')).expect(201);

      expect(response.body.data.addOnNote).toBe(ADD_ON_NOTE);
      const lead = await prisma.lead.findFirstOrThrow();
      expect(lead).toMatchObject({
        requestType: 'trip',
        tripId: null,
        destinationId: null,
        destinationText: null,
        travelStartDate: null,
        days: null,
      });
    });

    it('AC-2 M4-13 saves a trip with a start date and no days', async () => {
      const trip = await createTrip(prisma, { title: 'Hunza Explorer' });
      await postQuote(quoteBody({ tripId: trip.id, travelEndDate: undefined })).expect(201);

      expect((await prisma.lead.findFirstOrThrow()).days).toBeNull();
    });

    it('AC-3 and AC-8 M4-13 save a not-sure hotel with no hotel line and no add-on note', async () => {
      const response = await postQuote(quoteBody({ requestType: 'hotel' })).expect(201);

      expect(response.body.data).toEqual({ leadId: expect.any(String), requestType: 'hotel' });
      const lead = await prisma.lead.findFirstOrThrow();
      expect(lead).toMatchObject({ destinationId: null, destinationText: null });
      expect(await prisma.leadItem.count()).toBe(0);
    });

    it('AC-4 M4-13 saves a hotel line with no room count', async () => {
      const destination = await createDestination(prisma);
      const hotel = await createHotel(prisma, destination.id);
      await postQuote(quoteBody({ requestType: 'hotel', hotels: [{ hotelId: hotel.id }] })).expect(
        201,
      );

      const item = await prisma.leadItem.findFirstOrThrow();
      expect(item).toMatchObject({ kind: 'hotel', hotelId: hotel.id, rooms: null });
    });

    it('AC-5 and AC-8 M4-13 save a not-sure transport request with no add-on note', async () => {
      const response = await postQuote(notSure('transport')).expect(201);

      expect(response.body.data).toEqual({
        leadId: expect.any(String),
        requestType: 'transport',
      });
      expect(await prisma.leadItem.count()).toBe(0);
    });

    it('AC-6 M4-13 saves a vehicle line with no count', async () => {
      const vehicle = await createVehicle(prisma);
      await postQuote(
        quoteBody({ requestType: 'transport', vehicles: [{ vehicleId: vehicle.id }] }),
      ).expect(201);

      const item = await prisma.leadItem.findFirstOrThrow();
      expect(item).toMatchObject({ kind: 'vehicle', vehicleId: vehicle.id, vehicles: null });
    });

    it.each(['trip', 'hotel', 'transport'])(
      'AC-7 M4-13 refuses a repeated not-sure %s request and adds one note',
      async (requestType) => {
        await postQuote(notSure(requestType)).expect(201);
        const repeat = await postQuote(notSure(requestType)).expect(409);

        expect(repeat.body.message).toBe('This request is already with our team');
        expect(await prisma.lead.count()).toBe(1);
        expect(await prisma.leadNote.count({ where: { text: { contains: 'same request' } } })).toBe(
          1,
        );
      },
    );

    it('AC-7 M4-13 a transport lead with a vehicle does not block a not-sure one', async () => {
      const vehicle = await createVehicle(prisma);
      await postQuote(
        quoteBody({ ...notSure('transport'), vehicles: [{ vehicleId: vehicle.id, vehicles: 1 }] }),
      ).expect(201);

      await postQuote(notSure('transport')).expect(201);
    });
  });

  describe('POST /api/v1/public/contact', () => {
    it('AC-2 creates a general website lead from the contact form', async () => {
      const response = await postContact(contactBody()).expect(201);

      expect(response.body).toEqual({
        data: { leadId: expect.any(String), requestType: 'general' },
      });
      expect(response.body.data.addOnNote).toBeUndefined();

      const lead = await prisma.lead.findFirstOrThrow();
      expect(lead).toMatchObject({
        requestType: 'general',
        source: 'website',
        status: 'new',
        phone: '+923001234567',
        notes: 'Please call me back.',
        preferredContact: 'whatsapp',
      });
    });

    it('AC-7 does not duplicate-check contact messages', async () => {
      await postContact(contactBody()).expect(201);
      await postContact(contactBody()).expect(201);

      expect(await prisma.lead.count()).toBe(2);
    });
  });

  describe('M2-13 lead numbers', () => {
    /** The `YYMM` of the current Pakistan month (UTC+5), worked out independently. */
    function pakistanPeriod(): string {
      const local = new Date(Date.now() + 5 * 60 * 60 * 1000);
      const year = String(local.getUTCFullYear()).slice(2);
      const month = String(local.getUTCMonth() + 1).padStart(2, '0');
      return `${year}${month}`;
    }

    it('AC-1 a new lead gets the next lead number', async () => {
      const trip = await createTrip(prisma);
      const period = pakistanPeriod();

      const first = await postQuote(
        quoteBody({ tripId: trip.id, phoneNumber: '0300 1111111' }),
      ).expect(201);
      const second = await postContact(contactBody({ phoneNumber: '0300 2222222' })).expect(201);
      const third = await postQuote(
        quoteBody({ tripId: trip.id, phoneNumber: '0300 3333333' }),
      ).expect(201);

      const numberOf = async (id: string) =>
        (await prisma.lead.findUniqueOrThrow({ where: { id } })).leadNumber;
      expect(await numberOf(first.body.data.leadId as string)).toBe(`TV ${period}.1`);
      expect(await numberOf(second.body.data.leadId as string)).toBe(`TV ${period}.2`);
      expect(await numberOf(third.body.data.leadId as string)).toBe(`TV ${period}.3`);
      // The number is for staff: the public answer does not carry it.
      expect(first.body.data).not.toHaveProperty('leadNumber');
    });

    it('AC-2 two leads sent at once get different numbers', async () => {
      const trip = await createTrip(prisma);
      const period = pakistanPeriod();

      const responses = await Promise.all(
        ['1111111', '2222222', '3333333', '4444444'].map((digits) =>
          postQuote(quoteBody({ tripId: trip.id, phoneNumber: `0300 ${digits}` })),
        ),
      );
      for (const response of responses) {
        expect(response.status).toBe(201);
      }

      const leads = await prisma.lead.findMany({ select: { leadNumber: true } });
      expect(leads.map((lead) => lead.leadNumber).sort()).toEqual([
        `TV ${period}.1`,
        `TV ${period}.2`,
        `TV ${period}.3`,
        `TV ${period}.4`,
      ]);
    });

    it('AC-11 the duplicate-request note is a history note and uses no number', async () => {
      const trip = await createTrip(prisma);
      const period = pakistanPeriod();
      const body = quoteBody({ tripId: trip.id });

      await postQuote(body).expect(201);
      await postQuote({ ...body, submissionKey: randomUUID() }).expect(409);
      const next = await postQuote(
        quoteBody({ tripId: trip.id, phoneNumber: '0300 7777777' }),
      ).expect(201);

      const notes = await prisma.leadNote.findMany({ select: { text: true, kind: true } });
      expect(notes).toEqual([
        { text: expect.stringContaining('same request again'), kind: 'history' },
      ]);
      const lead = await prisma.lead.findUniqueOrThrow({ where: { id: next.body.data.leadId } });
      expect(lead.leadNumber).toBe(`TV ${period}.2`);
    });
  });

  describe('spam protection and shared public behavior', () => {
    it('AC-9 rejects a failed Turnstile token with the standard 400 shape', async () => {
      const response = await postQuote(
        quoteBody({ turnstileToken: 'invalid-turnstile-token' }),
      ).expect(400);

      expect(response.body.statusCode).toBe(400);
      expect(response.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'turnstileToken' })]),
      );
    });

    it('AC-9 rejects a filled honeypot', async () => {
      const response = await postContact(contactBody({ website: 'https://spam.example' })).expect(
        400,
      );

      expect(response.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'website' })]),
      );
    });

    it('AC-9 throttles the quote form after five requests per hour', async () => {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await postQuote(quoteBody({ requestType: 'general' })).expect(400);
      }

      const response = await postQuote(quoteBody({ requestType: 'general' })).expect(429);
      expect(response.body).toEqual({
        statusCode: 429,
        message: 'Too many requests',
        errors: [],
      });
    });

    it('AC-9 throttles per visitor IP behind the Render proxy', async () => {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await postQuote(quoteBody({ requestType: 'general' }))
          .set('x-forwarded-for', '203.0.113.10')
          .expect(400);
      }

      await postQuote(quoteBody({ requestType: 'general' }))
        .set('x-forwarded-for', '203.0.113.10')
        .expect(429);

      await postQuote(quoteBody({ requestType: 'general' }))
        .set('x-forwarded-for', '203.0.113.11')
        .expect(400);
    });

    it('keeps the request id, helmet headers and the five-per-hour limit header', async () => {
      const response = await postContact(contactBody())
        .set('x-request-id', 'trace-lead-capture')
        .expect(201);

      expect(response.headers['x-request-id']).toBe('trace-lead-capture');
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-ratelimit-limit']).toBe('5');
    });

    it('never writes the phone number or email into the request log', async () => {
      const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

      await postContact(
        contactBody({ email: 'ayesha@example.com', phoneNumber: '0300 9876543' }),
      ).expect(201);

      const lines = log.mock.calls.map((call) => String(call[0])).join('\n');
      expect(lines).not.toContain('+923009876543');
      expect(lines).not.toContain('ayesha@example.com');
    });

    it('AC-11 documents both endpoints and the form enums in OpenAPI', async () => {
      const response = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
      const paths = response.body.paths;

      expect(paths['/api/v1/public/quote-requests'].post.operationId).toBe(
        'createPublicQuoteRequest',
      );
      expect(paths['/api/v1/public/contact'].post.operationId).toBe('createPublicContactLead');

      const schemas = response.body.components.schemas;
      expect(schemas.CreateQuoteRequestDto.properties.requestType.enum).toEqual([
        'trip',
        'hotel',
        'transport',
      ]);
      expect(schemas.CreateQuoteRequestDto.properties.preferredContact.enum).toEqual([
        'whatsapp',
        'call',
      ]);
      expect(schemas.CreateQuoteRequestDto.properties.category.enum).toContain('families');
      expect(schemas.LeadCreatedDto.properties.addOnNote.type).toBe('string');
      expect(schemas.LeadCreatedDto.required ?? []).not.toContain('addOnNote');
    });
  });
});
