import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import {
  createDestination,
  createHotel,
  createHotelImage,
  createHotelRate,
  createHotelRoomType,
} from './factories/public-content.factory.js';
import { createVendor } from './factories/vendor.factory.js';
import type { SignedInAgent } from './helpers/auth-session.js';
import { signInAs } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

const ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];
const NOT_FOUND = 'Hotel not found';
const DETAIL_KEYS = [
  'createdBy',
  'address',
  'amenities',
  'archivedAt',
  'createdAt',
  'destination',
  'id',
  'images',
  'isPricePublic',
  'isPublished',
  'name',
  'slug',
  'roomTypes',
  'starRating',
  'updatedAt',
  'vendor',
].sort();
const LIST_KEYS = [
  'createdBy',
  'address',
  'archivedAt',
  'coverImageUrl',
  'destination',
  'id',
  'isPricePublic',
  'isPublished',
  'name',
  'slug',
  'roomTypeCount',
  'starRating',
  'updatedAt',
  'vendor',
].sort();

type ErrorBody = { message?: string; errors?: Array<{ field: string; message: string }> };

function fields(body: ErrorBody): string[] {
  return (body.errors ?? []).map((error) => error.field);
}

describe('Admin hotels (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  const agents = new Map<Role, SignedInAgent>();

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    for (const role of ROLES) agents.set(role, await signInAs(app, role));
  });

  afterAll(async () => {
    if (app !== undefined) await app.close();
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.hotelRate.deleteMany({});
    await prisma.hotelRoomType.deleteMany({});
    await prisma.hotelImage.deleteMany({});
    await prisma.hotel.deleteMany({});
    await prisma.vendor.deleteMany({});
    await prisma.destination.deleteMany({});
  });

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) throw new Error(`No signed-in agent for ${role}`);
    return found;
  }

  const list = (query: Record<string, unknown> = {}, role: Role = 'sales') =>
    agent(role).get('/api/v1/admin/hotels').query(query);
  const detail = (id: string, role: Role = 'sales') =>
    agent(role).get(`/api/v1/admin/hotels/${id}`);
  const create = (body: Record<string, unknown>, role: Role = 'operations') =>
    agent(role).post('/api/v1/admin/hotels').send(body);
  const patch = (id: string, body: Record<string, unknown>, role: Role = 'operations') =>
    agent(role).patch(`/api/v1/admin/hotels/${id}`).send(body);
  const archive = (id: string, role: Role = 'operations') =>
    agent(role).delete(`/api/v1/admin/hotels/${id}`);
  const putImages = (id: string, images: unknown[], role: Role = 'operations') =>
    agent(role).put(`/api/v1/admin/hotels/${id}/images`).send({ images });
  const publicHotels = () => request(app.getHttpServer()).get('/api/v1/public/hotels');

  it('AC-1 lists active hotels by name, hides archived and combines filters with AND', async () => {
    const north = await createDestination(prisma, { name: 'Gilgit' });
    const south = await createDestination(prisma, { name: 'Murree' });
    const vendor = await createVendor(prisma, { name: 'Serena Hotels' });
    const alpha = await createHotel(prisma, north.id, { name: 'Alpha Inn', isPublished: false });
    await prisma.hotel.update({ where: { id: alpha.id }, data: { vendorId: vendor.id } });
    const bravo = await createHotel(prisma, south.id, { name: 'Bravo Lodge' });
    await createHotel(prisma, north.id, { name: 'Old Hotel', deletedAt: new Date() });
    await createHotelImage(prisma, bravo.id, 'https://images.example.com/bravo.jpg');

    const all = await list().expect(200);
    expect(all.body.meta).toEqual({ page: 1, pageSize: 20, total: 2 });
    expect(all.body.data.map((row: { name: string }) => row.name)).toEqual([
      'Alpha Inn',
      'Bravo Lodge',
    ]);
    expect(Object.keys(all.body.data[0]).sort()).toEqual(LIST_KEYS);
    expect(all.body.data[0].vendor).toEqual({
      id: vendor.id,
      name: 'Serena Hotels',
      code: `TVN-${String(vendor.codeNumber).padStart(3, '0')}`,
    });
    expect(all.body.data[1].coverImageUrl).toBe('https://images.example.com/bravo.jpg');

    const names = async (query: Record<string, unknown>) =>
      (await list(query).expect(200)).body.data.map((row: { name: string }) => row.name);
    expect(await names({ destinationId: north.id })).toEqual(['Alpha Inn']);
    expect(await names({ vendorId: vendor.id })).toEqual(['Alpha Inn']);
    expect(await names({ status: 'draft' })).toEqual(['Alpha Inn']);
    expect(await names({ q: 'LODGE' })).toEqual(['Bravo Lodge']);
    expect(await names({ destinationId: north.id, status: 'published' })).toEqual([]);
    const archived = await list({ archived: true }).expect(200);
    expect(archived.body.meta.total).toBe(1);
    expect(archived.body.data[0].archivedAt).not.toBeNull();

    for (const query of [
      { pageSize: 51 },
      { destinationId: 'not-a-uuid' },
      { status: 'yes' },
      { q: 'x'.repeat(101) },
    ])
      await list(query).expect(400);
  });

  it('M3-09 AC-6 destination and status take several values, included or excluded', async () => {
    const names = async (query: Record<string, unknown>) =>
      ((await list(query).expect(200)).body.data as Array<{ name: string }>)
        .map((row) => row.name)
        .sort();
    const north = await createDestination(prisma, { name: 'Gilgit' });
    const south = await createDestination(prisma, { name: 'Murree' });
    const east = await createDestination(prisma, { name: 'Neelum' });
    const hotel = (
      destinationId: string,
      name: string,
      isPublished: boolean,
      isPricePublic: boolean,
    ) => createHotel(prisma, destinationId, { name, isPublished, isPricePublic });
    await hotel(north.id, 'Alpha Inn', true, true);
    await hotel(south.id, 'Bravo Lodge', false, false);
    await hotel(east.id, 'Charlie Camp', true, false);

    const both = [north.id, south.id];
    expect(await names({ destinationId: both })).toEqual(['Alpha Inn', 'Bravo Lodge']);
    expect(await names({ destinationId: both, destinationIdMode: 'exclude' })).toEqual([
      'Charlie Camp',
    ]);
    expect(await names({ destinationId: north.id })).toEqual(['Alpha Inn']);
    expect(await names({ status: ['published', 'price_hidden'] })).toEqual(['Charlie Camp']);
    expect(await names({ status: 'price_shown', statusMode: 'exclude' })).toEqual([
      'Bravo Lodge',
      'Charlie Camp',
    ]);
    expect(await names({ status: ['published', 'draft'] })).toHaveLength(3);
    expect(await names({ destinationId: [north.id, east.id], status: 'price_hidden' })).toEqual([
      'Charlie Camp',
    ]);
    // M3-09 AC-8 and AC-9
    expect(await names({ published: false })).toHaveLength(3);
    expect(await names({ destinationIdMode: 'exclude', statusMode: 'exclude' })).toHaveLength(3);
    for (const [query, field] of [
      [{ destinationId: [north.id, 'not-a-uuid'] }, 'destinationId'],
      [{ destinationIdMode: 'nearby' }, 'destinationIdMode'],
      [{ status: 'featured' }, 'status'],
      [{ statusMode: 'without' }, 'statusMode'],
    ] as Array<[Record<string, unknown>, string]>) {
      const response = await list(query).expect(400);
      expect(response.body.errors.map((error: { field: string }) => error.field)).toContain(field);
    }
  });

  it('AC-2 creates a hotel with trimmed text and the documented defaults', async () => {
    const destination = await createDestination(prisma, { isPublished: false });
    const created = await create({
      name: '  Serena Gilgit ',
      address: ' Jutial, Gilgit ',
      destinationId: destination.id,
      amenities: [' Wi-Fi ', 'Parking'],
      id: randomUUID(),
      deletedAt: null,
    }).expect(201);
    expect(Object.keys(created.body).sort()).toEqual(DETAIL_KEYS);
    expect(created.body).toMatchObject({
      name: 'Serena Gilgit',
      address: 'Jutial, Gilgit',
      destination: { id: destination.id, name: destination.name },
      vendor: null,
      starRating: null,
      amenities: ['Wi-Fi', 'Parking'],
      isPublished: false,
      isPricePublic: false,
      images: [],
      roomTypes: [],
      archivedAt: null,
    });

    const base = { name: 'Hotel', address: 'Road', destinationId: destination.id };
    for (const body of [
      { address: 'Road', destinationId: destination.id },
      { ...base, name: '   ' },
      { ...base, name: 'x'.repeat(121) },
      { ...base, starRating: 6 },
      { ...base, amenities: Array.from({ length: 31 }, (_, index) => `A${index}`) },
      { ...base, amenities: [' '] },
    ])
      await create(body).expect(400);
  });

  it('AC-3 refuses unknown or archived destinations and vendors that are not active hotel vendors', async () => {
    const destination = await createDestination(prisma);
    const archivedDestination = await createDestination(prisma, { deletedAt: new Date() });
    const transport = await createVendor(prisma, { types: ['transport'] });
    const archivedVendor = await createVendor(prisma, { deletedAt: new Date() });
    const hotelVendor = await createVendor(prisma, { types: ['tour_operator', 'hotel'] });
    const base = { name: 'Hotel', address: 'Road', destinationId: destination.id };

    for (const [body, field] of [
      [{ ...base, destinationId: randomUUID() }, 'destinationId'],
      [{ ...base, destinationId: archivedDestination.id }, 'destinationId'],
      [{ ...base, vendorId: randomUUID() }, 'vendorId'],
      [{ ...base, vendorId: transport.id }, 'vendorId'],
      [{ ...base, vendorId: archivedVendor.id }, 'vendorId'],
    ] as const) {
      const response = await create(body).expect(400);
      expect(fields(response.body)).toEqual([field]);
    }
    expect(await prisma.hotel.count()).toBe(0);

    const created = await create({ ...base, vendorId: hotelVendor.id }).expect(201);
    expect(created.body.vendor.id).toBe(hotelVendor.id);
    const refused = await patch(created.body.id, { vendorId: transport.id }).expect(400);
    expect(refused.body.errors[0]).toEqual({
      field: 'vendorId',
      message: 'Choose an active hotel vendor',
    });
    const moved = await patch(created.body.id, { destinationId: archivedDestination.id }).expect(
      400,
    );
    expect(moved.body.errors[0].message).toBe('Choose an active destination');
    expect((await detail(created.body.id).expect(200)).body.vendor.id).toBe(hotelVendor.id);
  });

  it('AC-4 returns the full detail with ordered images, room types and rates', async () => {
    const destination = await createDestination(prisma, { name: 'Skardu' });
    const vendor = await createVendor(prisma, { name: 'Shangrila Group' });
    const hotel = await createHotel(prisma, destination.id, { name: 'Shangrila', starRating: 4 });
    await prisma.hotel.update({ where: { id: hotel.id }, data: { vendorId: vendor.id } });
    await createHotelImage(prisma, hotel.id, 'https://images.example.com/b.jpg', { sortOrder: 1 });
    await createHotelImage(prisma, hotel.id, 'https://images.example.com/a.jpg', {
      sortOrder: 0,
      caption: 'Lake view',
    });
    const gone = await createHotelImage(prisma, hotel.id, 'https://images.example.com/old.jpg');
    await prisma.hotelImage.update({ where: { id: gone.id }, data: { deletedAt: new Date() } });
    const family = await createHotelRoomType(prisma, hotel.id, { name: 'Family', capacity: 4 });
    const deluxe = await createHotelRoomType(prisma, hotel.id, { name: 'Deluxe' });
    await createHotelRoomType(prisma, hotel.id, { name: 'Closed', deletedAt: new Date() });
    await createHotelRate(prisma, deluxe.id, {
      pricePerNight: 18_000,
      validFrom: new Date('2026-06-01'),
      validTo: new Date('2026-08-31'),
      seasonLabel: 'Summer peak',
    });
    await createHotelRate(prisma, deluxe.id, { pricePerNight: 12_000 });
    const oldRate = await createHotelRate(prisma, deluxe.id, { pricePerNight: 1 });
    await prisma.hotelRate.update({ where: { id: oldRate.id }, data: { deletedAt: new Date() } });

    const body = (await detail(hotel.id).expect(200)).body;
    expect(Object.keys(body).sort()).toEqual(DETAIL_KEYS);
    expect(body.destination).toEqual({
      id: destination.id,
      name: 'Skardu',
      slug: destination.slug,
    });
    expect(body.vendor).toMatchObject({ id: vendor.id, name: 'Shangrila Group' });
    expect(body.vendor.code).toMatch(/^TVN-\d{3,}$/);
    expect(body.images.map((image: { url: string }) => image.url)).toEqual([
      'https://images.example.com/a.jpg',
      'https://images.example.com/b.jpg',
    ]);
    expect(body.images[0].caption).toBe('Lake view');
    expect(body.roomTypes.map((room: { id: string }) => room.id)).toEqual([deluxe.id, family.id]);
    expect(body.roomTypes[0].rates).toEqual([
      expect.objectContaining({ pricePerNight: 12_000, validFrom: null, validTo: null }),
      expect.objectContaining({
        pricePerNight: 18_000,
        validFrom: '2026-06-01',
        validTo: '2026-08-31',
        seasonLabel: 'Summer peak',
      }),
    ]);
    expect(body.roomTypes[1].rates).toEqual([]);
    await detail('not-a-uuid').expect(404);
    expect((await detail(randomUUID()).expect(404)).body.message).toBe(NOT_FOUND);
  });

  it('AC-5 updates, publishes and archives, and the public list follows at once', async () => {
    const destination = await createDestination(prisma);
    const vendor = await createVendor(prisma);
    const hotel = await createHotel(prisma, destination.id, {
      name: 'Pearl',
      starRating: 3,
      isPublished: false,
    });
    await prisma.hotel.update({ where: { id: hotel.id }, data: { vendorId: vendor.id } });
    const room = await createHotelRoomType(prisma, hotel.id);
    await createHotelRate(prisma, room.id, { pricePerNight: 9_000 });
    const publicIds = async () =>
      (await publicHotels().expect(200)).body.data.map((row: { id: string }) => row.id);
    expect(await publicIds()).not.toContain(hotel.id);

    const changed = await patch(hotel.id, {
      name: ' Pearl Continental ',
      starRating: null,
      vendorId: null,
      isPublished: true,
    }).expect(200);
    expect(changed.body).toMatchObject({
      name: 'Pearl Continental',
      starRating: null,
      vendor: null,
      isPublished: true,
      address: hotel.address,
    });
    expect((await publicHotels().expect(200)).body.data[0].startingPrice).toBeNull();
    await patch(hotel.id, { isPricePublic: true }).expect(200);
    expect((await publicHotels().expect(200)).body.data[0].startingPrice).toBe(9_000);

    const empty = await patch(hotel.id, {}).expect(400);
    expect(empty.body.message).toBe('Send at least one field to change');
    await patch(hotel.id, { name: null }).expect(400);
    await patch(hotel.id, { address: '' }).expect(400);
    await patch(hotel.id, { isPublished: null }).expect(400);

    const archived = await archive(hotel.id).expect(200);
    expect(archived.body.archivedAt).not.toBeNull();
    expect(await prisma.hotel.count({ where: { id: hotel.id } })).toBe(1);
    expect(await publicIds()).not.toContain(hotel.id);
    for (const response of [
      await detail(hotel.id),
      await patch(hotel.id, { name: 'Again' }),
      await archive(hotel.id),
      await putImages(hotel.id, []),
      await agent('operations')
        .post(`/api/v1/admin/hotels/${hotel.id}/room-types`)
        .send({ name: 'Suite', capacity: 2 }),
    ]) {
      expect(response.status).toBe(404);
      expect(response.body.message).toBe(NOT_FOUND);
    }
    await archive('not-a-uuid').expect(404);
  });

  it('AC-6 replaces images in order, keeps ids, archives the rest and the public card follows', async () => {
    const destination = await createDestination(prisma);
    const hotel = await createHotel(prisma, destination.id);
    const a = await createHotelImage(prisma, hotel.id, 'https://images.example.com/a.jpg');
    const b = await createHotelImage(prisma, hotel.id, 'https://images.example.com/b.jpg', {
      sortOrder: 1,
    });

    const replaced = await putImages(hotel.id, [
      { id: b.id, url: 'https://images.example.com/b.jpg', caption: ' Pool ' },
      { url: 'https://images.example.com/c.jpg', caption: '' },
    ]).expect(200);
    expect(replaced.body.data).toEqual([
      { id: b.id, url: 'https://images.example.com/b.jpg', caption: 'Pool', sortOrder: 0 },
      expect.objectContaining({ url: 'https://images.example.com/c.jpg', caption: null }),
    ]);
    expect((await prisma.hotelImage.findUniqueOrThrow({ where: { id: a.id } })).deletedAt).not.toBe(
      null,
    );
    const card = (await publicHotels().expect(200)).body.data[0];
    expect(card.coverImageUrl).toBe('https://images.example.com/b.jpg');
    expect(card.images).toHaveLength(2);

    const before = await prisma.hotelImage.findMany({ where: { deletedAt: null } });
    for (const [images, field] of [
      [[{ url: 'http://images.example.com/x.jpg' }], 'images.0.url'],
      [
        [{ url: 'https://images.example.com/x.jpg' }, { url: 'https://images.example.com/x.jpg' }],
        'images.1.url',
      ],
      [[{ id: a.id, url: 'https://images.example.com/a.jpg' }], 'images.0.id'],
    ] as const) {
      const response = await putImages(hotel.id, [...images]).expect(400);
      expect(fields(response.body)).toContain(field);
    }
    const unknown = await putImages(hotel.id, [
      { id: randomUUID(), url: 'https://images.example.com/z.jpg' },
    ]).expect(400);
    expect(unknown.body.errors[0].message).toBe('This item does not belong to this hotel');
    const tooMany = Array.from({ length: 21 }, (_, index) => ({
      url: `https://images.example.com/${index}.jpg`,
    }));
    await putImages(hotel.id, tooMany).expect(400);
    expect(await prisma.hotelImage.findMany({ where: { deletedAt: null } })).toEqual(before);
  });

  it('AC-11 lets each role use exactly the hotel routes the matrix allows', async () => {
    const destination = await createDestination(prisma);
    const hotel = await createHotel(prisma, destination.id);
    for (const role of ROLES) {
      const canRead = role !== 'customer';
      // M4-12: admins manage content too.
      const canWrite = role === 'super_admin' || role === 'admin' || role === 'operations';
      const read = canRead ? 200 : 403;
      await list({}, role).expect(read);
      await detail(hotel.id, role).expect(read);
      const created = await create(
        { name: `Role ${role}`, address: 'Road', destinationId: destination.id },
        role,
      );
      expect(created.status).toBe(canWrite ? 201 : 403);
      await patch(hotel.id, { isPublished: true }, role).expect(canWrite ? 200 : 403);
      await putImages(hotel.id, [], role).expect(canWrite ? 200 : 403);
      if (canWrite) await archive(created.body.id, role).expect(200);
      else await archive(hotel.id, role).expect(403);
    }

    const server = () => request(app.getHttpServer());
    const id = hotel.id;
    for (const call of [
      () => server().get('/api/v1/admin/hotels'),
      () => server().get(`/api/v1/admin/hotels/${id}`),
      () => server().post('/api/v1/admin/hotels').send({}),
      () => server().patch(`/api/v1/admin/hotels/${id}`).send({}),
      () => server().delete(`/api/v1/admin/hotels/${id}`),
      () => server().put(`/api/v1/admin/hotels/${id}/images`).send({ images: [] }),
    ])
      expect((await call()).status).toBe(401);
  });
});
