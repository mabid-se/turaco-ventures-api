import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import {
  createVehicle,
  createVehicleImage,
  createVehicleRate,
} from './factories/public-content.factory.js';
import { createVendor } from './factories/vendor.factory.js';
import type { SignedInAgent } from './helpers/auth-session.js';
import { signInAs } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

const ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];
const NOT_FOUND = 'Vehicle not found';
const DETAIL_KEYS = [
  'createdBy',
  'archivedAt',
  'capacity',
  'createdAt',
  'description',
  'features',
  'id',
  'images',
  'isPricePublic',
  'isPublished',
  'name',
  'slug',
  'rates',
  'type',
  'updatedAt',
  'vendor',
].sort();
const LIST_KEYS = [
  'createdBy',
  'archivedAt',
  'capacity',
  'coverImageUrl',
  'id',
  'isPricePublic',
  'isPublished',
  'name',
  'slug',
  'rateCount',
  'type',
  'updatedAt',
  'vendor',
].sort();
const BASE = { name: 'Toyota Prado', type: 'jeep', capacity: 6, description: 'Four by four' };

type ErrorBody = { message?: string; errors?: Array<{ field: string; message: string }> };

function fields(body: ErrorBody): string[] {
  return (body.errors ?? []).map((error) => error.field);
}

