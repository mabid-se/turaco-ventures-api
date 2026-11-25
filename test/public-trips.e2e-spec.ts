import type { INestApplication } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/common/setup-app.js';
import type { PrismaClient } from './../src/generated/prisma/client.js';
import {
  createDeparture,
  createDestination,
  createTrip,
  createTripDay,
  createTripDayStop,
  createTripImage,
  createTripInclusion,
  linkTripDestination,
} from './factories/public-content.factory.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

/**
 * The shared test database lives in another region, so a test that creates
 * several rows and then calls the API can take longer than Vitest's 5s default.
 */
vi.setConfig({ testTimeout: 20_000 });

const FUTURE_DATE = new Date('2027-03-15T00:00:00.000Z');
const PAST_DATE = new Date('2020-01-01T00:00:00.000Z');

async function createApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  return app;
}

describe('Public trips (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;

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

  describe('GET /api/v1/public/trips', () => {
    it('AC-1 is public and returns an empty page in the standard list shape', async () => {
      const response = await request(app.getHttpServer()).get('/api/v1/public/trips').expect(200);

      expect(response.body).toEqual({
        data: [],
        meta: { page: 1, pageSize: 20, total: 0 },
      });
    });

    it('AC-1 returns the documented card fields', async () => {
      const trip = await createTrip(prisma, {
        title: 'Naran Weekend',
        slug: 'naran-weekend',
        categories: ['families', 'visitors_from_abroad'],
        type: 'scheduled',
        durationDays: 3,
        departureCities: ['Lahore', 'Islamabad'],
        scheduleLabel: 'Every Thursday',
        highlights: ['Saif-ul-Malook', 'Babusar views'],
        isFeatured: true,
      });
      await createTripImage(prisma, trip.id, 'https://cdn.example.com/naran.jpg', { sortOrder: 1 });

      const response = await request(app.getHttpServer()).get('/api/v1/public/trips').expect(200);

      expect(response.body.data).toHaveLength(1);
      expect(Object.keys(response.body.data[0]).sort()).toEqual([
        'bestSeason',
        'cardNote',
        'categories',
        'coverImageUrl',
        'defaultPrice',
        'departureCities',
        'durationDays',
        'highlights',
        'id',
        'isFeatured',
        'nextDeparture',
        'primaryDestination',
        'savings',
        'scheduleLabel',
        'slug',
        'startCity',
        'startingPrice',
        'title',
        'type',
      ]);
      expect(response.body.data[0]).toMatchObject({
        title: 'Naran Weekend',
        slug: 'naran-weekend',
        categories: ['families', 'visitors_from_abroad'],
        type: 'scheduled',
        durationDays: 3,
        departureCities: ['Lahore', 'Islamabad'],
        startCity: 'Lahore',
        scheduleLabel: 'Every Thursday',
        highlights: ['Saif-ul-Malook', 'Babusar views'],
        isFeatured: true,
        coverImageUrl: 'https://cdn.example.com/naran.jpg',
        defaultPrice: 50_000,
        startingPrice: 50_000,
        primaryDestination: null,
        bestSeason: null,
        nextDeparture: null,
        savings: null,
        cardNote: null,
      });
    });

    it('AC-1 returns the primary destination and skips hidden destinations', async () => {
      const draft = await createDestination(prisma, {
        name: 'Draft Place',
        slug: 'draft-place',
        sortOrder: 0,
        isPublished: false,
      });
      const archived = await createDestination(prisma, {
        name: 'Gone Place',
        slug: 'gone-place',
        sortOrder: 0,
        deletedAt: new Date('2026-01-01T00:00:00.000Z'),
      });
      const later = await createDestination(prisma, {
        name: 'Kaghan Valley',
        slug: 'kaghan-valley',
        region: 'khyber_pakhtunkhwa',
        sortOrder: 5,
      });
      const earlier = await createDestination(prisma, {
        name: 'Alpha Valley',
        slug: 'alpha-valley',
        region: 'gilgit_baltistan',
        sortOrder: 1,
      });
      const trip = await createTrip(prisma, { title: 'Northern Tour' });
      await linkTripDestination(prisma, trip.id, draft.id);
      await linkTripDestination(prisma, trip.id, archived.id);
      await linkTripDestination(prisma, trip.id, later.id);
      await linkTripDestination(prisma, trip.id, earlier.id);

      const response = await request(app.getHttpServer()).get('/api/v1/public/trips').expect(200);

      expect(response.body.data[0].primaryDestination).toEqual({
        name: 'Alpha Valley',
        slug: 'alpha-valley',
        region: 'gilgit_baltistan',
      });
    });

    it('AC-1 returns a null primary destination when every linked destination is hidden', async () => {
      const draft = await createDestination(prisma, {
        name: 'Draft Place',
        slug: 'draft-place',
        isPublished: false,
      });
      const trip = await createTrip(prisma, { title: 'Hidden destinations' });
      await linkTripDestination(prisma, trip.id, draft.id);

      const response = await request(app.getHttpServer()).get('/api/v1/public/trips').expect(200);

      expect(response.body.data[0].primaryDestination).toBeNull();
    });

    it('AC-2, AC-5 and AC-7 return bestSeason and cardNote on the list and detail', async () => {
      await createTrip(prisma, {
        slug: 'with-card-text',
        title: 'With card text',
        bestSeason: 'May–Sep',
        cardNote: 'Custom groups of 10 or more',
      });
      await createTrip(prisma, { slug: 'without-card-text', title: 'Without card text' });

      const listResponse = await request(app.getHttpServer())
        .get('/api/v1/public/trips')
        .expect(200);

      const withText = listResponse.body.data.find(
        (item: { slug: string }) => item.slug === 'with-card-text',
      );
      const withoutText = listResponse.body.data.find(
        (item: { slug: string }) => item.slug === 'without-card-text',
      );

      expect(withText).toMatchObject({
        bestSeason: 'May–Sep',
        cardNote: 'Custom groups of 10 or more',
      });
      expect(withoutText).toMatchObject({ bestSeason: null, cardNote: null });

      const detailResponse = await request(app.getHttpServer())
        .get('/api/v1/public/trips/with-card-text')
        .expect(200);

      expect(detailResponse.body.data).toMatchObject({
        bestSeason: 'May–Sep',
        cardNote: 'Custom groups of 10 or more',
      });
    });

    it('AC-3 returns the earliest future scheduled departure', async () => {
      const trip = await createTrip(prisma, {
        title: 'Next departure trip',
        isPricePublic: true,
        basePrice: 50_000,
      });
      await createDeparture(prisma, trip.id, {
        startDate: new Date('2027-03-20T00:00:00.000Z'),
      });
      await createDeparture(prisma, trip.id, {
        startDate: new Date('2027-03-15T00:00:00.000Z'),
        priceOverride: 45_000,
      });
      await createDeparture(prisma, trip.id, {
        startDate: new Date('2027-03-10T00:00:00.000Z'),
        status: 'cancelled',
      });
      await createDeparture(prisma, trip.id, {
        startDate: new Date('2027-03-11T00:00:00.000Z'),
        status: 'completed',
      });
      await createDeparture(prisma, trip.id, { startDate: PAST_DATE, status: 'scheduled' });

      const response = await request(app.getHttpServer()).get('/api/v1/public/trips').expect(200);

      expect(response.body.data[0].nextDeparture).toEqual({
        startDate: '2027-03-15',
        price: 45_000,
      });
    });

    it('AC-3 hides the next departure price when the trip price is hidden', async () => {
      const trip = await createTrip(prisma, {
        title: 'Hidden next departure',
        isPricePublic: false,
        basePrice: 50_000,
      });
      await createDeparture(prisma, trip.id, {
        startDate: new Date('2027-03-15T00:00:00.000Z'),
        priceOverride: 45_000,
      });

      const response = await request(app.getHttpServer()).get('/api/v1/public/trips').expect(200);

      expect(response.body.data[0].nextDeparture).toEqual({
        startDate: '2027-03-15',
        price: null,
      });
    });

    it('AC-4 returns savings when the starting price is lower and the price is public', async () => {
      const trip = await createTrip(prisma, {
        title: 'Discounted trip',
        isPricePublic: true,
        basePrice: 50_000,
      });
      await createDeparture(prisma, trip.id, {
        startDate: FUTURE_DATE,
        priceOverride: 45_000,
      });

      const response = await request(app.getHttpServer()).get('/api/v1/public/trips').expect(200);

      expect(response.body.data[0]).toMatchObject({
        defaultPrice: 50_000,
        startingPrice: 45_000,
        savings: 5_000,
      });
    });

    it('AC-4 returns null savings when the starting price is not lower or the price is hidden', async () => {
      await createTrip(prisma, { title: 'No discount', isPricePublic: true, basePrice: 50_000 });
      const hidden = await createTrip(prisma, {
        title: 'Hidden discount',
        isPricePublic: false,
        basePrice: 50_000,
      });
      await createDeparture(prisma, hidden.id, {
        startDate: FUTURE_DATE,
        priceOverride: 45_000,
      });

      const response = await request(app.getHttpServer()).get('/api/v1/public/trips').expect(200);

      const noDiscount = response.body.data.find(
        (item: { title: string }) => item.title === 'No discount',
      );
      const hiddenDiscount = response.body.data.find(
        (item: { title: string }) => item.title === 'Hidden discount',
      );

      expect(noDiscount.savings).toBeNull();
      expect(hiddenDiscount.savings).toBeNull();
    });

    it('AC-2 excludes unpublished and archived trips', async () => {
      await createTrip(prisma, { title: 'Published' });
      await createTrip(prisma, { title: 'Unpublished', isPublished: false });
      await createTrip(prisma, { title: 'Archived', deletedAt: new Date() });

      const response = await request(app.getHttpServer()).get('/api/v1/public/trips').expect(200);

      expect(response.body.data.map((item: { title: string }) => item.title)).toEqual([
        'Published',
      ]);
      expect(response.body.meta.total).toBe(1);
    });

    it('AC-3 filters by category', async () => {
      await createTrip(prisma, { title: 'For families', categories: ['families'] });
      await createTrip(prisma, { title: 'For students', categories: ['students'] });

      const response = await request(app.getHttpServer())
        .get('/api/v1/public/trips')
        .query({ category: 'students' })
        .expect(200);

      expect(response.body.data.map((item: { title: string }) => item.title)).toEqual([
        'For students',
      ]);
    });

    it('AC-3 filters by type and keeps both trips in each filter', async () => {
      await createTrip(prisma, { title: 'Scheduled', type: 'scheduled' });
      await createTrip(prisma, { title: 'Flexible', type: 'flexible' });
      await createTrip(prisma, { title: 'Both', type: 'both' });

      const flexible = await request(app.getHttpServer())
        .get('/api/v1/public/trips')
        .query({ type: 'flexible' })
        .expect(200);

      expect(flexible.body.data.map((item: { title: string }) => item.title).sort()).toEqual([
        'Both',
        'Flexible',
      ]);

      const scheduled = await request(app.getHttpServer())
        .get('/api/v1/public/trips')
        .query({ type: 'scheduled' })
        .expect(200);

      expect(scheduled.body.data.map((item: { title: string }) => item.title).sort()).toEqual([
        'Both',
        'Scheduled',
      ]);

      const both = await request(app.getHttpServer())
        .get('/api/v1/public/trips')
        .query({ type: 'both' })
        .expect(200);

      expect(both.body.data.map((item: { title: string }) => item.title)).toEqual(['Both']);
    });

    it('AC-7 sorts by next departure when asked', async () => {
      const later = await createTrip(prisma, { title: 'Later', sortOrder: 0 });
      const sooner = await createTrip(prisma, { title: 'Sooner', sortOrder: 5 });
      const noDeparture = await createTrip(prisma, { title: 'No departure', sortOrder: 1 });
      await createDeparture(prisma, later.id, {
        startDate: new Date('2027-04-15T00:00:00.000Z'),
      });
      await createDeparture(prisma, sooner.id, {
        startDate: new Date('2027-03-15T00:00:00.000Z'),
      });

      const sorted = await request(app.getHttpServer())
        .get('/api/v1/public/trips')
        .query({ sort: 'next_departure' })
        .expect(200);

      expect(sorted.body.data.map((item: { title: string }) => item.title)).toEqual([
        'Sooner',
        'Later',
        'No departure',
      ]);
      expect(sorted.body.meta.total).toBe(3);

      const unsorted = await request(app.getHttpServer()).get('/api/v1/public/trips').expect(200);
      expect(unsorted.body.data.map((item: { title: string }) => item.title)).toEqual([
        'Later',
        'No departure',
        'Sooner',
      ]);
      expect(noDeparture.id).toBeDefined();
    });

    it('AC-3 filters by destination slug', async () => {
      const hunza = await createDestination(prisma, { name: 'Hunza', slug: 'hunza-valley' });
      const swat = await createDestination(prisma, { name: 'Swat', slug: 'swat-valley' });
      const hunzaTrip = await createTrip(prisma, { title: 'Hunza Tour' });
      const swatTrip = await createTrip(prisma, { title: 'Swat Tour' });
      await linkTripDestination(prisma, hunzaTrip.id, hunza.id);
      await linkTripDestination(prisma, swatTrip.id, swat.id);

      const response = await request(app.getHttpServer())
        .get('/api/v1/public/trips')
        .query({ destinationSlug: 'hunza-valley' })
        .expect(200);

      expect(response.body.data.map((item: { title: string }) => item.title)).toEqual([
        'Hunza Tour',
      ]);
    });

    it('AC-3 filters by featured', async () => {
      await createTrip(prisma, { title: 'Featured', isFeatured: true });
      await createTrip(prisma, { title: 'Ordinary', isFeatured: false });

      const response = await request(app.getHttpServer())
        .get('/api/v1/public/trips')
        .query({ featured: true })
        .expect(200);

      expect(response.body.data.map((item: { title: string }) => item.title)).toEqual(['Featured']);
    });

    it('AC-4 returns null prices when the trip price is hidden', async () => {
      const trip = await createTrip(prisma, {
        title: 'Hidden price',
        isPricePublic: false,
        basePrice: 50_000,
      });
      await createDeparture(prisma, trip.id, { startDate: FUTURE_DATE, priceOverride: 45_000 });

      const response = await request(app.getHttpServer()).get('/api/v1/public/trips').expect(200);

      expect(response.body.data[0]).toMatchObject({
        defaultPrice: null,
        startingPrice: null,
      });
    });

    it('AC-5 returns default and starting prices when the trip price is public', async () => {
      const trip = await createTrip(prisma, {
        title: 'Public price',
        isPricePublic: true,
        basePrice: 50_000,
      });
      await createDeparture(prisma, trip.id, { startDate: FUTURE_DATE, priceOverride: 45_000 });
      await createDeparture(prisma, trip.id, {
        startDate: new Date('2027-04-15T00:00:00.000Z'),
        priceOverride: 55_000,
      });

      const response = await request(app.getHttpServer()).get('/api/v1/public/trips').expect(200);

      expect(response.body.data[0]).toMatchObject({
        defaultPrice: 50_000,
        startingPrice: 45_000,
      });
    });

    it('AC-6 paginates with page and pageSize and reports the total', async () => {
      for (const title of ['One', 'Two', 'Three', 'Four', 'Five']) {
        await createTrip(prisma, { title, sortOrder: 0 });
      }

      const response = await request(app.getHttpServer())
        .get('/api/v1/public/trips')
        .query({ page: 2, pageSize: 2 })
        .expect(200);

      expect(response.body.meta).toEqual({ page: 2, pageSize: 2, total: 5 });
      expect(response.body.data).toHaveLength(2);
    });

    it('AC-7 orders featured trips by sort order then title', async () => {
      await createTrip(prisma, { title: 'Zebra', isFeatured: true, sortOrder: 1 });
      await createTrip(prisma, { title: 'Alpha', isFeatured: true, sortOrder: 1 });
      await createTrip(prisma, { title: 'First', isFeatured: true, sortOrder: 0 });

      const response = await request(app.getHttpServer())
        .get('/api/v1/public/trips')
        .query({ featured: true })
        .expect(200);

      expect(response.body.data.map((item: { title: string }) => item.title)).toEqual([
        'First',
        'Alpha',
        'Zebra',
      ]);
    });

    it('AC-11 rejects an unknown category with the standard 400 shape', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/public/trips')
        .query({ category: 'atlantis' })
        .expect(400);

      expect(response.body.statusCode).toBe(400);
      expect(response.body.message).toBe('Validation failed');
      expect(response.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'category' })]),
      );
    });

    it('AC-11 rejects an unknown type with the standard 400 shape', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/public/trips')
        .query({ type: 'daily' })
        .expect(400);

      expect(response.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'type' })]),
      );
    });

    it('AC-11 keeps the request id, helmet headers and throttling headers', async () => {
      const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

      const response = await request(app.getHttpServer())
        .get('/api/v1/public/trips')
        .set('x-request-id', 'trace-public-trips')
        .expect(200);

      expect(response.headers['x-request-id']).toBe('trace-public-trips');
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-ratelimit-limit']).toBeDefined();

      const line = log.mock.calls
        .map((call) => String(call[0]))
        .find((message) => message.includes('/api/v1/public/trips'));

      expect(line).toContain('200');
      expect(line).toContain('requestId=trace-public-trips');
    });
  });

  describe('GET /api/v1/public/trips/:slug', () => {
    it('AC-8 returns the trip with images, itinerary, inclusions and future departures', async () => {
      const destination = await createDestination(prisma, {
        name: 'Hunza Valley',
        slug: 'hunza-valley',
        summary: 'Forts and views',
      });
      const trip = await createTrip(prisma, {
        title: 'Hunza Five Days',
        slug: 'hunza-five-days',
        description: 'The full Hunza package.',
        categories: ['families', 'honeymoon'],
        type: 'both',
        durationDays: 5,
        departureCities: ['Islamabad', 'Gilgit'],
        scheduleLabel: 'Every Thursday',
        highlights: ['Baltit Fort', 'Attabad Lake'],
        basePrice: 80_000,
        isPricePublic: true,
      });
      await linkTripDestination(prisma, trip.id, destination.id);
      await createTripImage(prisma, trip.id, 'https://cdn.example.com/second.jpg', {
        sortOrder: 2,
        caption: 'Attabad Lake',
      });
      await createTripImage(prisma, trip.id, 'https://cdn.example.com/first.jpg', {
        sortOrder: 1,
        caption: 'Karimabad',
      });
      const secondDay = await createTripDay(prisma, trip.id, {
        dayNumber: 2,
        title: 'Attabad Lake',
        details: 'Boat ride and lunch.',
        meals: ['breakfast', 'dinner'],
        overnightPlace: 'Karimabad',
        travelTime: 'About 2 hours on the road',
      });
      await createTripDayStop(prisma, secondDay.id, {
        time: '09:00',
        label: 'Boat ride on Attabad Lake',
        sortOrder: 1,
      });
      await createTripDayStop(prisma, secondDay.id, {
        time: '07:30',
        label: 'Breakfast at the hotel',
        sortOrder: 0,
      });
      await createTripDay(prisma, trip.id, {
        dayNumber: 1,
        title: 'Arrival',
        details: 'Drive to Hunza.',
        meals: ['breakfast'],
      });
      await createTripInclusion(prisma, trip.id, {
        text: 'Transport from Islamabad',
        kind: 'included',
        sortOrder: 0,
      });
      await createTripInclusion(prisma, trip.id, {
        text: 'Lunch on the road',
        kind: 'excluded',
        sortOrder: 1,
      });
      const futureDeparture = await createDeparture(prisma, trip.id, {
        startDate: FUTURE_DATE,
        seatsTotal: 20,
        seatsTaken: 4,
        priceOverride: 75_000,
      });
      const plainDeparture = await createDeparture(prisma, trip.id, {
        startDate: new Date('2027-04-15T00:00:00.000Z'),
        priceOverride: null,
      });

      const response = await request(app.getHttpServer())
        .get('/api/v1/public/trips/hunza-five-days')
        .expect(200);

      const data = response.body.data;
      expect(data).toMatchObject({
        title: 'Hunza Five Days',
        slug: 'hunza-five-days',
        description: 'The full Hunza package.',
        categories: ['families', 'honeymoon'],
        type: 'both',
        durationDays: 5,
        departureCities: ['Islamabad', 'Gilgit'],
        startCity: 'Islamabad',
        scheduleLabel: 'Every Thursday',
        highlights: ['Baltit Fort', 'Attabad Lake'],
        defaultPrice: 80_000,
        startingPrice: 75_000,
      });
      expect(data.destinations).toEqual([
        {
          id: destination.id,
          name: 'Hunza Valley',
          slug: 'hunza-valley',
          region: 'gilgit_baltistan',
          summary: 'Forts and views',
        },
      ]);
      expect(data.images).toEqual([
        {
          id: expect.any(String),
          url: 'https://cdn.example.com/first.jpg',
          sortOrder: 1,
          caption: 'Karimabad',
        },
        {
          id: expect.any(String),
          url: 'https://cdn.example.com/second.jpg',
          sortOrder: 2,
          caption: 'Attabad Lake',
        },
      ]);
      expect(data.itineraryDays.map((day: { dayNumber: number }) => day.dayNumber)).toEqual([1, 2]);
      expect(data.itineraryDays[0].stops).toEqual([]);
      expect(data.itineraryDays[1]).toMatchObject({
        title: 'Attabad Lake',
        details: 'Boat ride and lunch.',
        meals: ['breakfast', 'dinner'],
        overnightPlace: 'Karimabad',
        travelTime: 'About 2 hours on the road',
      });
      expect(data.itineraryDays[1].stops).toEqual([
        { id: expect.any(String), time: '07:30', label: 'Breakfast at the hotel' },
        { id: expect.any(String), time: '09:00', label: 'Boat ride on Attabad Lake' },
      ]);
      expect(data.inclusions).toEqual([
        { id: expect.any(String), text: 'Transport from Islamabad', kind: 'included' },
        { id: expect.any(String), text: 'Lunch on the road', kind: 'excluded' },
      ]);
      expect(data.departures).toEqual([
        {
          id: futureDeparture.id,
          startDate: '2027-03-15',
          seatsTotal: 20,
          seatsTaken: 4,
          status: 'scheduled',
          departurePrice: 75_000,
        },
        {
          id: plainDeparture.id,
          startDate: '2027-04-15',
          seatsTotal: 20,
          seatsTaken: 0,
          status: 'scheduled',
          departurePrice: 80_000,
        },
      ]);
    });

    it('AC-8 returns only future scheduled departures', async () => {
      const trip = await createTrip(prisma, { slug: 'future-only', isPricePublic: true });
      await createDeparture(prisma, trip.id, { startDate: FUTURE_DATE, status: 'scheduled' });
      await createDeparture(prisma, trip.id, { startDate: FUTURE_DATE, status: 'cancelled' });
      await createDeparture(prisma, trip.id, { startDate: FUTURE_DATE, status: 'completed' });
      await createDeparture(prisma, trip.id, { startDate: PAST_DATE, status: 'scheduled' });

      const response = await request(app.getHttpServer())
        .get('/api/v1/public/trips/future-only')
        .expect(200);

      expect(response.body.data.departures).toHaveLength(1);
      expect(response.body.data.departures[0]).toMatchObject({
        startDate: '2027-03-15',
        status: 'scheduled',
      });
    });

    it('AC-4 returns null prices on the detail when the trip price is hidden', async () => {
      const trip = await createTrip(prisma, {
        slug: 'hidden-detail',
        isPricePublic: false,
        basePrice: 50_000,
      });
      await createDeparture(prisma, trip.id, { startDate: FUTURE_DATE, priceOverride: 45_000 });

      const response = await request(app.getHttpServer())
        .get('/api/v1/public/trips/hidden-detail')
        .expect(200);

      expect(response.body.data).toMatchObject({
        defaultPrice: null,
        startingPrice: null,
      });
      expect(response.body.data.departures[0]).toMatchObject({ departurePrice: null });
    });

    it('AC-9 returns 404 for an unknown slug', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/public/trips/does-not-exist')
        .expect(404);

      expect(response.body.statusCode).toBe(404);
      expect(response.body.errors).toEqual([]);
    });

    it('AC-9 returns 404 for an unpublished or archived trip', async () => {
      await createTrip(prisma, { slug: 'draft-trip', isPublished: false });
      await createTrip(prisma, { slug: 'gone-trip', deletedAt: new Date() });

      await request(app.getHttpServer()).get('/api/v1/public/trips/draft-trip').expect(404);
      await request(app.getHttpServer()).get('/api/v1/public/trips/gone-trip').expect(404);
    });
  });

  it('AC-10 documents both endpoints and the filter enums in the OpenAPI document', async () => {
    const response = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const paths = response.body.paths;

    expect(paths['/api/v1/public/trips'].get.summary).toBeDefined();
    expect(paths['/api/v1/public/trips/{slug}'].get.summary).toBeDefined();

    const listParameters = paths['/api/v1/public/trips'].get.parameters as Array<{
      name: string;
      schema?: { enum?: string[] };
    }>;

    expect(listParameters.find((parameter) => parameter.name === 'category')?.schema?.enum).toEqual(
      [
        'students',
        'families',
        'honeymoon',
        'friends_and_solo',
        'corporate',
        'visitors_from_abroad',
        'custom',
      ],
    );
    expect(listParameters.find((parameter) => parameter.name === 'type')?.schema?.enum).toEqual([
      'scheduled',
      'flexible',
      'both',
    ]);
    expect(listParameters.find((parameter) => parameter.name === 'sort')?.schema?.enum).toEqual([
      'next_departure',
    ]);
  });
});
