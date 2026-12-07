import type { INestApplication } from '@nestjs/common';
import { Logger } from '@nestjs/common';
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
  createHotelRate,
  createHotelRoomType,
} from './factories/public-content.factory.js';
import type { SignedInAgent } from './helpers/auth-session.js';
import { signInAs } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

const ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];
const SUMMER = { validFrom: '2026-06-01', validTo: '2026-08-31' };
const OVERLAP_MESSAGE = 'These dates overlap the rate from June 1st, 2026 to August 31st, 2026';

type RateBody = { costPrice?: unknown; [key: string]: unknown };

describe('Admin hotel room types and rates (e2e)', () => {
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
    await prisma.destination.deleteMany({});
  });

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) throw new Error(`No signed-in agent for ${role}`);
    return found;
  }

  const addRoomType = (hotelId: string, body: Record<string, unknown>, role: Role = 'operations') =>
    agent(role).post(`/api/v1/admin/hotels/${hotelId}/room-types`).send(body);
  const patchRoomType = (id: string, body: Record<string, unknown>, role: Role = 'operations') =>
    agent(role).patch(`/api/v1/admin/room-types/${id}`).send(body);
  const archiveRoomType = (id: string, role: Role = 'operations') =>
    agent(role).delete(`/api/v1/admin/room-types/${id}`);
  const addRate = (roomTypeId: string, body: RateBody, role: Role = 'operations') =>
    agent(role).post(`/api/v1/admin/room-types/${roomTypeId}/rates`).send(body);
  const patchRate = (id: string, body: RateBody, role: Role = 'operations') =>
    agent(role).patch(`/api/v1/admin/hotel-rates/${id}`).send(body);
  const archiveRate = (id: string, role: Role = 'operations') =>
    agent(role).delete(`/api/v1/admin/hotel-rates/${id}`);
  const hotelDetail = (id: string, role: Role = 'sales') =>
    agent(role).get(`/api/v1/admin/hotels/${id}`);

  async function setup() {
    const destination = await createDestination(prisma);
    const hotel = await createHotel(prisma, destination.id, { isPricePublic: true });
    const room = await createHotelRoomType(prisma, hotel.id, { name: 'Deluxe' });
    return { destination, hotel, room };
  }

  it('AC-7 adds, changes and archives room types, and refuses a name the hotel already used', async () => {
    const { hotel, room } = await setup();
    const family = await addRoomType(hotel.id, { name: ' Family ', capacity: 4 }).expect(201);
    expect(family.body).toEqual({
      id: expect.any(String),
      name: 'Family',
      capacity: 4,
      rates: [],
      archivedAt: null,
      updatedAt: expect.any(String),
    });
    const duplicate = await addRoomType(hotel.id, { name: 'deluxe', capacity: 2 }).expect(409);
    expect(duplicate.body.message).toBe('This hotel already has a room type named deluxe');
    await patchRoomType(family.body.id, { name: 'DELUXE' }).expect(409);
    const changed = await patchRoomType(family.body.id, { capacity: 5 }).expect(200);
    expect(changed.body).toMatchObject({ name: 'Family', capacity: 5 });
    await patchRoomType(family.body.id, { name: 'family' }).expect(200);
    for (const body of [{}, { capacity: 21 }, { capacity: 0 }, { name: ' ' }, { name: null }])
      await patchRoomType(family.body.id, body).expect(400);
    await addRoomType(hotel.id, { name: 'x'.repeat(61), capacity: 2 }).expect(400);

    await createHotelRate(prisma, room.id);
    await createHotelRate(prisma, room.id, {
      validFrom: new Date(SUMMER.validFrom),
      validTo: new Date(SUMMER.validTo),
    });
    const archived = await archiveRoomType(room.id).expect(200);
    expect(archived.body.archivedAt).not.toBeNull();
    expect(await prisma.hotelRate.count({ where: { roomTypeId: room.id, deletedAt: null } })).toBe(
      0,
    );
    const roomIds = (await hotelDetail(hotel.id).expect(200)).body.roomTypes.map(
      (row: { id: string }) => row.id,
    );
    expect(roomIds).toEqual([family.body.id]);
    const card = (await request(app.getHttpServer()).get('/api/v1/public/hotels').expect(200)).body
      .data[0];
    expect(card.roomTypes.map((row: { id: string }) => row.id)).toEqual([family.body.id]);

    await addRoomType(hotel.id, { name: 'Deluxe', capacity: 2 }).expect(409);
    for (const response of [
      await patchRoomType(room.id, { capacity: 3 }),
      await archiveRoomType(room.id),
      await addRate(room.id, { pricePerNight: 1_000 }),
      await patchRoomType(randomUUID(), { capacity: 3 }),
    ]) {
      expect(response.status).toBe(404);
      expect(response.body.message).toBe('Room type not found');
    }
    await prisma.hotel.update({ where: { id: hotel.id }, data: { deletedAt: new Date() } });
    await patchRoomType(family.body.id, { capacity: 3 }).expect(404);
  });

  it('AC-8 keeps one always-valid rate and no shared days per room type', async () => {
    const { hotel, room } = await setup();
    const other = await createHotelRoomType(prisma, hotel.id, { name: 'Family' });
    const always = await addRate(room.id, { pricePerNight: 12_000 }).expect(201);
    expect(always.body).toMatchObject({ validFrom: null, validTo: null, seasonLabel: null });
    const second = await addRate(room.id, { pricePerNight: 11_000 }).expect(409);
    expect(second.body.message).toBe('This room type already has an always-valid rate');
    await addRate(room.id, { pricePerNight: 18_000, ...SUMMER, seasonLabel: 'Summer' }).expect(201);
    const overlap = await addRate(room.id, {
      pricePerNight: 15_000,
      validFrom: '2026-08-31',
      validTo: '2026-09-15',
    }).expect(409);
    expect(overlap.body.message).toBe(OVERLAP_MESSAGE);
    await addRate(room.id, {
      pricePerNight: 15_000,
      validFrom: '2026-09-01',
      validTo: '2026-09-30',
    }).expect(201);
    await addRate(other.id, { pricePerNight: 20_000, ...SUMMER }).expect(201);
    await addRate(other.id, { pricePerNight: 20_000 }).expect(201);

    for (const [body, field] of [
      [{ pricePerNight: 1, validFrom: '2027-01-01' }, 'validTo'],
      [{ pricePerNight: 1, validTo: '2027-01-01', validFrom: null }, 'validFrom'],
      [{ pricePerNight: 1, validFrom: '2027-01-02', validTo: '2027-01-01' }, 'validTo'],
      [{ pricePerNight: 1, validFrom: '2027-02-30', validTo: '2027-03-01' }, 'validFrom'],
      [{ pricePerNight: 1, validFrom: '01-06-2027', validTo: '2027-07-01' }, 'validFrom'],
    ] as const) {
      const response = await addRate(room.id, body).expect(400);
      expect(response.body.errors.map((error: { field: string }) => error.field)).toContain(field);
    }
  });

  it('AC-9 changes and archives rates, skips the rate itself and lets only one of two parallel saves win', async () => {
    const { room } = await setup();
    const summer = await addRate(room.id, { pricePerNight: 18_000, ...SUMMER }).expect(201);
    const autumn = await addRate(room.id, {
      pricePerNight: 15_000,
      validFrom: '2026-09-01',
      validTo: '2026-09-30',
    }).expect(201);

    const changed = await patchRate(summer.body.id, {
      pricePerNight: 19_000,
      seasonLabel: '',
      validFrom: '2026-06-15',
    }).expect(200);
    expect(changed.body).toMatchObject({
      pricePerNight: 19_000,
      seasonLabel: null,
      validFrom: '2026-06-15',
      validTo: '2026-08-31',
    });
    await patchRate(summer.body.id, { validTo: '2026-09-01' }).expect(409);
    await patchRate(autumn.body.id, { validFrom: null }).expect(400);
    for (const body of [
      {},
      { pricePerNight: 0 },
      { pricePerNight: 10_000_001 },
      { pricePerNight: 1.5 },
      { pricePerNight: null },
    ])
      await patchRate(summer.body.id, body).expect(400);

    const archived = await archiveRate(summer.body.id).expect(200);
    expect(archived.body.archivedAt).not.toBeNull();
    expect((await patchRate(summer.body.id, { pricePerNight: 1 }).expect(404)).body.message).toBe(
      'Rate not found',
    );
    await archiveRate(randomUUID()).expect(404);
    await addRate(room.id, { pricePerNight: 18_000, ...SUMMER }).expect(201);

    const parallel = await Promise.all([
      addRate(room.id, { pricePerNight: 9_000, validFrom: '2027-01-01', validTo: '2027-01-31' }),
      addRate(room.id, { pricePerNight: 9_500, validFrom: '2027-01-15', validTo: '2027-02-15' }),
    ]);
    expect(parallel.map((response) => response.status).sort()).toEqual([201, 409]);
  });

  it('AC-10 shows and accepts the cost price for the super admin only, never publicly', async () => {
    const { hotel, room } = await setup();
    const created = await addRate(
      room.id,
      { pricePerNight: 12_000, costPrice: 9_000 },
      'super_admin',
    ).expect(201);
    expect(created.body.costPrice).toBe(9_000);
    const saved = await prisma.hotelRate.findUniqueOrThrow({ where: { id: created.body.id } });
    expect(saved.costPrice).toBe(9_000);
    const ownerView = (await hotelDetail(hotel.id, 'super_admin').expect(200)).body;
    expect(ownerView.roomTypes[0].rates[0].costPrice).toBe(9_000);

    for (const role of ['admin', 'sales', 'operations', 'accounts'] as Role[]) {
      const text = (await hotelDetail(hotel.id, role).expect(200)).text;
      expect(text).not.toContain('costPrice');
    }
    for (const response of [
      await addRate(room.id, { pricePerNight: 1, ...SUMMER, costPrice: 1 }),
      await addRate(room.id, { pricePerNight: 1, ...SUMMER, costPrice: null }),
      await patchRate(created.body.id, { costPrice: 1 }),
    ]) {
      expect(response.status).toBe(403);
      expect(response.body.message).toBe('Only the super admin can set the cost price');
    }
    const byOperations = await patchRate(created.body.id, { pricePerNight: 13_000 }).expect(200);
    expect(Object.keys(byOperations.body)).not.toContain('costPrice');
    expect(
      (await prisma.hotelRate.findUniqueOrThrow({ where: { id: created.body.id } })).costPrice,
    ).toBe(9_000);

    const cleared = await patchRate(created.body.id, { costPrice: null }, 'super_admin').expect(
      200,
    );
    expect(cleared.body.costPrice).toBeNull();
    await addRate(room.id, { pricePerNight: 1, ...SUMMER, costPrice: -1 }, 'super_admin').expect(
      400,
    );
    const publicText = (await request(app.getHttpServer()).get('/api/v1/public/hotels').expect(200))
      .text;
    expect(publicText).not.toContain('costPrice');
  });

  it('AC-11 lets each role use exactly the room type and rate routes the matrix allows', async () => {
    const { hotel } = await setup();
    for (const role of ROLES) {
      // M4-12: admins manage content too.
      const allowed = role === 'super_admin' || role === 'admin' || role === 'operations';
      const code = (status: number) => (allowed ? status : 403);
      const room = await createHotelRoomType(prisma, hotel.id);
      const rate = await createHotelRate(prisma, room.id);
      await addRoomType(hotel.id, { name: `Room ${role}`, capacity: 2 }, role).expect(code(201));
      await patchRoomType(room.id, { capacity: 3 }, role).expect(code(200));
      await addRate(room.id, { pricePerNight: 1, ...SUMMER }, role).expect(code(201));
      await patchRate(rate.id, { pricePerNight: 2 }, role).expect(code(200));
      await archiveRate(rate.id, role).expect(code(200));
      await archiveRoomType(room.id, role).expect(code(200));
    }

    const server = () => request(app.getHttpServer());
    const id = randomUUID();
    for (const call of [
      () => server().post(`/api/v1/admin/hotels/${id}/room-types`).send({}),
      () => server().patch(`/api/v1/admin/room-types/${id}`).send({}),
      () => server().delete(`/api/v1/admin/room-types/${id}`),
      () => server().post(`/api/v1/admin/room-types/${id}/rates`).send({}),
      () => server().patch(`/api/v1/admin/hotel-rates/${id}`).send({}),
      () => server().delete(`/api/v1/admin/hotel-rates/${id}`),
    ])
      expect((await call()).status).toBe(401);
  });

  it('AC-12 logs ids, field names and counts, never prices or text', async () => {
    const destination = await createDestination(prisma);
    const lines: string[] = [];
    const spy = vi.spyOn(Logger.prototype, 'log').mockImplementation((message: unknown) => {
      lines.push(String(message));
    });
    try {
      const hotel = await agent('super_admin')
        .post('/api/v1/admin/hotels')
        .send({ name: 'Secret Name', address: 'Secret Road', destinationId: destination.id })
        .expect(201);
      const room = await addRoomType(hotel.body.id, { name: 'Hidden Suite', capacity: 2 }).expect(
        201,
      );
      const rate = await addRate(
        room.body.id,
        { pricePerNight: 8_888, costPrice: 7_777, seasonLabel: 'Quiet label' },
        'super_admin',
      ).expect(201);
      await patchRate(rate.body.id, { pricePerNight: 8_889 }).expect(200);
      await archiveRate(rate.body.id).expect(200);
      await archiveRoomType(room.body.id).expect(200);
    } finally {
      spy.mockRestore();
    }
    const writes = lines.filter((line) => line.startsWith('Hotel '));
    expect(writes).toHaveLength(6);
    expect(writes[2]).toMatch(/^Hotel rate created rateId=\S+ roomTypeId=\S+ dated=false/);
    expect(writes[2]).toContain('costPrice=set');
    expect(writes[3]).toContain('fields=<pricePerNight>');
    expect(writes[5]).toContain('rates=0');
    const joined = writes.join('\n');
    for (const secret of ['Secret', 'Hidden', 'Quiet', '8888', '8889', '7777'])
      expect(joined).not.toContain(secret);
  });
});
