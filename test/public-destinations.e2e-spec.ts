import type { INestApplication } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/common/setup-app.js';
import type { PrismaClient } from './../src/generated/prisma/client.js';
import {
  createAttraction,
  createDestination,
  createDestinationImage,
  createHotel,
  createHotelImage,
  createHotelRate,
  createHotelRoomType,
  createTrip,
  linkTripDestination,
} from './factories/public-content.factory.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

/**
 * The shared test database lives in another region, so a test that creates
 * several rows and then calls the API can take longer than Vitest's 5s default.
 */
vi.setConfig({ testTimeout: 20_000 });

function seasonMonths(bestMonths: readonly number[]): Array<'best' | 'possible'> {
  return Array.from({ length: 12 }, (_, index) =>
    bestMonths.includes(index + 1) ? 'best' : 'possible',
  );
}

async function createApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  return app;
}

describe('Public destinations (e2e)', () => {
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

  describe('GET /api/v1/public/destinations', () => {
    it('AC-1 is public and returns an empty page in the standard list shape', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/public/destinations')
        .expect(200);

      expect(response.body).toEqual({
        data: [],
        meta: { page: 1, pageSize: 20, total: 0 },
      });
    });

    it('AC-1 returns the documented card fields', async () => {
      await createDestination(prisma, {
        name: 'Hunza Valley',
        slug: 'hunza-valley',
        region: 'gilgit_baltistan',
        summary: 'Karimabad, forts and the pass to China.',
        isFeatured: true,
      });

      const response = await request(app.getHttpServer())
        .get('/api/v1/public/destinations')
        .expect(200);

      expect(response.body.data).toHaveLength(1);
      expect(Object.keys(response.body.data[0]).sort()).toEqual([
        'bestSeason',
        'coverImageUrl',
        'id',
        'isFeatured',
        'name',
        'region',
        'slug',
        'summary',
        'tripCount',
      ]);
      expect(response.body.data[0]).toMatchObject({
        name: 'Hunza Valley',
        slug: 'hunza-valley',
        region: 'gilgit_baltistan',
        summary: 'Karimabad, forts and the pass to China.',
        isFeatured: true,
        coverImageUrl: null,
        bestSeason: null,
        tripCount: 0,
      });
    });

    it('AC-6 derives bestSeason from the season months and counts only published trips', async () => {
      const hunza = await createDestination(prisma, {
        name: 'Hunza Valley',
        slug: 'hunza-valley',
        bestSeason: 'April to October',
        seasonMonths: seasonMonths([4, 5, 6, 7, 8, 9]),
      });
      const other = await createDestination(prisma, { name: 'Swat', slug: 'swat' });

      const published = await createTrip(prisma, { title: 'Published trip' });
      const unpublished = await createTrip(prisma, { title: 'Draft trip', isPublished: false });
      const archived = await createTrip(prisma, {
        title: 'Archived trip',
        deletedAt: new Date('2026-01-01T00:00:00.000Z'),
      });
      const otherTrip = await createTrip(prisma, { title: 'Other trip' });

      await linkTripDestination(prisma, published.id, hunza.id);
      await linkTripDestination(prisma, unpublished.id, hunza.id);
      await linkTripDestination(prisma, archived.id, hunza.id);
      await linkTripDestination(prisma, otherTrip.id, other.id);

      const response = await request(app.getHttpServer())
        .get('/api/v1/public/destinations')
        .expect(200);

      expect(response.body.data.map((item: { slug: string }) => item.slug).sort()).toEqual([
        'hunza-valley',
        'swat',
      ]);

      const hunzaItem = response.body.data.find(
        (item: { slug: string }) => item.slug === 'hunza-valley',
      );
      const swatItem = response.body.data.find((item: { slug: string }) => item.slug === 'swat');

      expect(hunzaItem).toMatchObject({ bestSeason: 'Apr–Sep', tripCount: 1 });
      expect(swatItem).toMatchObject({ bestSeason: null, tripCount: 1 });
    });

    it('AC-2 excludes unpublished and archived destinations', async () => {
      await createDestination(prisma, { name: 'Published' });
      await createDestination(prisma, { name: 'Unpublished', isPublished: false });
      await createDestination(prisma, { name: 'Archived', deletedAt: new Date() });

      const response = await request(app.getHttpServer())
        .get('/api/v1/public/destinations')
        .expect(200);

      expect(response.body.data.map((item: { name: string }) => item.name)).toEqual(['Published']);
      expect(response.body.meta.total).toBe(1);
    });

    it('AC-3 searches both name and summary, ignoring case', async () => {
      await createDestination(prisma, { name: 'Hunza Valley', summary: 'Forts and views' });
      await createDestination(prisma, { name: 'Swat Valley', summary: 'Lakes and HUNZA views' });
      await createDestination(prisma, { name: 'Murree', summary: 'Pine hills' });

      const response = await request(app.getHttpServer())
        .get('/api/v1/public/destinations')
        .query({ q: 'hunza' })
        .expect(200);

      expect(response.body.data.map((item: { name: string }) => item.name).sort()).toEqual([
        'Hunza Valley',
        'Swat Valley',
      ]);
    });

    it('AC-3 filters by region', async () => {
      await createDestination(prisma, { name: 'Hunza', region: 'gilgit_baltistan' });
      await createDestination(prisma, { name: 'Murree', region: 'punjab' });

      const response = await request(app.getHttpServer())
        .get('/api/v1/public/destinations')
        .query({ region: 'punjab' })
        .expect(200);

      expect(response.body.data.map((item: { name: string }) => item.name)).toEqual(['Murree']);
    });

    it('AC-3 filters by featured', async () => {
      await createDestination(prisma, { name: 'Featured', isFeatured: true });
      await createDestination(prisma, { name: 'Ordinary', isFeatured: false });

      const response = await request(app.getHttpServer())
        .get('/api/v1/public/destinations')
        .query({ featured: true })
        .expect(200);

      expect(response.body.data.map((item: { name: string }) => item.name)).toEqual(['Featured']);
    });

    it('AC-4 rejects an unknown region with the standard 400 shape', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/public/destinations')
        .query({ region: 'atlantis' })
        .expect(400);

      expect(response.body.statusCode).toBe(400);
      expect(response.body.message).toBe('Validation failed');
      expect(response.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'region' })]),
      );
    });

    it('AC-5 orders featured destinations by sort order then name', async () => {
      await createDestination(prisma, { name: 'Zebra', isFeatured: true, sortOrder: 1 });
      await createDestination(prisma, { name: 'Alpha', isFeatured: true, sortOrder: 1 });
      await createDestination(prisma, { name: 'First', isFeatured: true, sortOrder: 0 });

      const response = await request(app.getHttpServer())
        .get('/api/v1/public/destinations')
        .query({ featured: true })
        .expect(200);

      expect(response.body.data.map((item: { name: string }) => item.name)).toEqual([
        'First',
        'Alpha',
        'Zebra',
      ]);
    });

    it('AC-9 keeps the request id, helmet headers and throttling headers', async () => {
      const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

      const response = await request(app.getHttpServer())
        .get('/api/v1/public/destinations')
        .set('x-request-id', 'trace-public-destinations')
        .expect(200);

      expect(response.headers['x-request-id']).toBe('trace-public-destinations');
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-ratelimit-limit']).toBeDefined();

      const line = log.mock.calls
        .map((call) => String(call[0]))
        .find((message) => message.includes('/api/v1/public/destinations'));

      expect(line).toContain('200');
      expect(line).toContain('requestId=trace-public-destinations');
    });

    it('AC-10 paginates with page and pageSize and reports the total', async () => {
      for (const name of ['One', 'Two', 'Three', 'Four', 'Five']) {
        await createDestination(prisma, { name, sortOrder: 0 });
      }

      const response = await request(app.getHttpServer())
        .get('/api/v1/public/destinations')
        .query({ page: 2, pageSize: 2 })
        .expect(200);

      expect(response.body.meta).toEqual({ page: 2, pageSize: 2, total: 5 });
      expect(response.body.data).toHaveLength(2);
    });

    it('AC-10 rejects a page size above the cap', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/public/destinations')
        .query({ pageSize: 51 })
        .expect(400);

      expect(response.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'pageSize' })]),
      );
    });
  });

  describe('GET /api/v1/public/destinations/:slug', () => {
    it('AC-6 and AC-8 return season months, tips, ordered media, attractions and full hotel cards', async () => {
      const destination = await createDestination(prisma, {
        name: 'Hunza Valley',
        slug: 'hunza-valley',
        region: 'gilgit_baltistan',
        bestSeason: 'March to November',
        seasonMonths: seasonMonths([4, 5, 6, 7, 8, 9]),
        travelTips: ['Carry cash; ATMs are rare.', 'Allow extra time for road delays.'],
        latitude: 36.3167,
        longitude: 74.65,
      });
      await createDestinationImage(prisma, destination.id, 'https://cdn.example.com/b.jpg', {
        sortOrder: 2,
        caption: 'Passu Cones',
      });
      await createDestinationImage(prisma, destination.id, 'https://cdn.example.com/a.jpg', {
        sortOrder: 1,
        caption: 'Baltit Fort',
      });
      await createAttraction(prisma, destination.id, {
        name: 'Attabad Lake',
        description: 'Turquoise lake above the highway.',
        sortOrder: 2,
      });
      await createAttraction(prisma, destination.id, {
        name: 'Baltit Fort',
        description: 'A restored fort above Karimabad.',
        imageUrl: 'https://cdn.example.com/baltit.jpg',
        sortOrder: 1,
      });
      const hotel = await createHotel(prisma, destination.id, {
        name: 'Eagle Nest',
        address: 'Duikar, Hunza',
        starRating: 4,
        amenities: ['Wi-Fi'],
        isPricePublic: true,
      });
      await createHotelImage(prisma, hotel.id, 'https://cdn.example.com/eagle.jpg', {
        sortOrder: 1,
        caption: 'Terrace',
      });
      const deluxe = await createHotelRoomType(prisma, hotel.id, { name: 'Deluxe', capacity: 2 });
      await createHotelRate(prisma, deluxe.id, { pricePerNight: 12_500 });
      await createHotelRoomType(prisma, hotel.id, {
        name: 'Old Room',
        deletedAt: new Date('2026-01-01T00:00:00.000Z'),
      });
      await createHotel(prisma, destination.id, { name: 'Hidden Hotel', isPublished: false });

      const response = await request(app.getHttpServer())
        .get('/api/v1/public/destinations/hunza-valley')
        .expect(200);

      const data = response.body.data;
      expect(data).toMatchObject({
        name: 'Hunza Valley',
        slug: 'hunza-valley',
        region: 'gilgit_baltistan',
        bestSeason: 'Apr–Sep',
        seasonMonths: seasonMonths([4, 5, 6, 7, 8, 9]),
        travelTips: ['Carry cash; ATMs are rare.', 'Allow extra time for road delays.'],
        latitude: 36.3167,
        longitude: 74.65,
      });
      expect(data.images).toEqual([
        {
          id: expect.any(String),
          url: 'https://cdn.example.com/a.jpg',
          sortOrder: 1,
          caption: 'Baltit Fort',
        },
        {
          id: expect.any(String),
          url: 'https://cdn.example.com/b.jpg',
          sortOrder: 2,
          caption: 'Passu Cones',
        },
      ]);
      expect(data.attractions).toEqual([
        {
          id: expect.any(String),
          name: 'Baltit Fort',
          description: 'A restored fort above Karimabad.',
          imageUrl: 'https://cdn.example.com/baltit.jpg',
        },
        {
          id: expect.any(String),
          name: 'Attabad Lake',
          description: 'Turquoise lake above the highway.',
          imageUrl: null,
        },
      ]);
      expect(data.hotels).toEqual([
        {
          id: hotel.id,
          name: 'Eagle Nest',
          destination: {
            id: destination.id,
            name: 'Hunza Valley',
            slug: 'hunza-valley',
          },
          address: 'Duikar, Hunza',
          starRating: 4,
          amenities: ['Wi-Fi'],
          coverImageUrl: 'https://cdn.example.com/eagle.jpg',
          startingPrice: 12_500,
          images: [
            {
              id: expect.any(String),
              url: 'https://cdn.example.com/eagle.jpg',
              sortOrder: 1,
              caption: 'Terrace',
            },
          ],
          roomTypes: [{ id: deluxe.id, name: 'Deluxe', capacity: 2 }],
        },
      ]);
    });

    it('AC-7 returns 404 for an unknown slug', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/public/destinations/does-not-exist')
        .expect(404);

      expect(response.body.statusCode).toBe(404);
      expect(response.body.errors).toEqual([]);
    });

    it('AC-7 returns 404 for an unpublished or archived destination', async () => {
      await createDestination(prisma, { slug: 'draft-place', isPublished: false });
      await createDestination(prisma, { slug: 'gone-place', deletedAt: new Date() });

      await request(app.getHttpServer()).get('/api/v1/public/destinations/draft-place').expect(404);
      await request(app.getHttpServer()).get('/api/v1/public/destinations/gone-place').expect(404);
    });
  });

  it('AC-8 documents both endpoints and the region enum in the OpenAPI document', async () => {
    const response = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const paths = response.body.paths;

    expect(paths['/api/v1/public/destinations'].get.summary).toBeDefined();
    expect(paths['/api/v1/public/destinations/{slug}'].get.summary).toBeDefined();

    const listParameters = paths['/api/v1/public/destinations'].get.parameters as Array<{
      name: string;
      schema?: { enum?: string[] };
    }>;
    const regionParameter = listParameters.find((parameter) => parameter.name === 'region');

    expect(regionParameter?.schema?.enum).toEqual([
      'gilgit_baltistan',
      'khyber_pakhtunkhwa',
      'azad_kashmir',
      'punjab',
    ]);
  });
});
