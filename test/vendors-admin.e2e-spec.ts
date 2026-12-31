import type { INestApplication } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import {
  createDestination,
  createHotel,
  createVehicle,
} from './factories/public-content.factory.js';
import {
  createVendor,
  linkHotelToVendor,
  linkVehicleToVendor,
} from './factories/vendor.factory.js';
import type { SignedInAgent } from './helpers/auth-session.js';
import { signInAs } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

type Prisma = ReturnType<typeof createTestPrismaClient>;

const LIST_KEYS = [
  'archivedAt',
  'city',
  'code',
  'contactPerson',
  'id',
  'name',
  'phone',
  'types',
  'updatedAt',
];

const DETAIL_KEYS = [
  ...LIST_KEYS,
  'address',
  'createdAt',
  'hotels',
  'notes',
  'secondaryContactName',
  'secondaryPhone',
  'vehicles',
].sort();

const VALID_CREATE = {
  name: 'Karim Hotel Skardu',
  types: ['hotel', 'restaurant'],
  contactPerson: 'Karim Baig',
  countryCode: '+92',
  phoneNumber: '0300 1234567',
  city: 'Skardu',
};

const NOT_FOUND_MESSAGE = 'Vendor not found';

function fieldNames(body: { errors?: Array<{ field: string }> }): string[] {
  return (body.errors ?? []).map((error) => error.field);
}

function codeNumber(code: string): number {
  return Number(code.replace('TVN-', ''));
}

