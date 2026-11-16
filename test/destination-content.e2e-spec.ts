import type { INestApplication } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/common/setup-app.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import {
  createAttraction,
  createDestination,
  createDestinationImage,
} from './factories/public-content.factory.js';
import { signInAs } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

function fieldNames(body: { errors?: Array<{ field: string }> }): string[] {
  return (body.errors ?? []).map((error) => error.field);
}

describe('Destination content replacement (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let operations: Awaited<ReturnType<typeof signInAs>>;

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    operations = await signInAs(app, 'operations');
  });

  afterAll(async () => {
    if (app !== undefined) await app.close();
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.destinationImage.deleteMany({});
    await prisma.attraction.deleteMany({});
    await prisma.destination.deleteMany({});
  });

  function path(id: string, resource: 'attractions' | 'images') {
    return `/api/v1/admin/destinations/${id}/${resource}`;
  }

  async function savedAttractions(destinationId: string) {
    return prisma.attraction.findMany({
      where: { destinationId },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });
  }

  async function savedImages(destinationId: string) {
    return prisma.destinationImage.findMany({
      where: { destinationId },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });
  }

  it('AC-10 replaces attractions in order, preserves ids, archives removals and rolls back bad rows', async () => {
    const destination = await createDestination(prisma);
    const a = await createAttraction(prisma, destination.id, { name: 'A', sortOrder: 0 });
    const b = await createAttraction(prisma, destination.id, { name: 'B', sortOrder: 1 });
    const replacement = await operations
      .put(path(destination.id, 'attractions'))
      .send({
        attractions: [
          { id: b.id, name: 'B changed', description: 'Updated description', imageUrl: null },
          {
            name: 'C',
            description: 'New description',
            imageUrl: 'https://images.example.com/c.jpg',
          },
        ],
      })
      .expect(200);
    expect(replacement.body.data.map((row: { name: string }) => row.name)).toEqual([
      'B changed',
      'C',
    ]);
    expect(replacement.body.data[0]).toMatchObject({ id: b.id, sortOrder: 0 });
    expect(replacement.body.data[1].sortOrder).toBe(1);
    expect((await prisma.attraction.findUnique({ where: { id: a.id } }))?.deletedAt).not.toBeNull();

    const before = await savedAttractions(destination.id);
    const invalid = await operations
      .put(path(destination.id, 'attractions'))
      .send({
        attractions: [{ name: 'Bad', description: 'Bad', imageUrl: 'http://example.com/a.jpg' }],
      })
      .expect(400);
    expect(fieldNames(invalid.body)).toContain('attractions.0.imageUrl');
    expect(await savedAttractions(destination.id)).toEqual(before);
    const unknownId = await operations
      .put(path(destination.id, 'attractions'))
      .send({
        attractions: [{ id: randomUUID(), name: 'Bad', description: 'Bad' }],
      })
      .expect(400);
    expect(fieldNames(unknownId.body)).toContain('attractions.0.id');
    expect(await savedAttractions(destination.id)).toEqual(before);
    await operations.put(path(destination.id, 'attractions')).send({ attractions: [] }).expect(200);
    expect(
      (await savedAttractions(destination.id)).filter((row) => row.deletedAt === null),
    ).toHaveLength(0);
    await operations.put(path(randomUUID(), 'attractions')).send({ attractions: [] }).expect(404);
  });

  it('AC-11 replaces captioned images, archives removals and moves the public cover immediately', async () => {
    const destination = await createDestination(prisma, { isPublished: true });
    const a = await createDestinationImage(
      prisma,
      destination.id,
      'https://images.example.com/a.jpg',
      { sortOrder: 0, caption: 'A' },
    );
    const b = await createDestinationImage(
      prisma,
      destination.id,
      'https://images.example.com/b.jpg',
      { sortOrder: 1, caption: 'B' },
    );
    const replacement = await operations
      .put(path(destination.id, 'images'))
      .send({
        images: [
          { id: b.id, url: 'https://images.example.com/b-new.jpg', caption: ' New caption ' },
          { url: 'https://images.example.com/c.jpg', caption: '   ' },
        ],
      })
      .expect(200);
    expect(replacement.body.data).toMatchObject([
      {
        id: b.id,
        url: 'https://images.example.com/b-new.jpg',
        caption: 'New caption',
        sortOrder: 0,
      },
      { url: 'https://images.example.com/c.jpg', caption: null, sortOrder: 1 },
    ]);
    expect(
      (await prisma.destinationImage.findUnique({ where: { id: a.id } }))?.deletedAt,
    ).not.toBeNull();
    const publicDetail = await request(app.getHttpServer())
      .get(`/api/v1/public/destinations/${destination.slug}`)
      .expect(200);
    expect(publicDetail.body.data.images.map((image: { url: string }) => image.url)).toEqual([
      'https://images.example.com/b-new.jpg',
      'https://images.example.com/c.jpg',
    ]);

    const before = await savedImages(destination.id);
    const invalidBodies = [
      { images: [{ url: 'http://images.example.com/no.jpg' }] },
      {
        images: [
          { url: 'https://images.example.com/duplicate.jpg' },
          { url: 'https://images.example.com/duplicate.jpg' },
        ],
      },
      {
        images: Array.from({ length: 21 }, (_, index) => ({
          url: `https://images.example.com/${index}.jpg`,
        })),
      },
    ];
    for (const body of invalidBodies) {
      await operations.put(path(destination.id, 'images')).send(body).expect(400);
      expect(await savedImages(destination.id)).toEqual(before);
    }
    await operations.put(path(destination.id, 'images')).send({ images: [] }).expect(200);
    expect(
      (await savedImages(destination.id)).filter((row) => row.deletedAt === null),
    ).toHaveLength(0);
  });

  it('AC-13 logs only destination ids, actor ids and ordered-list counts for PUT writes', async () => {
    const lines: string[] = [];
    const spy = vi.spyOn(Logger.prototype, 'log').mockImplementation((message: unknown) => {
      lines.push(String(message));
    });
    const destination = await createDestination(prisma, { name: 'Name must not appear in logs' });
    await createAttraction(prisma, destination.id, { name: 'Secret attraction' });
    await createDestinationImage(prisma, destination.id, 'https://images.example.com/private.jpg', {
      caption: 'Secret caption',
    });
    try {
      await operations
        .put(path(destination.id, 'attractions'))
        .send({
          attractions: [{ name: 'New attraction', description: 'Description not logged' }],
        })
        .expect(200);
      await operations
        .put(path(destination.id, 'images'))
        .send({
          images: [{ url: 'https://images.example.com/new.jpg', caption: 'Caption not logged' }],
        })
        .expect(200);
    } finally {
      spy.mockRestore();
    }
    const writes = lines.filter((line) => line.startsWith('Destination '));
    expect(writes).toHaveLength(2);
    expect(writes[0]).toMatch(
      /Destination attractions replaced destinationId=.+ updated=0 added=1 archived=1 by=.+/,
    );
    expect(writes[1]).toMatch(
      /Destination images replaced destinationId=.+ updated=0 added=1 archived=1 by=.+/,
    );
    expect(writes.join('\n')).not.toContain('Secret');
    expect(writes.join('\n')).not.toContain('not logged');
  });
});
