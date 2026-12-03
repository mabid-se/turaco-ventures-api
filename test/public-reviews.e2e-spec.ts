import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/common/setup-app.js';
import { createTrip } from './factories/public-content.factory.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

type Prisma = ReturnType<typeof createTestPrismaClient>;

const PUBLIC = '/api/v1/public/reviews';
const TEXT = 'A wonderful trip with a caring team, highly recommended.';

describe('M5-08 public reviews (e2e)', () => {
  let app: INestApplication;
  let prisma: Prisma;
  let ayeshaId: string;

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    ayeshaId = (await customer('Ayesha Khan', 'Lahore')).id;
  });

  afterAll(async () => {
    if (app !== undefined) {
      await app.close();
    }
    await prisma.$disconnect();
  });

  function customer(name: string, city: string | null = null) {
    return prisma.user.create({
      data: {
        id: randomUUID(),
        name,
        email: `${randomUUID()}@example.com`,
        phone: '+923001112233',
        city,
        role: 'customer',
      },
    });
  }

  async function review(overrides: Record<string, unknown> = {}): Promise<string> {
    const row = await prisma.review.create({
      data: {
        userId: (await customer('Reviewer Person')).id,
        rating: 4,
        text: TEXT,
        status: 'published',
        publishedAt: new Date(),
        ...overrides,
      },
    });
    return row.id;
  }

  function list(query = '') {
    return request(app.getHttpServer()).get(`${PUBLIC}${query}`);
  }

  it('AC-5 published only, newest first', async () => {
    const older = await review({ publishedAt: new Date('2026-01-01T00:00:00Z') });
    const newer = await review({ publishedAt: new Date('2026-11-01T00:00:00Z') });
    const pending = await review({ status: 'pending', publishedAt: null });
    const rejected = await review({ status: 'rejected', publishedAt: null });
    const archived = await review({ deletedAt: new Date() });
    const hiddenTrip = await createTrip(prisma, { isPublished: false });
    const onHiddenTrip = await review({ tripId: hiddenTrip.id });

    const response = await list('?pageSize=50').expect(200);
    const rowIds = (response.body.data as Array<{ id: string }>).map((row) => row.id);
    expect(rowIds.indexOf(newer)).toBeLessThan(rowIds.indexOf(older));
    for (const hidden of [pending, rejected, archived, onHiddenTrip]) {
      expect(rowIds).not.toContain(hidden);
    }
    expect(response.body.summary).toBeNull();
    expect(response.body.meta).toMatchObject({ page: 1, pageSize: 50 });
  });

  it('AC-6 trip filter with average; featured', async () => {
    const trip = await createTrip(prisma, { title: 'Hunza Explorer' });
    await review({ tripId: trip.id, rating: 5 });
    await review({ tripId: trip.id, rating: 4 });
    await review({ tripId: trip.id, rating: 4 });
    await review({ tripId: trip.id, rating: 1, status: 'pending', publishedAt: null });

    const response = await list(`?trip=${trip.slug}`).expect(200);
    expect(response.body.data).toHaveLength(3);
    expect(response.body.summary).toEqual({ averageRating: 4.3, count: 3 });
    expect(response.body.data[0].trip).toEqual({ slug: trip.slug, title: 'Hunza Explorer' });

    const featuredId = await review({ isFeatured: true });
    const featured = await list('?featured=true').expect(200);
    expect((featured.body.data as Array<{ id: string }>).map((row) => row.id)).toEqual([
      featuredId,
    ]);

    const unknown = await list('?trip=no-such-trip').expect(200);
    expect(unknown.body.data).toEqual([]);
    expect(unknown.body.summary).toEqual({ averageRating: null, count: 0 });
  });

  it('AC-7 no email, phone or user id', async () => {
    const id = await review({ userId: ayeshaId });
    const response = await list('?pageSize=50').expect(200);
    const row = (response.body.data as Array<Record<string, unknown>>).find(
      (item) => item.id === id,
    );
    expect(row).toMatchObject({
      author: { displayName: 'Ayesha K.', city: 'Lahore' },
      travelledWithUs: false,
    });
    expect(Object.keys(row as object).sort()).toEqual(
      [
        'id',
        'rating',
        'text',
        'travelMonth',
        'author',
        'trip',
        'travelledWithUs',
        'publishedAt',
      ].sort(),
    );
    const text = JSON.stringify(response.body);
    expect(text).not.toContain('@example.com');
    expect(text).not.toContain('+923001112233');
    expect(text).not.toContain(ayeshaId);
  });
});