describe('Admin vendors (e2e)', () => {
  let app: INestApplication;
  let prisma: Prisma;
  const agents = new Map<Role, SignedInAgent>();
  const userIds = new Map<Role, string>();

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();

    for (const role of ['super_admin', 'sales', 'operations', 'accounts', 'customer'] as Role[]) {
      const agent = await signInAs(app, role);
      const session = await agent.get('/api/auth/get-session').expect(200);
      agents.set(role, agent);
      userIds.set(role, session.body.user.id as string);
    }
  });

  afterAll(async () => {
    if (app !== undefined) {
      await app.close();
    }
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    // Hotels and vehicles refuse a real delete while they point at a vendor, so
    // unlink first and only then drop the vendors each test created.
    await prisma.hotel.updateMany({ data: { vendorId: null } });
    await prisma.vehicle.updateMany({ data: { vendorId: null } });
    await prisma.vendor.deleteMany({});
  });

  function server(): ReturnType<typeof request> {
    return request(app.getHttpServer());
  }

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) {
      throw new Error(`No signed-in agent for ${role}`);
    }
    return found;
  }

  function list(query: Record<string, unknown> = {}) {
    return agent('sales').get('/api/v1/admin/vendors').query(query);
  }

  function create(body: Record<string, unknown>) {
    return agent('operations').post('/api/v1/admin/vendors').send(body);
  }

  function patch(id: string, body: Record<string, unknown>, role: Role = 'operations') {
    return agent(role).patch(`/api/v1/admin/vendors/${id}`).send(body);
  }

  function archive(id: string, role: Role = 'operations') {
    return agent(role).delete(`/api/v1/admin/vendors/${id}`);
  }

  it('AC-1 lists active vendors by name A to Z with the pagination meta', async () => {
    await createVendor(prisma, { name: 'zebra Vendor' });
    await createVendor(prisma, { name: 'Bravo Vendor' });
    const alpha = await createVendor(prisma, { name: 'alpha Vendor' });
    const archived = await createVendor(prisma, {
      name: 'Archived Vendor',
      deletedAt: new Date('2026-11-10T10:00:00.000Z'),
    });

    const all = await list().expect(200);
    expect(all.body.meta).toEqual({ page: 1, pageSize: 20, total: 3 });
    // C.UTF-8 would put "Bravo" first; the column collation keeps A to Z any case.
    expect(all.body.data.map((row: { name: string }) => row.name)).toEqual([
      'alpha Vendor',
      'Bravo Vendor',
      'zebra Vendor',
    ]);
    expect(Object.keys(all.body.data[0]).sort()).toEqual([...LIST_KEYS].sort());
    expect(all.body.data[0].code).toMatch(/^TVN-\d{3,}$/);
    expect(all.body.data[0].archivedAt).toBeNull();

    const page = await list({ page: 2, pageSize: 2 }).expect(200);
    expect(page.body.meta).toEqual({ page: 2, pageSize: 2, total: 3 });
    expect(page.body.data.map((row: { name: string }) => row.name)).toEqual(['zebra Vendor']);
    expect(alpha.codeNumber).toBeGreaterThan(0);

    await list({ pageSize: 51 }).expect(400);
    await list({ page: 0 }).expect(400);
    await list({ archived: 'maybe' }).expect(400);

    const archivedOnly = await list({ archived: true }).expect(200);
    expect(archivedOnly.body.meta.total).toBe(1);
    expect(archivedOnly.body.data[0].id).toBe(archived.id);
    expect(archivedOnly.body.data[0].archivedAt).toBe('2026-11-10T10:00:00.000Z');
  });

  it('AC-2 filters by type, city and q over code, name and either phone, with AND', async () => {
    const sharedPhone = '+923001112223';
    const hotel = await createVendor(prisma, {
      name: 'Karim Hotel Skardu',
      types: ['hotel'],
      phone: sharedPhone,
      city: 'Skardu',
    });
    const guide = await createVendor(prisma, {
      name: 'Karim Guide Skardu',
      types: ['guide'],
      phone: sharedPhone,
      city: 'Skardu',
    });
    const prado = await createVendor(prisma, {
      name: 'Karim Prado Skardu',
      types: ['transport'],
      phone: sharedPhone,
      city: 'Skardu',
    });
    await createVendor(prisma, {
      name: 'Bilal Guide',
      types: ['guide'],
      phone: '+923009998887',
      secondaryPhone: '+923451234567',
      city: 'Gilgit',
    });

    const byType = await list({ type: 'guide' }).expect(200);
    expect(byType.body.meta.total).toBe(2);

    const byCity = await list({ city: 'skardu' }).expect(200);
    expect(byCity.body.meta.total).toBe(3);

    const byName = await list({ q: 'karim' }).expect(200);
    expect(byName.body.meta.total).toBe(3);

    const byPhone = await list({ q: '0300 111-2223' }).expect(200);
    expect(byPhone.body.meta.total).toBe(3);
    expect(byPhone.body.data.map((row: { id: string }) => row.id).sort()).toEqual(
      [hotel.id, guide.id, prado.id].sort(),
    );

    const bySecondaryPhone = await list({ q: '0345 1234567' }).expect(200);
    expect(bySecondaryPhone.body.meta.total).toBe(1);

    const byLowerCode = await list({ q: `tvn-${String(guide.codeNumber)}` }).expect(200);
    expect(byLowerCode.body.data.map((row: { id: string }) => row.id)).toEqual([guide.id]);

    const byUpperCode = await list({ q: byLowerCode.body.data[0].code }).expect(200);
    expect(byUpperCode.body.data.map((row: { id: string }) => row.id)).toEqual([guide.id]);

    const combined = await list({ type: 'guide', city: 'gilgit' }).expect(200);
    expect(combined.body.meta.total).toBe(1);

    const unknownType = await list({ type: 'pilot' }).expect(400);
    expect(fieldNames(unknownType.body)).toContain('type');
    await list({ q: 'a'.repeat(101) }).expect(400);
    await list({ city: 'a'.repeat(101) }).expect(400);
  });

  it('M3-09 AC-1 codes read TVN-007, TVN-999 and TVN-1000; AC-2 the new code finds the vendor', async () => {
    const names = async (query: Record<string, unknown>) =>
      ((await list(query).expect(200)).body.data as Array<{ name: string }>)
        .map((row) => row.name)
        .sort();
    const made = [
      await createVendor(prisma, { name: 'Code Seven' }),
      await createVendor(prisma, { name: 'Code Nine Ninety Nine' }),
      await createVendor(prisma, { name: 'Code One Thousand' }),
    ];
    const targets = [7, 999, 1000];
    // Move every row off its sequence number first, so no target number is taken.
    for (const [index, vendor] of made.entries())
      await prisma.vendor.update({
        where: { id: vendor.id },
        data: { codeNumber: 900_000 + index },
      });
    for (const [index, vendor] of made.entries())
      await prisma.vendor.update({
        where: { id: vendor.id },
        data: { codeNumber: targets[index] },
      });

    const rows = (await list().expect(200)).body.data as Array<{ name: string; code: string }>;
    expect(rows.map((row) => [row.name, row.code])).toEqual([
      ['Code Nine Ninety Nine', 'TVN-999'],
      ['Code One Thousand', 'TVN-1000'],
      ['Code Seven', 'TVN-007'],
    ]);
    const detail = await agent('sales').get(`/api/v1/admin/vendors/${made[0].id}`).expect(200);
    expect(detail.body.code).toBe('TVN-007');

    for (const q of ['TVN-007', 'tvn-7', 'tvn7'])
      expect(await names({ q })).toEqual(['Code Seven']);
    expect(await names({ q: 'VN-0007' })).toEqual([]);
  });

  it('M3-09 AC-3 type takes several values, included or excluded', async () => {
    const names = async (query: Record<string, unknown>) =>
      ((await list(query).expect(200)).body.data as Array<{ name: string }>)
        .map((row) => row.name)
        .sort();
    await createVendor(prisma, { name: 'Guide', types: ['guide'] });
    await createVendor(prisma, { name: 'Hotel', types: ['hotel'] });
    await createVendor(prisma, { name: 'Both', types: ['hotel', 'guide'] });
    await createVendor(prisma, { name: 'Driver', types: ['transport'] });

    expect(await names({ type: ['guide', 'hotel'] })).toEqual(['Both', 'Guide', 'Hotel']);
    expect(await names({ type: ['guide', 'hotel'], typeMode: 'exclude' })).toEqual(['Driver']);
    expect(await names({ type: 'guide' })).toEqual(['Both', 'Guide']);
    expect(await names({ type: 'guide', typeMode: 'exclude' })).toEqual(['Driver', 'Hotel']);
  });

  it('M3-09 AC-4 city takes several typed values, any part and any case', async () => {
    const names = async (query: Record<string, unknown>) =>
      ((await list(query).expect(200)).body.data as Array<{ name: string }>)
        .map((row) => row.name)
        .sort();
    await createVendor(prisma, { name: 'In Skardu', city: 'Skardu' });
    await createVendor(prisma, { name: 'In Skrdo', city: 'Skrdo' });
    await createVendor(prisma, { name: 'In Hunza', city: 'Hunza' });
    await createVendor(prisma, { name: 'In Gilgit', city: 'Gilgit' });
    await createVendor(prisma, { name: 'No City', city: null });

    const typed = ['sk', 'HUNZA'];
    expect(await names({ city: typed })).toEqual(['In Hunza', 'In Skardu', 'In Skrdo']);
    expect(await names({ city: typed, cityMode: 'exclude' })).toEqual(['In Gilgit', 'No City']);
    expect(await names({ city: 'skardu' })).toEqual(['In Skardu']);
  });

  it('M3-09 AC-8 filters combine with q and archived, a mode alone is ignored; AC-9 bad values are 400', async () => {
    const names = async (query: Record<string, unknown>) =>
      ((await list(query).expect(200)).body.data as Array<{ name: string }>)
        .map((row) => row.name)
        .sort();
    await createVendor(prisma, { name: 'Karim Guide', types: ['guide'], city: 'Skardu' });
    await createVendor(prisma, { name: 'Karim Hotel', types: ['hotel'], city: 'Skardu' });
    await createVendor(prisma, { name: 'Ali Guide', types: ['guide'], city: 'Hunza' });
    await createVendor(prisma, {
      name: 'Old Guide',
      types: ['guide'],
      city: 'Skardu',
      deletedAt: new Date(),
    });

    expect(await names({ type: 'guide', city: 'sk', q: 'karim' })).toEqual(['Karim Guide']);
    expect(
      await names({ type: 'hotel', typeMode: 'exclude', city: 'hunza', cityMode: 'exclude' }),
    ).toEqual(['Karim Guide']);
    expect(await names({ type: 'guide', city: 'skardu', archived: true })).toEqual(['Old Guide']);
    expect(await names({ typeMode: 'exclude', cityMode: 'exclude' })).toHaveLength(3);

    for (const [query, field] of [
      [{ type: ['guide', 'pilot'] }, 'type'],
      [{ typeMode: 'without' }, 'typeMode'],
      [{ cityMode: 'nearby' }, 'cityMode'],
      [{ city: ['sk', 'a'.repeat(101)] }, 'city'],
    ] as Array<[Record<string, unknown>, string]>) {
      const response = await list(query).expect(400);
      expect(fieldNames(response.body)).toContain(field);
    }
  });

  it('AC-3 creates a multi-type vendor with E.164 phones and ignored extra fields', async () => {
    const created = await create({
      ...VALID_CREATE,
      name: '  Karim Hotel Skardu  ',
      types: ['restaurant', 'hotel', 'hotel'],
      contactPerson: '  Karim Baig ',
      secondaryContactName: '   ',
      secondaryCountryCode: '+92',
      secondaryPhoneNumber: '0345 1234567',
      address: '',
      notes: ' Prefers WhatsApp. ',
      id: randomUUID(),
      code: 'TVN-999',
      createdAt: '2020-01-01T00:00:00.000Z',
      deletedAt: '2020-01-01T00:00:00.000Z',
    }).expect(201);

    expect(created.body.name).toBe('Karim Hotel Skardu');
    expect(created.body.types).toEqual(['hotel', 'restaurant']);
    expect(created.body.phone).toBe('+923001234567');
    expect(created.body.secondaryPhone).toBe('+923451234567');
    expect(created.body.contactPerson).toBe('Karim Baig');
    expect(created.body.secondaryContactName).toBeNull();
    expect(created.body.address).toBeNull();
    expect(created.body.city).toBe('Skardu');
    expect(created.body.notes).toBe('Prefers WhatsApp.');
    expect(created.body.code).toMatch(/^TVN-\d{3,}$/);
    expect(created.body.archivedAt).toBeNull();
    expect(created.body.hotels).toEqual([]);
    expect(created.body.vehicles).toEqual([]);
    expect(Object.keys(created.body).sort()).toEqual(DETAIL_KEYS);
    expect(created.body.id).not.toBe('TVN-999');
  });

  it('AC-4 answers 400 with field errors for every invalid body', async () => {
    const noName = await create({ ...VALID_CREATE, name: '   ' }).expect(400);
    expect(fieldNames(noName.body)).toContain('name');

    const noTypes = await create({ ...VALID_CREATE, types: [] }).expect(400);
    expect(fieldNames(noTypes.body)).toContain('types');

    const unknownType = await create({ ...VALID_CREATE, types: ['pilot'] }).expect(400);
    expect(fieldNames(unknownType.body)).toContain('types');

    const noPhone = await create({
      name: VALID_CREATE.name,
      types: VALID_CREATE.types,
    }).expect(400);
    expect(fieldNames(noPhone.body)).toContain('phoneNumber');

    const halfPrimary = await create({
      ...VALID_CREATE,
      phoneNumber: undefined,
    }).expect(400);
    expect(fieldNames(halfPrimary.body)).toContain('phoneNumber');
    expect(halfPrimary.body.errors[0].message).toBe('Send both country code and phone number');

    const halfSecondary = await create({
      ...VALID_CREATE,
      secondaryPhoneNumber: '0345 1234567',
    }).expect(400);
    expect(fieldNames(halfSecondary.body)).toContain('secondaryCountryCode');

    const badPhone = await create({ ...VALID_CREATE, phoneNumber: '1234' }).expect(400);
    expect(badPhone.body.errors[0].field).toBe('phoneNumber');
    expect(badPhone.body.errors[0].message).toBe('Phone number is too short');

    const longName = await create({ ...VALID_CREATE, name: 'a'.repeat(121) }).expect(400);
    expect(fieldNames(longName.body)).toContain('name');

    const longNotes = await create({ ...VALID_CREATE, notes: 'a'.repeat(2001) }).expect(400);
    expect(fieldNames(longNotes.body)).toContain('notes');

    const longCity = await create({ ...VALID_CREATE, city: 'a'.repeat(101) }).expect(400);
    expect(fieldNames(longCity.body)).toContain('city');
  });

  it('AC-5 gives each vendor the next code, keeps it after archiving and never reuses it', async () => {
    const first = await create(VALID_CREATE).expect(201);
    const second = await create({ ...VALID_CREATE, name: 'Karim Guide Skardu' }).expect(201);
    expect(codeNumber(second.body.code)).toBe(codeNumber(first.body.code) + 1);

    const archived = await archive(second.body.id).expect(200);
    expect(archived.body.code).toBe(second.body.code);

    const third = await create({ ...VALID_CREATE, name: 'Karim Prado Skardu' }).expect(201);
    expect(codeNumber(third.body.code)).toBe(codeNumber(second.body.code) + 1);

    const [parallelOne, parallelTwo] = await Promise.all([
      create({ ...VALID_CREATE, name: 'Parallel One' }),
      create({ ...VALID_CREATE, name: 'Parallel Two' }),
    ]);
    expect(parallelOne.status).toBe(201);
    expect(parallelTwo.status).toBe(201);
    expect(parallelOne.body.code).not.toBe(parallelTwo.body.code);

    // A phone is contact information, not an identifier: no duplicate check.
    const samePhoneOne = await create({
      ...VALID_CREATE,
      name: 'Shared Phone One',
      phoneNumber: '0300 7654321',
    }).expect(201);
    const samePhoneTwo = await create({
      ...VALID_CREATE,
      name: 'Shared Phone Two',
      phoneNumber: '0300 7654321',
    }).expect(201);
    expect(samePhoneOne.body.phone).toBe(samePhoneTwo.body.phone);
    expect(samePhoneOne.body.id).not.toBe(samePhoneTwo.body.id);
  });

  it('AC-6 shows only active linked hotels and vehicles, sorted by name', async () => {
    const vendor = await createVendor(prisma, { name: 'Karim Hotel Skardu' });
    const destination = await createDestination(prisma);
    const zee = await createHotel(prisma, destination.id, { name: 'Zee Inn' });
    const aunty = await createHotel(prisma, destination.id, { name: 'Aunty Inn' });
    const gone = await createHotel(prisma, destination.id, {
      name: 'Gone Inn',
      deletedAt: new Date('2026-11-01T00:00:00.000Z'),
    });
    const prado = await createVehicle(prisma, { name: 'Prado' });
    const goneVehicle = await createVehicle(prisma, {
      name: 'Gone Jeep',
      deletedAt: new Date('2026-11-01T00:00:00.000Z'),
    });

    for (const hotel of [zee, aunty, gone]) {
      await linkHotelToVendor(prisma, hotel.id, vendor.id);
    }
    for (const vehicle of [prado, goneVehicle]) {
      await linkVehicleToVendor(prisma, vehicle.id, vendor.id);
    }

    const detail = await agent('accounts').get(`/api/v1/admin/vendors/${vendor.id}`).expect(200);
    expect(Object.keys(detail.body).sort()).toEqual(DETAIL_KEYS);
    expect(detail.body.hotels).toEqual([
      { id: aunty.id, name: 'Aunty Inn', slug: aunty.slug },
      { id: zee.id, name: 'Zee Inn', slug: zee.slug },
    ]);
    expect(detail.body.vehicles).toEqual([{ id: prado.id, name: 'Prado', slug: prado.slug }]);
    expect(detail.body.code).toBe(`TVN-${String(vendor.codeNumber).padStart(3, '0')}`);
  });

  it('AC-7 updates only the fields sent and clears optional ones', async () => {
    const created = (
      await create({
        ...VALID_CREATE,
        secondaryCountryCode: '+92',
        secondaryPhoneNumber: '0345 1234567',
        address: 'Old Road',
        notes: 'Prefers WhatsApp.',
      }).expect(201)
    ).body;

    const patched = await patch(created.id, { city: 'Gilgit' }).expect(200);
    expect(patched.body.city).toBe('Gilgit');
    expect(patched.body.name).toBe(created.name);
    expect(patched.body.notes).toBe('Prefers WhatsApp.');
    expect(patched.body.secondaryPhone).toBe('+923451234567');

    const cleared = await patch(created.id, {
      contactPerson: null,
      secondaryContactName: '',
      city: null,
      address: null,
      notes: '   ',
    }).expect(200);
    expect(cleared.body.contactPerson).toBeNull();
    expect(cleared.body.secondaryContactName).toBeNull();
    expect(cleared.body.city).toBeNull();
    expect(cleared.body.address).toBeNull();
    expect(cleared.body.notes).toBeNull();

    const noSecondary = await patch(created.id, {
      secondaryCountryCode: null,
      secondaryPhoneNumber: null,
    }).expect(200);
    expect(noSecondary.body.secondaryPhone).toBeNull();

    const changed = await patch(created.id, {
      countryCode: '+92',
      phoneNumber: '0300 7654321',
      types: ['guide'],
    }).expect(200);
    expect(changed.body.phone).toBe('+923007654321');
    expect(changed.body.types).toEqual(['guide']);

    await patch(created.id, { phoneNumber: null }).expect(400);
    await patch(created.id, { countryCode: null, phoneNumber: null }).expect(400);
    await patch(created.id, { types: [] }).expect(400);
    await patch(created.id, { name: null }).expect(400);

    const empty = await patch(created.id, {}).expect(400);
    expect(empty.body.errors[0].message).toBe('Send at least one field to change');
  });

  it('AC-8 archives a vendor, keeps the row and its links, then answers 404', async () => {
    const vendor = await createVendor(prisma);
    const prado = await createVehicle(prisma, { name: 'Prado' });
    await linkVehicleToVendor(prisma, prado.id, vendor.id);

    const archived = await archive(vendor.id).expect(200);
    expect(archived.body.archivedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(archived.body.code).toBe(`TVN-${String(vendor.codeNumber).padStart(3, '0')}`);

    const row = await prisma.vendor.findUnique({
      where: { id: vendor.id },
      select: { deletedAt: true },
    });
    expect(row?.deletedAt).not.toBeNull();
    const link = await prisma.vehicle.findUnique({
      where: { id: prado.id },
      select: { vendorId: true },
    });
    expect(link?.vendorId).toBe(vendor.id);

    const getAfter = await agent('sales').get(`/api/v1/admin/vendors/${vendor.id}`).expect(404);
    expect(getAfter.body.message).toBe(NOT_FOUND_MESSAGE);
    const patchAfter = await patch(vendor.id, { city: 'Gilgit' }).expect(404);
    expect(patchAfter.body.message).toBe(NOT_FOUND_MESSAGE);
    const archiveAfter = await archive(vendor.id).expect(404);
    expect(archiveAfter.body.message).toBe(NOT_FOUND_MESSAGE);

    const unknown = await agent('sales').get(`/api/v1/admin/vendors/${randomUUID()}`).expect(404);
    expect(unknown.body.message).toBe(NOT_FOUND_MESSAGE);

    await agent('sales').get('/api/v1/admin/vendors/not-a-uuid').expect(404);
    await archive('not-a-uuid').expect(404);
  });

  it('AC-9 lets each role do exactly what the matrix allows and refuses signed-out calls', async () => {
    const vendor = await createVendor(prisma);

    for (const role of ['super_admin', 'sales', 'operations', 'accounts'] as Role[]) {
      await agent(role).get('/api/v1/admin/vendors').expect(200);
      await agent(role).get(`/api/v1/admin/vendors/${vendor.id}`).expect(200);
    }
    for (const role of ['super_admin', 'operations'] as Role[]) {
      const created = await agent(role)
        .post('/api/v1/admin/vendors')
        .send({ ...VALID_CREATE, name: `Created by ${role}` })
        .expect(201);
      await patch(created.body.id, { city: 'Gilgit' }, role).expect(200);
      await archive(created.body.id, role).expect(200);
    }

    const customer = await agent('customer').get('/api/v1/admin/vendors').expect(403);
    expect(customer.body.message).toBe('You do not have permission to do this');
    await agent('customer').get(`/api/v1/admin/vendors/${vendor.id}`).expect(403);

    for (const role of ['sales', 'accounts', 'customer'] as Role[]) {
      await agent(role).post('/api/v1/admin/vendors').send(VALID_CREATE).expect(403);
      await patch(vendor.id, { city: 'Gilgit' }, role).expect(403);
      await archive(vendor.id, role).expect(403);
    }

    const signedOut = [
      server().get('/api/v1/admin/vendors'),
      server().post('/api/v1/admin/vendors').send(VALID_CREATE),
      server().get(`/api/v1/admin/vendors/${vendor.id}`),
      server().patch(`/api/v1/admin/vendors/${vendor.id}`).send({ city: 'Gilgit' }),
      server().delete(`/api/v1/admin/vendors/${vendor.id}`),
    ];
    for (const response of await Promise.all(signedOut)) {
      expect(response.status).toBe(401);
    }
  });

  it('AC-10 public hotel and vehicle responses carry no vendor fields', async () => {
    const vendor = await createVendor(prisma);
    const destination = await createDestination(prisma);
    const hotel = await createHotel(prisma, destination.id, { name: 'Karim Inn' });
    const vehicle = await createVehicle(prisma, { name: 'Prado' });
    await linkHotelToVendor(prisma, hotel.id, vendor.id);
    await linkVehicleToVendor(prisma, vehicle.id, vendor.id);

    const hotels = await server().get('/api/v1/public/hotels').expect(200);
    expect(JSON.stringify(hotels.body).toLowerCase()).not.toContain('vendor');
    const vehicles = await server().get('/api/v1/public/vehicles').expect(200);
    expect(JSON.stringify(vehicles.body).toLowerCase()).not.toContain('vendor');

    // A hotel that was never linked keeps vendor_id null.
    const unlinked = await prisma.hotel.findFirst({
      where: { vendorId: null },
      select: { id: true },
    });
    expect(unlinked).not.toBeNull();
  });

  it('AC-11 logs ids, the code, enum values and field names only', async () => {
    const lines: string[] = [];
    const spy = vi.spyOn(Logger.prototype, 'log').mockImplementation((message: unknown) => {
      lines.push(String(message));
    });

    let vendorId = '';
    try {
      const created = await create({
        ...VALID_CREATE,
        name: 'Karim Secret Name',
        contactPerson: 'Karim Secret Person',
        phoneNumber: '0300 1234567',
        address: 'Secret Address Lane',
        notes: 'Secret note text',
      }).expect(201);
      vendorId = created.body.id as string;
      await patch(vendorId, {
        city: 'Hidden City',
        countryCode: '+92',
        phoneNumber: '0300 7654321',
      }).expect(200);
      await archive(vendorId).expect(200);
    } finally {
      spy.mockRestore();
    }

    const writes = lines.filter((line) => line.startsWith('Vendor '));
    expect(writes).toHaveLength(3);

    const created = writes[0];
    expect(created).toContain(`vendorId=${vendorId}`);
    expect(created).toMatch(/ code=TVN-\d{3,} /);
    expect(created).toContain('types=<hotel,restaurant>');
    expect(created).toContain(`by=${userIds.get('operations') ?? ''}`);

    expect(writes[1]).toBe(
      `Vendor updated vendorId=${vendorId} fields=<phone,city> by=${userIds.get('operations') ?? ''}`,
    );
    expect(writes[2]).toBe(
      `Vendor archived vendorId=${vendorId} by=${userIds.get('operations') ?? ''}`,
    );

    const logText = writes.join('\n');
    for (const secret of [
      'Karim Secret Name',
      'Karim Secret Person',
      'Karim Baig',
      '3001234567',
      '3007654321',
      'Secret Address Lane',
      'Secret note text',
      'Hidden City',
      'Skardu',
    ]) {
      expect(logText).not.toContain(secret);
    }
  });
});
