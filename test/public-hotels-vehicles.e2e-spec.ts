import type { INestApplication } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/common/setup-app.js';
import type { PrismaClient } from './../src/generated/prisma/client.js';
import {
  createDestination,
  createHotel,
  createHotelImage,
  createHotelRate,
  createHotelRoomType,
  createVehicle,
  createVehicleImage,
  createVehicleRate,
} from './factories/public-content.factory.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

/**
 * The shared test database lives in another region, so a test that creates
 * several rows and then calls the API can take longer than Vitest's 5s default.
 */
vi.setConfig({ testTimeout: 20_000 });

const DAY = 24 * 60 * 60 * 1000;

function daysFromToday(days: number): Date {
  return new Date(Date.now() + days * DAY);
}

async function createApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  return app;
}

describe('Public hotels and vehicles (e2e)', () => {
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

  describe('GET /api/v1/public/hotels', () => {
    it('AC-1 is public and returns an empty page in the standard list shape', async () => {
      const response = await request(app.getHttpServer()).get('/api/v1/public/hotels').expect(200);

      expect(response.body).toEqual({
        data: [],
        meta: { page: 1, pageSize: 20, total: 0 },
      });
    });

    it('AC-4 returns the documented hotel card fields', async () => {
      const destination = await createDestination(prisma, {
        name: 'Hunza Valley',
        slug: 'hunza-valley',
      });
      const hotel = await createHotel(prisma, destination.id, {
        name: 'Eagle Nest',
        address: 'Duikar, Hunza',
        starRating: 4,
        amenities: ['Wi-Fi', 'Breakfast'],
      });
      await createHotelImage(prisma, hotel.id, 'https://cdn.example.com/eagle.jpg', {
        sortOrder: 1,
        caption: 'Terrace',
      });
      const roomType = await createHotelRoomType(prisma, hotel.id, { name: 'Deluxe', capacity: 2 });
      await createHotelRate(prisma, roomType.id, { pricePerNight: 12_500 });

      const response = await request(app.getHttpServer()).get('/api/v1/public/hotels').expect(200);

      expect(response.body.data).toHaveLength(1);
      expect(Object.keys(response.body.data[0]).sort()).toEqual([
        'address',
        'amenities',
        'coverImageUrl',
        'destination',
        'id',
        'images',
        'name',
        'roomTypes',
        'starRating',
        'startingPrice',
      ]);
      expect(response.body.data[0]).toMatchObject({
        name: 'Eagle Nest',
        address: 'Duikar, Hunza',
        starRating: 4,
        amenities: ['Wi-Fi', 'Breakfast'],
        coverImageUrl: 'https://cdn.example.com/eagle.jpg',
        destination: { id: destination.id, name: 'Hunza Valley', slug: 'hunza-valley' },
      });
      expect(response.body.data[0].images).toEqual([
        {
          id: expect.any(String),
          url: 'https://cdn.example.com/eagle.jpg',
          sortOrder: 1,
          caption: 'Terrace',
        },
      ]);
      expect(response.body.data[0].roomTypes).toEqual([
        { id: roomType.id, name: 'Deluxe', capacity: 2 },
      ]);
    });

    it('AC-4 hides archived room types from the card', async () => {
      const destination = await createDestination(prisma);
      const hotel = await createHotel(prisma, destination.id);
      const active = await createHotelRoomType(prisma, hotel.id, { name: 'Active' });
      await createHotelRoomType(prisma, hotel.id, {
        name: 'Archived',
        deletedAt: new Date('2026-01-01T00:00:00.000Z'),
      });

      const response = await request(app.getHttpServer()).get('/api/v1/public/hotels').expect(200);

      expect(response.body.data[0].roomTypes).toEqual([
        { id: active.id, name: 'Active', capacity: 2 },
      ]);
    });

    it('AC-2 excludes unpublished and archived hotels and hotels under hidden destinations', async () => {
      const visible = await createDestination(prisma, { name: 'Visible', slug: 'visible' });
      const hidden = await createDestination(prisma, {
        name: 'Hidden',
        slug: 'hidden',
        isPublished: false,
      });
      const archived = await createDestination(prisma, {
        name: 'Archived',
        slug: 'archived',
        deletedAt: new Date(),
      });

      await createHotel(prisma, visible.id, { name: 'Published hotel' });
      await createHotel(prisma, visible.id, { name: 'Unpublished hotel', isPublished: false });
      await createHotel(prisma, visible.id, { name: 'Archived hotel', deletedAt: new Date() });
      await createHotel(prisma, hidden.id, { name: 'Hotel under hidden destination' });
      await createHotel(prisma, archived.id, { name: 'Hotel under archived destination' });

      const response = await request(app.getHttpServer()).get('/api/v1/public/hotels').expect(200);

      expect(response.body.data.map((item: { name: string }) => item.name)).toEqual([
        'Published hotel',
      ]);
      expect(response.body.meta.total).toBe(1);
    });

    it('AC-3 filters by destination slug and paginates with meta', async () => {
      const hunza = await createDestination(prisma, { name: 'Hunza', slug: 'hunza-valley' });
      const swat = await createDestination(prisma, { name: 'Swat', slug: 'swat-valley' });
      await createHotel(prisma, hunza.id, { name: 'Hunza One' });
      await createHotel(prisma, hunza.id, { name: 'Hunza Two' });
      await createHotel(prisma, swat.id, { name: 'Swat One' });

      const filtered = await request(app.getHttpServer())
        .get('/api/v1/public/hotels')
        .query({ destinationSlug: 'hunza-valley' })
        .expect(200);

      expect(filtered.body.data.map((item: { name: string }) => item.name)).toEqual([
        'Hunza One',
        'Hunza Two',
      ]);

      const paged = await request(app.getHttpServer())
        .get('/api/v1/public/hotels')
        .query({ page: 2, pageSize: 2 })
        .expect(200);

      expect(paged.body.meta).toEqual({ page: 2, pageSize: 2, total: 3 });
      expect(paged.body.data).toHaveLength(1);
    });

    it('AC-5 returns a null starting price when the hotel price is hidden', async () => {
      const destination = await createDestination(prisma);
      const hotel = await createHotel(prisma, destination.id, { isPricePublic: false });
      const roomType = await createHotelRoomType(prisma, hotel.id);
      await createHotelRate(prisma, roomType.id, { pricePerNight: 12_000 });

      const response = await request(app.getHttpServer()).get('/api/v1/public/hotels').expect(200);

      expect(response.body.data[0].startingPrice).toBeNull();
    });

    it('AC-5 returns the lowest current room rate when the price is public', async () => {
      const destination = await createDestination(prisma);
      const hotel = await createHotel(prisma, destination.id, { isPricePublic: true });
      const deluxe = await createHotelRoomType(prisma, hotel.id, { name: 'Deluxe' });
      const family = await createHotelRoomType(prisma, hotel.id, { name: 'Family' });
      await createHotelRate(prisma, deluxe.id, { pricePerNight: 18_000 });
      await createHotelRate(prisma, family.id, { pricePerNight: 12_000 });
      await createHotelRate(prisma, family.id, {
        pricePerNight: 8_000,
        validFrom: daysFromToday(-30),
        validTo: daysFromToday(-2),
      });

      const response = await request(app.getHttpServer()).get('/api/v1/public/hotels').expect(200);

      expect(response.body.data[0].startingPrice).toBe(12_000);
    });

    it('AC-5 returns a null starting price when no rate is valid today', async () => {
      const destination = await createDestination(prisma);
      const hotel = await createHotel(prisma, destination.id, { isPricePublic: true });
      const roomType = await createHotelRoomType(prisma, hotel.id);
      await createHotelRate(prisma, roomType.id, {
        pricePerNight: 9_000,
        validFrom: daysFromToday(30),
      });

      const response = await request(app.getHttpServer()).get('/api/v1/public/hotels').expect(200);

      expect(response.body.data[0].startingPrice).toBeNull();
    });
  });

  describe('GET /api/v1/public/vehicles', () => {
    it('AC-6 is public and returns an empty page in the standard list shape', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/public/vehicles')
        .expect(200);

      expect(response.body).toEqual({
        data: [],
        meta: { page: 1, pageSize: 20, total: 0 },
      });
    });

    it('AC-8 returns the documented vehicle card fields', async () => {
      const vehicle = await createVehicle(prisma, {
        name: 'Toyota Hiace',
        type: 'van',
        capacity: 12,
        description: 'Comfortable van for mountain roads.',
        features: ['Driver included', 'Air-conditioned'],
        isPricePublic: true,
      });
      await createVehicleImage(prisma, vehicle.id, 'https://cdn.example.com/hiace.jpg', {
        sortOrder: 1,
        caption: 'Front',
      });
      await createVehicleRate(prisma, vehicle.id, { pricePerDay: 22_000 });

      const response = await request(app.getHttpServer())
        .get('/api/v1/public/vehicles')
        .expect(200);

      expect(response.body.data).toHaveLength(1);
      expect(Object.keys(response.body.data[0]).sort()).toEqual([
        'capacity',
        'coverImageUrl',
        'description',
        'features',
        'id',
        'images',
        'name',
        'startingPrice',
        'type',
      ]);
      expect(response.body.data[0]).toMatchObject({
        name: 'Toyota Hiace',
        type: 'van',
        capacity: 12,
        description: 'Comfortable van for mountain roads.',
        features: ['Driver included', 'Air-conditioned'],
        coverImageUrl: 'https://cdn.example.com/hiace.jpg',
        startingPrice: 22_000,
      });
      expect(response.body.data[0].images).toEqual([
        {
          id: expect.any(String),
          url: 'https://cdn.example.com/hiace.jpg',
          sortOrder: 1,
          caption: 'Front',
        },
      ]);
    });

    it('AC-7 excludes unpublished and archived vehicles and filters by type', async () => {
      await createVehicle(prisma, { name: 'Published car', type: 'car' });
      await createVehicle(prisma, { name: 'Unpublished car', type: 'car', isPublished: false });
      await createVehicle(prisma, { name: 'Archived car', type: 'car', deletedAt: new Date() });
      await createVehicle(prisma, { name: 'Published van', type: 'van' });

      const all = await request(app.getHttpServer()).get('/api/v1/public/vehicles').expect(200);
      expect(all.body.data.map((item: { name: string }) => item.name)).toEqual([
        'Published car',
        'Published van',
      ]);

      const vans = await request(app.getHttpServer())
        .get('/api/v1/public/vehicles')
        .query({ type: 'van' })
        .expect(200);
      expect(vans.body.data.map((item: { name: string }) => item.name)).toEqual(['Published van']);
    });

    it('AC-8 returns a null starting price when hidden and the lowest current day rate when public', async () => {
      const hidden = await createVehicle(prisma, {
        name: 'Hidden price',
        isPricePublic: false,
      });
      await createVehicleRate(prisma, hidden.id, { pricePerDay: 15_000 });

      const visible = await createVehicle(prisma, {
        name: 'Public price',
        isPricePublic: true,
      });
      await createVehicleRate(prisma, visible.id, { pricePerDay: 20_000 });
      await createVehicleRate(prisma, visible.id, { pricePerDay: 16_000 });
      await createVehicleRate(prisma, visible.id, {
        pricePerDay: 5_000,
        validFrom: daysFromToday(-30),
        validTo: daysFromToday(-2),
      });

      const response = await request(app.getHttpServer())
        .get('/api/v1/public/vehicles')
        .expect(200);

      const byName = new Map<string, { startingPrice: number | null }>(
        response.body.data.map((item: { name: string; startingPrice: number | null }) => [
          item.name,
          item,
        ]),
      );

      expect(byName.get('Hidden price')?.startingPrice).toBeNull();
      expect(byName.get('Public price')?.startingPrice).toBe(16_000);
    });
  });

  describe('validation and shared public behavior', () => {
    it('AC-9 rejects an unknown vehicle type with the standard 400 shape', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/public/vehicles')
        .query({ type: 'hovercraft' })
        .expect(400);

      expect(response.body.statusCode).toBe(400);
      expect(response.body.message).toBe('Validation failed');
      expect(response.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'type' })]),
      );
    });

    it('AC-9 rejects a page size above the cap on both lists', async () => {
      const hotels = await request(app.getHttpServer())
        .get('/api/v1/public/hotels')
        .query({ pageSize: 51 })
        .expect(400);
      expect(hotels.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'pageSize' })]),
      );

      const vehicles = await request(app.getHttpServer())
        .get('/api/v1/public/vehicles')
        .query({ pageSize: 51 })
        .expect(400);
      expect(vehicles.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'pageSize' })]),
      );
    });

    it('AC-9 keeps the request id, helmet headers and throttling headers', async () => {
      const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

      const response = await request(app.getHttpServer())
        .get('/api/v1/public/hotels')
        .set('x-request-id', 'trace-public-hotels')
        .expect(200);

      expect(response.headers['x-request-id']).toBe('trace-public-hotels');
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-ratelimit-limit']).toBeDefined();

      const line = log.mock.calls
        .map((call) => String(call[0]))
        .find((message) => message.includes('/api/v1/public/hotels'));

      expect(line).toContain('200');
      expect(line).toContain('requestId=trace-public-hotels');
    });
  });

  it('AC-10 documents both endpoints and the vehicle type enum in the OpenAPI document', async () => {
    const response = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const paths = response.body.paths;

    expect(paths['/api/v1/public/hotels'].get.summary).toBeDefined();
    expect(paths['/api/v1/public/vehicles'].get.summary).toBeDefined();

    const listParameters = paths['/api/v1/public/vehicles'].get.parameters as Array<{
      name: string;
      schema?: { enum?: string[] };
    }>;

    expect(listParameters.find((parameter) => parameter.name === 'type')?.schema?.enum).toEqual([
      'car',
      'van',
      'jeep',
      'coaster',
      'bus',
    ]);
  });
});
