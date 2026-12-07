import type { INestApplication } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { createVehicle, createVehicleRate } from './factories/public-content.factory.js';
import type { SignedInAgent } from './helpers/auth-session.js';
import { signInAs } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

const ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];
const SUMMER = { validFrom: '2026-06-01', validTo: '2026-08-31' };
const OVERLAP_MESSAGE = 'These dates overlap the rate from June 1st, 2026 to August 31st, 2026';

type RateBody = { costPrice?: unknown; [key: string]: unknown };

describe('Admin vehicle rates (e2e)', () => {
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
  });

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) throw new Error(`No signed-in agent for ${role}`);
    return found;
  }

  const addRate = (vehicleId: string, body: RateBody, role: Role = 'operations') =>
    agent(role).post(`/api/v1/admin/vehicles/${vehicleId}/rates`).send(body);
  const patchRate = (id: string, body: RateBody, role: Role = 'operations') =>
    agent(role).patch(`/api/v1/admin/vehicle-rates/${id}`).send(body);
  const archiveRate = (id: string, role: Role = 'operations') =>
    agent(role).delete(`/api/v1/admin/vehicle-rates/${id}`);
  const vehicleDetail = (id: string, role: Role = 'sales') =>
    agent(role).get(`/api/v1/admin/vehicles/${id}`);

  it('AC-7 keeps one always-valid rate and no shared days per vehicle', async () => {
    const vehicle = await createVehicle(prisma);
    const other = await createVehicle(prisma);
    const always = await addRate(vehicle.id, { pricePerDay: 22_000 }).expect(201);
    expect(always.body).toEqual({
      id: expect.any(String),
      pricePerDay: 22_000,
      validFrom: null,
      validTo: null,
      seasonLabel: null,
      archivedAt: null,
      updatedAt: expect.any(String),
    });
    const second = await addRate(vehicle.id, { pricePerDay: 21_000 }).expect(409);
    expect(second.body.message).toBe('This vehicle already has an always-valid rate');
    const summer = await addRate(vehicle.id, {
      pricePerDay: 30_000,
      ...SUMMER,
      seasonLabel: ' Summer ',
    }).expect(201);
    expect(summer.body).toMatchObject({ ...SUMMER, seasonLabel: 'Summer' });
    const overlap = await addRate(vehicle.id, {
      pricePerDay: 25_000,
      validFrom: '2026-08-31',
      validTo: '2026-09-15',
    }).expect(409);
    expect(overlap.body.message).toBe(OVERLAP_MESSAGE);
    await addRate(vehicle.id, {
      pricePerDay: 25_000,
      validFrom: '2026-09-01',
      validTo: '2026-09-30',
    }).expect(201);
    await addRate(other.id, { pricePerDay: 20_000, ...SUMMER }).expect(201);
    await addRate(other.id, { pricePerDay: 20_000 }).expect(201);

    for (const [body, field] of [
      [{ pricePerDay: 1, validFrom: '2027-01-01' }, 'validTo'],
      [{ pricePerDay: 1, validTo: '2027-01-01', validFrom: null }, 'validFrom'],
      [{ pricePerDay: 1, validFrom: '2027-01-02', validTo: '2027-01-01' }, 'validTo'],
      [{ pricePerDay: 1, validFrom: '2027-02-30', validTo: '2027-03-01' }, 'validFrom'],
      [{ pricePerDay: 1, validFrom: '01-06-2027', validTo: '2027-07-01' }, 'validFrom'],
      [{ pricePerDay: 0 }, 'pricePerDay'],
      [{ pricePerDay: 10_000_001 }, 'pricePerDay'],
      [{ pricePerDay: 1, seasonLabel: 'x'.repeat(61) }, 'seasonLabel'],
    ] as const) {
      const response = await addRate(vehicle.id, body).expect(400);
      expect(response.body.errors.map((error: { field: string }) => error.field)).toContain(field);
    }
    expect((await addRate(randomUUID(), { pricePerDay: 1 }).expect(404)).body.message).toBe(
      'Vehicle not found',
    );
  });

  it('AC-8 changes and archives rates, skips the rate itself and lets only one of two parallel saves win', async () => {
    const vehicle = await createVehicle(prisma, { isPricePublic: true });
    const summer = await addRate(vehicle.id, { pricePerDay: 30_000, ...SUMMER }).expect(201);
    const autumn = await addRate(vehicle.id, {
      pricePerDay: 25_000,
      validFrom: '2026-09-01',
      validTo: '2026-09-30',
    }).expect(201);

    const changed = await patchRate(summer.body.id, {
      pricePerDay: 31_000,
      seasonLabel: '',
      validFrom: '2026-06-15',
    }).expect(200);
    expect(changed.body).toMatchObject({
      pricePerDay: 31_000,
      seasonLabel: null,
      validFrom: '2026-06-15',
      validTo: '2026-08-31',
    });
    const clash = await patchRate(summer.body.id, { validTo: '2026-09-01' }).expect(409);
    expect(clash.body.message).toBe(
      'These dates overlap the rate from September 1st, 2026 to September 30th, 2026',
    );
    await patchRate(autumn.body.id, { validFrom: null }).expect(400);
    for (const body of [
      {},
      { pricePerDay: 0 },
      { pricePerDay: 10_000_001 },
      { pricePerDay: 1.5 },
      { pricePerDay: null },
    ])
      await patchRate(summer.body.id, body).expect(400);

    const archived = await archiveRate(summer.body.id).expect(200);
    expect(archived.body.archivedAt).not.toBeNull();
    expect(await prisma.vehicleRate.count({ where: { id: summer.body.id } })).toBe(1);
    expect((await patchRate(summer.body.id, { pricePerDay: 1 }).expect(404)).body.message).toBe(
      'Rate not found',
    );
    await archiveRate(randomUUID()).expect(404);
    await patchRate('not-a-uuid', { pricePerDay: 1 }).expect(400);
    await addRate(vehicle.id, { pricePerDay: 30_000, ...SUMMER }).expect(201);

    const parallel = await Promise.all([
      addRate(vehicle.id, { pricePerDay: 9_000, validFrom: '2027-01-01', validTo: '2027-01-31' }),
      addRate(vehicle.id, { pricePerDay: 9_500, validFrom: '2027-01-15', validTo: '2027-02-15' }),
    ]);
    expect(parallel.map((response) => response.status).sort()).toEqual([201, 409]);

    await prisma.vehicle.update({ where: { id: vehicle.id }, data: { deletedAt: new Date() } });
    await patchRate(autumn.body.id, { pricePerDay: 1 }).expect(404);
    await archiveRate(autumn.body.id).expect(404);
  });

  it('AC-9 shows and accepts the cost price for the super admin only, never publicly', async () => {
    const vehicle = await createVehicle(prisma, { isPricePublic: true });
    const created = await addRate(
      vehicle.id,
      { pricePerDay: 22_000, costPrice: 17_000 },
      'super_admin',
    ).expect(201);
    expect(created.body.costPrice).toBe(17_000);
    const saved = await prisma.vehicleRate.findUniqueOrThrow({ where: { id: created.body.id } });
    expect(saved.costPrice).toBe(17_000);
    const ownerView = (await vehicleDetail(vehicle.id, 'super_admin').expect(200)).body;
    expect(ownerView.rates[0].costPrice).toBe(17_000);

    for (const role of ['admin', 'sales', 'operations', 'accounts'] as Role[]) {
      const text = (await vehicleDetail(vehicle.id, role).expect(200)).text;
      expect(text).not.toContain('costPrice');
    }
    for (const response of [
      await addRate(vehicle.id, { pricePerDay: 1, ...SUMMER, costPrice: 1 }),
      await addRate(vehicle.id, { pricePerDay: 1, ...SUMMER, costPrice: null }),
      await patchRate(created.body.id, { costPrice: 1 }),
    ]) {
      expect(response.status).toBe(403);
      expect(response.body.message).toBe('Only the super admin can set the cost price');
    }
    const byOperations = await patchRate(created.body.id, { pricePerDay: 23_000 }).expect(200);
    expect(Object.keys(byOperations.body)).not.toContain('costPrice');
    expect(
      (await prisma.vehicleRate.findUniqueOrThrow({ where: { id: created.body.id } })).costPrice,
    ).toBe(17_000);

    const cleared = await patchRate(created.body.id, { costPrice: null }, 'super_admin').expect(
      200,
    );
    expect(cleared.body.costPrice).toBeNull();
    await addRate(vehicle.id, { pricePerDay: 1, ...SUMMER, costPrice: -1 }, 'super_admin').expect(
      400,
    );
    const publicText = (
      await request(app.getHttpServer()).get('/api/v1/public/vehicles').expect(200)
    ).text;
    expect(publicText).not.toContain('costPrice');
  });

  it('AC-10 lets each role use exactly the rate routes the matrix allows', async () => {
    for (const role of ROLES) {
      // M4-12: admins manage content too.
      const allowed = role === 'super_admin' || role === 'admin' || role === 'operations';
      const code = (status: number) => (allowed ? status : 403);
      const vehicle = await createVehicle(prisma);
      const rate = await createVehicleRate(prisma, vehicle.id);
      await addRate(vehicle.id, { pricePerDay: 1, ...SUMMER }, role).expect(code(201));
      await patchRate(rate.id, { pricePerDay: 2 }, role).expect(code(200));
      await archiveRate(rate.id, role).expect(code(200));
    }

    const server = () => request(app.getHttpServer());
    const id = randomUUID();
    for (const call of [
      () => server().post(`/api/v1/admin/vehicles/${id}/rates`).send({}),
      () => server().patch(`/api/v1/admin/vehicle-rates/${id}`).send({}),
      () => server().delete(`/api/v1/admin/vehicle-rates/${id}`),
    ])
      expect((await call()).status).toBe(401);
  });

  it('AC-11 logs ids, enum values, field names and counts, never prices or text', async () => {
    const lines: string[] = [];
    const spy = vi.spyOn(Logger.prototype, 'log').mockImplementation((message: unknown) => {
      lines.push(String(message));
    });
    try {
      const vehicle = await agent('super_admin')
        .post('/api/v1/admin/vehicles')
        .send({
          name: 'Secret Name',
          type: 'bus',
          capacity: 45,
          description: 'Hidden text',
          features: ['Quiet feature'],
        })
        .expect(201);
      const id = vehicle.body.id as string;
      await agent('operations')
        .patch(`/api/v1/admin/vehicles/${id}`)
        .send({ name: 'Secret Other', isPublished: true })
        .expect(200);
      await agent('operations')
        .put(`/api/v1/admin/vehicles/${id}/images`)
        .send({ images: [{ url: 'https://images.example.com/secret.jpg' }] })
        .expect(200);
      const rate = await addRate(
        id,
        { pricePerDay: 8_888, costPrice: 7_777, seasonLabel: 'Quiet label' },
        'super_admin',
      ).expect(201);
      await patchRate(rate.body.id, { pricePerDay: 8_889 }).expect(200);
      await archiveRate(rate.body.id).expect(200);
      await agent('operations').delete(`/api/v1/admin/vehicles/${id}`).expect(200);
    } finally {
      spy.mockRestore();
    }
    const writes = lines.filter((line) => line.startsWith('Vehicle '));
    expect(writes).toHaveLength(7);
    expect(writes[0]).toMatch(/^Vehicle created vehicleId=\S+ type=bus vendor=none/);
    expect(writes[1]).toContain('fields=<name,isPublished>');
    expect(writes[2]).toContain('added=1');
    expect(writes[3]).toMatch(/^Vehicle rate created rateId=\S+ vehicleId=\S+ dated=false/);
    expect(writes[3]).toContain('costPrice=set');
    expect(writes[4]).toContain('fields=<pricePerDay>');
    expect(writes[5]).toMatch(/^Vehicle rate archived rateId=\S+/);
    expect(writes[6]).toMatch(/^Vehicle archived vehicleId=\S+/);
    const joined = writes.join('\n');
    for (const secret of ['Secret', 'Hidden', 'Quiet', 'secret.jpg', '8888', '8889', '7777'])
      expect(joined).not.toContain(secret);
  });
});