describe('Admin vehicles (e2e)', () => {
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
    await prisma.vehicleRate.deleteMany({});
    await prisma.vehicleImage.deleteMany({});
    await prisma.vehicle.deleteMany({});
    await prisma.vendor.deleteMany({});
  });

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) throw new Error(`No signed-in agent for ${role}`);
    return found;
  }

  const list = (query: Record<string, unknown> = {}, role: Role = 'sales') =>
    agent(role).get('/api/v1/admin/vehicles').query(query);
  const detail = (id: string, role: Role = 'sales') =>
    agent(role).get(`/api/v1/admin/vehicles/${id}`);
  const create = (body: Record<string, unknown>, role: Role = 'operations') =>
    agent(role).post('/api/v1/admin/vehicles').send(body);
  const patch = (id: string, body: Record<string, unknown>, role: Role = 'operations') =>
    agent(role).patch(`/api/v1/admin/vehicles/${id}`).send(body);
  const archive = (id: string, role: Role = 'operations') =>
    agent(role).delete(`/api/v1/admin/vehicles/${id}`);
  const putImages = (id: string, images: unknown[], role: Role = 'operations') =>
    agent(role).put(`/api/v1/admin/vehicles/${id}/images`).send({ images });
  const publicVehicles = () => request(app.getHttpServer()).get('/api/v1/public/vehicles');

  it('AC-1 lists active vehicles by name, hides archived and combines filters with AND', async () => {
    const vendor = await createVendor(prisma, { name: 'Northern Wheels', types: ['transport'] });
    const alpha = await createVehicle(prisma, {
      name: 'Alpha Hiace',
      type: 'van',
      isPublished: false,
    });
    await prisma.vehicle.update({ where: { id: alpha.id }, data: { vendorId: vendor.id } });
    const bravo = await createVehicle(prisma, { name: 'Bravo Prado', type: 'jeep' });
    await createVehicle(prisma, { name: 'Old Coaster', deletedAt: new Date() });
    await createVehicleImage(prisma, bravo.id, 'https://images.example.com/bravo.jpg');
    await createVehicleRate(prisma, bravo.id);

    const all = await list().expect(200);
    expect(all.body.meta).toEqual({ page: 1, pageSize: 20, total: 2 });
    expect(all.body.data.map((row: { name: string }) => row.name)).toEqual([
      'Alpha Hiace',
      'Bravo Prado',
    ]);
    expect(Object.keys(all.body.data[0]).sort()).toEqual(LIST_KEYS);
    expect(all.body.data[0].vendor).toEqual({
      id: vendor.id,
      name: 'Northern Wheels',
      code: `TVN-${String(vendor.codeNumber).padStart(3, '0')}`,
    });
    expect(all.body.data[1]).toMatchObject({
      coverImageUrl: 'https://images.example.com/bravo.jpg',
      rateCount: 1,
      vendor: null,
    });

    const names = async (query: Record<string, unknown>) =>
      (await list(query).expect(200)).body.data.map((row: { name: string }) => row.name);
    expect(await names({ type: 'van' })).toEqual(['Alpha Hiace']);
    expect(await names({ vendorId: vendor.id })).toEqual(['Alpha Hiace']);
    expect(await names({ status: 'draft' })).toEqual(['Alpha Hiace']);
    expect(await names({ q: 'PRADO' })).toEqual(['Bravo Prado']);
    expect(await names({ type: 'van', status: 'published' })).toEqual([]);
    const archived = await list({ archived: true }).expect(200);
    expect(archived.body.meta.total).toBe(1);
    expect(archived.body.data[0].archivedAt).not.toBeNull();

    for (const query of [
      { pageSize: 51 },
      { vendorId: 'not-a-uuid' },
      { type: 'boat' },
      { status: 'yes' },
      { q: 'x'.repeat(101) },
    ])
      await list(query).expect(400);
  });

  it('M3-09 AC-7 type and status take several values, included or excluded', async () => {
    const names = async (query: Record<string, unknown>) =>
      ((await list(query).expect(200)).body.data as Array<{ name: string }>)
        .map((row) => row.name)
        .sort();
    await createVehicle(prisma, { name: 'Alpha Car', type: 'car', isPricePublic: true });
    await createVehicle(prisma, { name: 'Bravo Hiace', type: 'van', isPublished: false });
    await createVehicle(prisma, { name: 'Charlie Prado', type: 'jeep' });

    expect(await names({ type: ['car', 'van'] })).toEqual(['Alpha Car', 'Bravo Hiace']);
    expect(await names({ type: ['car', 'van'], typeMode: 'exclude' })).toEqual(['Charlie Prado']);
    expect(await names({ status: ['published', 'price_hidden'] })).toEqual(['Charlie Prado']);
    expect(await names({ status: 'draft', statusMode: 'exclude' })).toEqual([
      'Alpha Car',
      'Charlie Prado',
    ]);
    expect(await names({ status: 'price_shown' })).toEqual(['Alpha Car']);
    expect(await names({ type: 'jeep', status: 'published' })).toEqual(['Charlie Prado']);
    // M3-09 AC-8 and AC-9
    expect(await names({ published: false })).toHaveLength(3);
    expect(await names({ typeMode: 'exclude', statusMode: 'exclude' })).toHaveLength(3);
    for (const [query, field] of [
      [{ type: ['car', 'boat'] }, 'type'],
      [{ typeMode: 'nearby' }, 'typeMode'],
      [{ status: 'featured' }, 'status'],
      [{ statusMode: 'without' }, 'statusMode'],
    ] as Array<[Record<string, unknown>, string]>) {
      const response = await list(query).expect(400);
      expect(response.body.errors.map((error: { field: string }) => error.field)).toContain(field);
    }
  });

  it('AC-2 creates a vehicle with trimmed text and the documented defaults', async () => {
    const created = await create({
      name: '  Toyota Prado ',
      type: 'jeep',
      capacity: 6,
      description: ' Four by four for the north ',
      features: [' AC ', 'Roof rack'],
      id: randomUUID(),
      deletedAt: null,
    }).expect(201);
    expect(Object.keys(created.body).sort()).toEqual(DETAIL_KEYS);
    expect(created.body).toMatchObject({
      name: 'Toyota Prado',
      type: 'jeep',
      capacity: 6,
      description: 'Four by four for the north',
      features: ['AC', 'Roof rack'],
      vendor: null,
      isPublished: false,
      isPricePublic: false,
      images: [],
      rates: [],
      archivedAt: null,
    });
    const plain = await create(BASE).expect(201);
    expect(plain.body.features).toEqual([]);
    await create(BASE).expect(201);

    for (const body of [
      { type: 'jeep', capacity: 6, description: 'Text' },
      { ...BASE, name: '   ' },
      { ...BASE, name: 'x'.repeat(121) },
      { ...BASE, type: 'boat' },
      { ...BASE, capacity: 0 },
      { ...BASE, capacity: 61 },
      { ...BASE, capacity: 2.5 },
      { ...BASE, description: ' ' },
      { ...BASE, description: 'x'.repeat(1_001) },
      { ...BASE, features: Array.from({ length: 21 }, (_, index) => `F${index}`) },
      { ...BASE, features: [' '] },
      { ...BASE, features: ['x'.repeat(61)] },
    ])
      await create(body).expect(400);
  });

  it('AC-3 refuses vendors that are unknown, archived or not transport vendors', async () => {
    const hotelVendor = await createVendor(prisma, { types: ['hotel'] });
    const archivedVendor = await createVendor(prisma, {
      types: ['transport'],
      deletedAt: new Date(),
    });
    const transport = await createVendor(prisma, { types: ['tour_operator', 'transport'] });

    for (const vendorId of [randomUUID(), hotelVendor.id, archivedVendor.id]) {
      const response = await create({ ...BASE, vendorId }).expect(400);
      expect(response.body.errors).toEqual([
        { field: 'vendorId', message: 'Choose an active transport vendor' },
      ]);
    }
    expect(await prisma.vehicle.count()).toBe(0);

    const created = await create({ ...BASE, vendorId: transport.id }).expect(201);
    expect(created.body.vendor.id).toBe(transport.id);
    const refused = await patch(created.body.id, { vendorId: hotelVendor.id }).expect(400);
    expect(fields(refused.body)).toEqual(['vendorId']);
    expect((await detail(created.body.id).expect(200)).body.vendor.id).toBe(transport.id);
  });

  it('AC-4 returns the full detail with the vendor code, ordered images and rates', async () => {
    const vendor = await createVendor(prisma, { name: 'Skardu Transport', types: ['transport'] });
    const vehicle = await createVehicle(prisma, { name: 'Coaster', type: 'coaster', capacity: 29 });
    await prisma.vehicle.update({ where: { id: vehicle.id }, data: { vendorId: vendor.id } });
    await createVehicleImage(prisma, vehicle.id, 'https://images.example.com/b.jpg', {
      sortOrder: 1,
    });
    await createVehicleImage(prisma, vehicle.id, 'https://images.example.com/a.jpg', {
      sortOrder: 0,
      caption: 'Front',
    });
    const gone = await createVehicleImage(prisma, vehicle.id, 'https://images.example.com/x.jpg');
    await prisma.vehicleImage.update({ where: { id: gone.id }, data: { deletedAt: new Date() } });
    await createVehicleRate(prisma, vehicle.id, {
      pricePerDay: 30_000,
      validFrom: new Date('2026-06-01'),
      validTo: new Date('2026-08-31'),
      seasonLabel: 'Summer peak',
    });
    await createVehicleRate(prisma, vehicle.id, { pricePerDay: 22_000 });
    const oldRate = await createVehicleRate(prisma, vehicle.id, { pricePerDay: 1 });
    await prisma.vehicleRate.update({ where: { id: oldRate.id }, data: { deletedAt: new Date() } });

    const body = (await detail(vehicle.id).expect(200)).body;
    expect(Object.keys(body).sort()).toEqual(DETAIL_KEYS);
    expect(body).toMatchObject({ name: 'Coaster', type: 'coaster', capacity: 29 });
    expect(body.vendor).toMatchObject({ id: vendor.id, name: 'Skardu Transport' });
    expect(body.vendor.code).toMatch(/^TVN-\d{3,}$/);
    expect(body.images.map((image: { url: string }) => image.url)).toEqual([
      'https://images.example.com/a.jpg',
      'https://images.example.com/b.jpg',
    ]);
    expect(body.images[0].caption).toBe('Front');
    expect(body.rates).toEqual([
      expect.objectContaining({ pricePerDay: 22_000, validFrom: null, validTo: null }),
      expect.objectContaining({
        pricePerDay: 30_000,
        validFrom: '2026-06-01',
        validTo: '2026-08-31',
        seasonLabel: 'Summer peak',
      }),
    ]);
    await detail('not-a-uuid').expect(404);
    expect((await detail(randomUUID()).expect(404)).body.message).toBe(NOT_FOUND);
  });

  it('AC-5 updates, publishes and archives, and the public list follows at once', async () => {
    const vendor = await createVendor(prisma, { types: ['transport'] });
    const vehicle = await createVehicle(prisma, { name: 'Hiace', type: 'van', isPublished: false });
    await prisma.vehicle.update({ where: { id: vehicle.id }, data: { vendorId: vendor.id } });
    await createVehicleRate(prisma, vehicle.id, { pricePerDay: 18_000 });
    const publicIds = async () =>
      (await publicVehicles().expect(200)).body.data.map((row: { id: string }) => row.id);
    expect(await publicIds()).not.toContain(vehicle.id);

    const changed = await patch(vehicle.id, {
      name: ' Toyota Hiace ',
      capacity: 14,
      features: ['AC'],
      vendorId: null,
      isPublished: true,
    }).expect(200);
    expect(changed.body).toMatchObject({
      name: 'Toyota Hiace',
      capacity: 14,
      features: ['AC'],
      vendor: null,
      isPublished: true,
      type: 'van',
      description: vehicle.description,
    });
    expect((await publicVehicles().expect(200)).body.data[0].startingPrice).toBeNull();
    await patch(vehicle.id, { isPricePublic: true }).expect(200);
    expect((await publicVehicles().expect(200)).body.data[0].startingPrice).toBe(18_000);

    const empty = await patch(vehicle.id, {}).expect(400);
    expect(empty.body.message).toBe('Send at least one field to change');
    for (const body of [
      { name: null },
      { type: null },
      { capacity: null },
      { description: '' },
      { features: null },
      { isPublished: null },
    ])
      await patch(vehicle.id, body).expect(400);

    const archived = await archive(vehicle.id).expect(200);
    expect(archived.body.archivedAt).not.toBeNull();
    expect(await prisma.vehicle.count({ where: { id: vehicle.id } })).toBe(1);
    expect(await publicIds()).not.toContain(vehicle.id);
    for (const response of [
      await detail(vehicle.id),
      await patch(vehicle.id, { name: 'Again' }),
      await archive(vehicle.id),
      await putImages(vehicle.id, []),
      await agent('operations')
        .post(`/api/v1/admin/vehicles/${vehicle.id}/rates`)
        .send({ pricePerDay: 1 }),
    ]) {
      expect(response.status).toBe(404);
      expect(response.body.message).toBe(NOT_FOUND);
    }
    await archive('not-a-uuid').expect(404);
  });

  it('AC-6 replaces images in order, keeps ids, archives the rest and the public card follows', async () => {
    const vehicle = await createVehicle(prisma);
    const a = await createVehicleImage(prisma, vehicle.id, 'https://images.example.com/a.jpg');
    const b = await createVehicleImage(prisma, vehicle.id, 'https://images.example.com/b.jpg', {
      sortOrder: 1,
    });

    const replaced = await putImages(vehicle.id, [
      { id: b.id, url: 'https://images.example.com/b.jpg', caption: ' Inside ' },
      { url: 'https://images.example.com/c.jpg', caption: '' },
    ]).expect(200);
    expect(replaced.body.data).toEqual([
      { id: b.id, url: 'https://images.example.com/b.jpg', caption: 'Inside', sortOrder: 0 },
      expect.objectContaining({ url: 'https://images.example.com/c.jpg', caption: null }),
    ]);
    const archivedImage = await prisma.vehicleImage.findUniqueOrThrow({ where: { id: a.id } });
    expect(archivedImage.deletedAt).not.toBeNull();
    const card = (await publicVehicles().expect(200)).body.data[0];
    expect(card.coverImageUrl).toBe('https://images.example.com/b.jpg');
    expect(card.images).toHaveLength(2);

    const before = await prisma.vehicleImage.findMany({ where: { deletedAt: null } });
    for (const [images, field] of [
      [[{ url: 'http://images.example.com/x.jpg' }], 'images.0.url'],
      [
        [{ url: 'https://images.example.com/x.jpg' }, { url: 'https://images.example.com/x.jpg' }],
        'images.1.url',
      ],
      [[{ id: a.id, url: 'https://images.example.com/a.jpg' }], 'images.0.id'],
    ] as const) {
      const response = await putImages(vehicle.id, [...images]).expect(400);
      expect(fields(response.body)).toContain(field);
    }
    const unknown = await putImages(vehicle.id, [
      { id: randomUUID(), url: 'https://images.example.com/z.jpg' },
    ]).expect(400);
    expect(unknown.body.errors[0].message).toBe('This item does not belong to this vehicle');
    const tooMany = Array.from({ length: 21 }, (_, index) => ({
      url: `https://images.example.com/${index}.jpg`,
    }));
    await putImages(vehicle.id, tooMany).expect(400);
    expect(await prisma.vehicleImage.findMany({ where: { deletedAt: null } })).toEqual(before);
  });

  it('AC-10 lets each role use exactly the vehicle routes the matrix allows', async () => {
    const vehicle = await createVehicle(prisma);
    for (const role of ROLES) {
      const canRead = role !== 'customer';
      // M4-12: admins manage content too.
      const canWrite = role === 'super_admin' || role === 'admin' || role === 'operations';
      const read = canRead ? 200 : 403;
      await list({}, role).expect(read);
      await detail(vehicle.id, role).expect(read);
      const created = await create({ ...BASE, name: `Role ${role}` }, role);
      expect(created.status).toBe(canWrite ? 201 : 403);
      await patch(vehicle.id, { isPublished: true }, role).expect(canWrite ? 200 : 403);
      await putImages(vehicle.id, [], role).expect(canWrite ? 200 : 403);
      if (canWrite) await archive(created.body.id, role).expect(200);
      else await archive(vehicle.id, role).expect(403);
    }

    const server = () => request(app.getHttpServer());
    const id = vehicle.id;
    for (const call of [
      () => server().get('/api/v1/admin/vehicles'),
      () => server().get(`/api/v1/admin/vehicles/${id}`),
      () => server().post('/api/v1/admin/vehicles').send({}),
      () => server().patch(`/api/v1/admin/vehicles/${id}`).send({}),
      () => server().delete(`/api/v1/admin/vehicles/${id}`),
      () => server().put(`/api/v1/admin/vehicles/${id}/images`).send({ images: [] }),
    ])
      expect((await call()).status).toBe(401);
  });
});
