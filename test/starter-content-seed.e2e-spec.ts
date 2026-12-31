import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/common/setup-app.js';
import { TurnstileVerifier } from './../src/common/turnstile/turnstile.service.js';
import type { PrismaClient } from './../src/generated/prisma/client.js';
import { seedStarterContent } from './../src/prisma/starter-content/starter-content-seed.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const VALID_TOKEN = 'valid-turnstile-token';

const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;

type CaptionedRow = { images: Array<{ caption: string | null }> };

function expectCaptionedImages(rows: readonly CaptionedRow[]): void {
  for (const row of rows) {
    for (const image of row.images) {
      expect(image.caption).not.toBeNull();
    }
  }
}

type TimedStopRow = { days: Array<{ stops: Array<{ time: string }> }> };

function expectTimedDayStops(trips: readonly TimedStopRow[]): void {
  for (const trip of trips) {
    for (const day of trip.days) {
      expect(day.stops.length).toBeGreaterThan(0);
      for (const stop of day.stops) {
        expect(stop.time).toMatch(HH_MM);
      }
    }
  }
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

async function tableCounts(prisma: PrismaClient) {
  const [
    destinations,
    destinationImages,
    attractions,
    trips,
    tripDestinations,
    tripDays,
    tripDayStops,
    tripInclusions,
    tripImages,
    departures,
    hotels,
    hotelImages,
    hotelRoomTypes,
    hotelRates,
    vehicles,
    vehicleImages,
    vehicleRates,
  ] = await Promise.all([
    prisma.destination.count(),
    prisma.destinationImage.count(),
    prisma.attraction.count(),
    prisma.trip.count(),
    prisma.tripDestination.count(),
    prisma.tripDay.count(),
    prisma.tripDayStop.count(),
    prisma.tripInclusion.count(),
    prisma.tripImage.count(),
    prisma.departure.count(),
    prisma.hotel.count(),
    prisma.hotelImage.count(),
    prisma.hotelRoomType.count(),
    prisma.hotelRate.count(),
    prisma.vehicle.count(),
    prisma.vehicleImage.count(),
    prisma.vehicleRate.count(),
  ]);

  return {
    destinations,
    destinationImages,
    attractions,
    trips,
    tripDestinations,
    tripDays,
    tripDayStops,
    tripInclusions,
    tripImages,
    departures,
    hotels,
    hotelImages,
    hotelRoomTypes,
    hotelRates,
    vehicles,
    vehicleImages,
    vehicleRates,
  };
}

describe('Starter content seed (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    await seedStarterContent(prisma);
    app = await createApp();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  function get(path: string) {
    return request(app.getHttpServer()).get(`/api/v1/public${path}`);
  }

  it('AC-1 reruns without duplicates and leaves non-seed rows untouched', async () => {
    const destination = await prisma.destination.findFirstOrThrow({
      where: { isPublished: true },
    });
    const manual = await prisma.hotel.create({
      data: {
        destinationId: destination.id,
        name: 'Serena Hunza',
        slug: 'serena-hunza-by-hand',
        address: 'Manual row outside the seed key set',
        isPublished: false,
      },
    });

    const before = await tableCounts(prisma);
    await seedStarterContent(prisma);
    const after = await tableCounts(prisma);

    expect(after).toEqual(before);

    const untouched = await prisma.hotel.findUniqueOrThrow({ where: { id: manual.id } });
    expect(untouched.name).toBe('Serena Hunza');
    expect(untouched.address).toBe('Manual row outside the seed key set');
    expect(untouched.isPublished).toBe(false);
  });

  it('AC-2 seeds featured and non-featured destinations and trips with enough volume', async () => {
    const destinations = await get('/destinations').expect(200);
    const featuredDestinations = await get('/destinations?featured=true').expect(200);
    const otherDestinations = await get('/destinations?featured=false').expect(200);
    const trips = await get('/trips').expect(200);
    const featuredTrips = await get('/trips?featured=true').expect(200);
    const otherTrips = await get('/trips?featured=false').expect(200);
    const hotels = await get('/hotels').expect(200);
    const vehicles = await get('/vehicles').expect(200);

    for (const total of [
      destinations.body.meta.total,
      trips.body.meta.total,
      hotels.body.meta.total,
      vehicles.body.meta.total,
    ]) {
      expect(total).toBeGreaterThanOrEqual(5);
      expect(total).toBeLessThanOrEqual(10);
    }

    const featuredDestinationItems = featuredDestinations.body.data as Array<{
      isFeatured: boolean;
    }>;
    const otherDestinationItems = otherDestinations.body.data as Array<{ isFeatured: boolean }>;
    const featuredTripItems = featuredTrips.body.data as Array<{ isFeatured: boolean }>;
    const otherTripItems = otherTrips.body.data as Array<{ isFeatured: boolean }>;

    expect(featuredDestinationItems.length).toBeGreaterThan(0);
    expect(otherDestinationItems.length).toBeGreaterThan(0);
    expect(featuredDestinationItems.every((item) => item.isFeatured)).toBe(true);
    expect(otherDestinationItems.every((item) => item.isFeatured === false)).toBe(true);

    expect(featuredTripItems.length).toBeGreaterThan(0);
    expect(otherTripItems.length).toBeGreaterThan(0);
    expect(featuredTripItems.every((item) => item.isFeatured)).toBe(true);
    expect(otherTripItems.every((item) => item.isFeatured === false)).toBe(true);
  });

  it('AC-3 seeds visible and hidden prices for trips, hotels and vehicles', async () => {
    const trips = await get('/trips').expect(200);
    const hotelList = await get('/hotels').expect(200);
    const vehicleList = await get('/vehicles').expect(200);

    const tripItems = trips.body.data as Array<{ defaultPrice: number | null }>;
    const hotelItems = hotelList.body.data as Array<{ startingPrice: number | null }>;
    const vehicleItems = vehicleList.body.data as Array<{ startingPrice: number | null }>;

    const tripPrices = tripItems.map((trip) => trip.defaultPrice);
    expect(tripPrices.some((price) => price === null)).toBe(true);
    expect(tripPrices.some((price) => typeof price === 'number')).toBe(true);

    const hotelPrices = hotelItems.map((hotel) => hotel.startingPrice);
    expect(hotelPrices.some((price) => price === null)).toBe(true);
    expect(hotelPrices.some((price) => typeof price === 'number')).toBe(true);

    const vehiclePrices = vehicleItems.map((vehicle) => vehicle.startingPrice);
    expect(vehiclePrices.some((price) => price === null)).toBe(true);
    expect(vehiclePrices.some((price) => typeof price === 'number')).toBe(true);
  });

  it('AC-4 gives every published hotel and vehicle 3-6 ordered images', async () => {
    const hotels = await prisma.hotel.findMany({
      where: { isPublished: true, deletedAt: null },
      include: { images: { where: { deletedAt: null } } },
    });
    const vehicles = await prisma.vehicle.findMany({
      where: { isPublished: true, deletedAt: null },
      include: { images: { where: { deletedAt: null } } },
    });

    expect(hotels.length).toBeGreaterThan(0);
    expect(vehicles.length).toBeGreaterThan(0);

    for (const hotel of hotels) {
      expect(hotel.images.length).toBeGreaterThanOrEqual(3);
      expect(hotel.images.length).toBeLessThanOrEqual(6);
      expect(new Set(hotel.images.map((image) => image.sortOrder)).size).toBe(hotel.images.length);
    }

    for (const vehicle of vehicles) {
      expect(vehicle.images.length).toBeGreaterThanOrEqual(3);
      expect(vehicle.images.length).toBeLessThanOrEqual(6);
      expect(new Set(vehicle.images.map((image) => image.sortOrder)).size).toBe(
        vehicle.images.length,
      );
    }

    const hotelList = await get('/hotels').expect(200);
    const vehicleList = await get('/vehicles').expect(200);
    const hotelItems = hotelList.body.data as Array<{ coverImageUrl: string | null }>;
    const vehicleItems = vehicleList.body.data as Array<{ coverImageUrl: string | null }>;
    expect(hotelItems.every((hotel) => typeof hotel.coverImageUrl === 'string')).toBe(true);
    expect(vehicleItems.every((vehicle) => typeof vehicle.coverImageUrl === 'string')).toBe(true);
  });

  it('AC-5 links destinations, trips, departures, hotels, room types, rates and vehicles', async () => {
    const trips = await prisma.trip.findMany({
      where: { isPublished: true, deletedAt: null },
      include: {
        destinations: true,
        days: true,
        inclusions: true,
        departures: true,
        images: true,
      },
    });
    expect(trips.length).toBeGreaterThan(0);

    for (const trip of trips) {
      expect(trip.destinations.length).toBeGreaterThan(0);
      expect(trip.days).toHaveLength(trip.durationDays);
      expect(trip.inclusions.length).toBeGreaterThan(0);
      expect(trip.departures.length).toBeGreaterThan(0);
      expect(trip.images.length).toBeGreaterThan(0);
    }

    const hotels = await prisma.hotel.findMany({
      where: {
        isPublished: true,
        deletedAt: null,
        destination: { isPublished: true, deletedAt: null },
      },
      include: { destination: true, roomTypes: { include: { rates: true } } },
    });
    expect(hotels.length).toBeGreaterThan(0);

    for (const hotel of hotels) {
      expect(hotel.destination.isPublished).toBe(true);
      expect(hotel.roomTypes.length).toBeGreaterThan(0);
      for (const roomType of hotel.roomTypes) {
        expect(roomType.rates.length).toBeGreaterThan(0);
      }
    }

    const vehicles = await prisma.vehicle.findMany({
      where: { isPublished: true, deletedAt: null },
      include: { rates: true },
    });
    expect(vehicles.length).toBeGreaterThan(0);
    for (const vehicle of vehicles) {
      expect(vehicle.rates.length).toBeGreaterThan(0);
    }
  });

  it('AC-10 seeds season months, travel tips, image captions, attraction order and timed stops', async () => {
    const destinations = await prisma.destination.findMany({
      include: { images: true, attractions: true },
    });
    expect(destinations.length).toBeGreaterThan(0);
    for (const destination of destinations) {
      expect(destination.seasonMonths).toHaveLength(12);
      expect(destination.travelTips.length).toBeGreaterThan(0);
      for (const attraction of destination.attractions) {
        expect(attraction.sortOrder).toBeGreaterThanOrEqual(0);
      }
    }
    expectCaptionedImages(destinations);

    const trips = await prisma.trip.findMany({
      include: { images: true, days: { include: { stops: true } } },
    });
    expect(trips.length).toBeGreaterThan(0);
    expectCaptionedImages(trips);
    expectTimedDayStops(trips);

    const hotels = await prisma.hotel.findMany({ include: { images: true } });
    expectCaptionedImages(hotels);

    const vehicles = await prisma.vehicle.findMany({ include: { images: true } });
    expectCaptionedImages(vehicles);
  });

  it('AC-6 fills bestSeason and cardNote for the trip cards', async () => {
    const response = await get('/trips').expect(200);
    const trips = response.body.data as Array<{
      slug: string;
      bestSeason: string | null;
      cardNote: string | null;
    }>;

    expect(
      trips.some((trip) => typeof trip.bestSeason === 'string' && trip.bestSeason.length > 0),
    ).toBe(true);
    expect(
      trips.some((trip) => typeof trip.cardNote === 'string' && trip.cardNote.length > 0),
    ).toBe(true);
    expect(trips.some((trip) => trip.cardNote === null)).toBe(true);

    const withCardNote = trips.find((trip) => typeof trip.cardNote === 'string');
    expect(withCardNote).toBeDefined();
    if (withCardNote === undefined) {
      return;
    }

    const detail = await get(`/trips/${withCardNote.slug}`).expect(200);
    expect(detail.body.data.bestSeason).toBe(withCardNote.bestSeason);
    expect(detail.body.data.cardNote).toBe(withCardNote.cardNote);
  });

  it('AC-7 seeds a resolvable trip, departure, hotel, room type and vehicle chain', async () => {
    const trip = await prisma.trip.findFirstOrThrow({
      where: { slug: 'hunza-autumn-escape', isPublished: true, deletedAt: null },
      include: {
        departures: {
          where: { status: 'scheduled', deletedAt: null },
          orderBy: { startDate: 'asc' },
        },
      },
    });
    const departure = trip.departures[0];
    expect(departure).toBeDefined();
    if (departure === undefined) {
      return;
    }

    const hotel = await prisma.hotel.findFirstOrThrow({
      where: {
        isPublished: true,
        deletedAt: null,
        destination: { isPublished: true, deletedAt: null },
      },
      include: { roomTypes: { where: { deletedAt: null } } },
    });
    const roomType = hotel.roomTypes[0];
    expect(roomType).toBeDefined();
    if (roomType === undefined) {
      return;
    }

    const vehicle = await prisma.vehicle.findFirstOrThrow({
      where: { isPublished: true, deletedAt: null },
    });

    const body = {
      turnstileToken: VALID_TOKEN,
      submissionKey: randomUUID(),
      name: 'Seed Chain Tester',
      countryCode: '+92',
      phoneNumber: '0300 7654321',
      adults: 2,
      requestType: 'trip',
      tripId: trip.id,
      departureId: departure.id,
      travelStartDate: departure.startDate.toISOString().slice(0, 10),
      days: trip.durationDays,
      hotels: [{ hotelId: hotel.id, roomTypeId: roomType.id, rooms: 1 }],
      vehicles: [{ vehicleId: vehicle.id, vehicles: 1 }],
      city: 'Islamabad',
      preferredContact: 'whatsapp',
    };

    await request(app.getHttpServer()).post('/api/v1/public/quote-requests').send(body).expect(201);
  });

  it('AC-8 keeps seeded departures and rates valid for today', async () => {
    const trips = await get('/trips').expect(200);
    const visibleTrips = trips.body.data.filter(
      (trip: { defaultPrice: number | null }) => trip.defaultPrice !== null,
    );
    expect(visibleTrips.length).toBeGreaterThan(0);
    for (const trip of visibleTrips) {
      expect(trip.nextDeparture).not.toBeNull();
    }

    const hotelList = await get('/hotels').expect(200);
    expect(
      hotelList.body.data.some(
        (hotel: { startingPrice: number | null }) => hotel.startingPrice !== null,
      ),
    ).toBe(true);

    const vehicleList = await get('/vehicles').expect(200);
    expect(
      vehicleList.body.data.some(
        (vehicle: { startingPrice: number | null }) => vehicle.startingPrice !== null,
      ),
    ).toBe(true);
  });

  it('AC-9 keeps unpublished seed examples out of public responses', async () => {
    const destinations = await get('/destinations').expect(200);
    expect(
      destinations.body.data.some((item: { slug: string }) => item.slug === 'fairy-meadows'),
    ).toBe(false);
    await get('/destinations/fairy-meadows').expect(404);

    const trips = await get('/trips').expect(200);
    expect(
      trips.body.data.some((item: { slug: string }) => item.slug === 'fairy-meadows-trek'),
    ).toBe(false);
    await get('/trips/fairy-meadows-trek').expect(404);

    const hotels = await get('/hotels').expect(200);
    expect(
      hotels.body.data.some((item: { name: string }) => item.name === 'Fairy Meadows Eco Lodge'),
    ).toBe(false);
  });
});
