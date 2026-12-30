import type { INestApplication } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import type {
  DestinationRegion,
  PrismaClient,
  SeasonMonthState,
} from '../src/generated/prisma/client.js';
import {
  createAttraction,
  createDestination,
  createDestinationImage,
} from './factories/public-content.factory.js';
import type { SignedInAgent } from './helpers/auth-session.js';
import { signInAs } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

const DESTINATION_KEYS = [
  'createdBy',
  'archivedAt',
  'attractions',
  'bestSeason',
  'createdAt',
  'description',
  'id',
  'images',
  'isFeatured',
  'isPublished',
  'latitude',
  'longitude',
  'name',
  'region',
  'seasonMonths',
  'slug',
  'sortOrder',
  'summary',
  'travelTips',
  'updatedAt',
].sort();
const NOT_FOUND = 'Destination not found';
const VALID = {
  name: 'Hunza Valley',
  region: 'gilgit_baltistan',
  summary: 'Apricot orchards and mountain views',
  description: 'A destination description for the public website.',
};
const ALL_POSSIBLE = Array.from({ length: 12 }, () => 'possible' as SeasonMonthState);

type Agents = Map<Role, SignedInAgent>;

function fieldNames(body: { errors?: Array<{ field: string }> }): string[] {
  return (body.errors ?? []).map((error) => error.field);
}

function includesFieldError(body: { errors?: Array<{ field: string }> }, field: string): boolean {
  return fieldNames(body).some((name) => name === field || name.startsWith(`${field}.`));
}

describe('Admin destinations (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  const agents: Agents = new Map();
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
    if (app !== undefined) await app.close();
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.destinationImage.deleteMany({});
    await prisma.attraction.deleteMany({});
    await prisma.destination.deleteMany({});
  });

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) throw new Error(`No signed-in agent for ${role}`);
    return found;
  }

  function server(): ReturnType<typeof request> {
    return request(app.getHttpServer());
  }

  function list(query: Record<string, unknown> = {}, role: Role = 'sales') {
    return agent(role).get('/api/v1/admin/destinations').query(query);
  }

  function detail(id: string, role: Role = 'sales') {
    return agent(role).get(`/api/v1/admin/destinations/${id}`);
  }

  function create(body: Record<string, unknown>, role: Role = 'operations') {
    return agent(role).post('/api/v1/admin/destinations').send(body);
  }

  function patch(id: string, body: Record<string, unknown>, role: Role = 'operations') {
    return agent(role).patch(`/api/v1/admin/destinations/${id}`).send(body);
  }

  function archive(id: string, role: Role = 'operations') {
    return agent(role).delete(`/api/v1/admin/destinations/${id}`);
  }

  function expectedStatus(allowed: boolean, status: number): number {
    return allowed ? status : 403;
  }

  async function checkRoleRoutes(role: Role, destinationId: string): Promise<void> {
    const canRead = role !== 'customer';
    // M4-12: admins manage content too.
    const canWrite = role === 'super_admin' || role === 'admin' || role === 'operations';
    await list({}, role).expect(expectedStatus(canRead, 200));
    await detail(destinationId, role).expect(expectedStatus(canRead, 200));
    const created = await agent(role)
      .post('/api/v1/admin/destinations')
      .send({ ...VALID, name: `Role ${role}`, slug: `role-${role.replaceAll('_', '-')}` });
    expect(created.status).toBe(expectedStatus(canWrite, 201));
    await patch(destinationId, { isFeatured: true }, role).expect(expectedStatus(canWrite, 200));
    await agent(role)
      .put(`/api/v1/admin/destinations/${destinationId}/attractions`)
      .send({ attractions: [] })
      .expect(expectedStatus(canWrite, 200));
    await agent(role)
      .put(`/api/v1/admin/destinations/${destinationId}/images`)
      .send({ images: [] })
      .expect(expectedStatus(canWrite, 200));
    if (canWrite) await archive(created.body.id).expect(200);
    else await archive(destinationId, role).expect(403);
  }

  it('AC-1 lists active published and unpublished rows with stable ordering and pagination', async () => {
    const later = await createDestination(prisma, { name: 'Zulu', sortOrder: 1 });
    await createDestination(prisma, { name: 'Hidden Archived', deletedAt: new Date() });
    const alpha = await createDestination(prisma, {
      name: 'Alpha',
      sortOrder: 1,
      isPublished: false,
    });
    await createDestination(prisma, { name: 'First', sortOrder: 0 });

    const response = await list().expect(200);
    expect(response.body.meta).toEqual({ page: 1, pageSize: 20, total: 3 });
    expect(response.body.data.map((row: { name: string }) => row.name)).toEqual([
      'First',
      'Alpha',
      'Zulu',
    ]);
    expect(response.body.data.find((row: { id: string }) => row.id === alpha.id).isPublished).toBe(
      false,
    );
    expect(Object.keys(response.body.data[0]).sort()).toEqual(
      [
        'archivedAt',
        'bestSeason',
        'coverImageUrl',
        'createdBy',
        'id',
        'isFeatured',
        'isPublished',
        'name',
        'region',
        'slug',
        'sortOrder',
        'summary',
        'updatedAt',
      ].sort(),
    );
    await list({ pageSize: 51 }).expect(400);
    await list({ page: 0 }).expect(400);

    const archived = await list({ archived: true }).expect(200);
    expect(archived.body.meta.total).toBe(1);
    expect(archived.body.data[0].archivedAt).not.toBeNull();
    expect(later.id).not.toBe(alpha.id);
  });

  it('AC-2 combines region, status and case-insensitive q filters with AND', async () => {
    const target = await createDestination(prisma, {
      name: 'Hunza Valley',
      slug: 'hunza-valley',
      region: 'gilgit_baltistan',
      summary: 'Rakaposhi and apricot orchards',
      isPublished: false,
      isFeatured: true,
    });
    await createDestination(prisma, {
      name: 'Hunza Published',
      region: 'gilgit_baltistan',
      isPublished: true,
      isFeatured: true,
    });
    await createDestination(prisma, {
      name: 'Punjab Hunza',
      region: 'punjab',
      isPublished: false,
      isFeatured: true,
    });

    const filtered = await list({
      region: 'gilgit_baltistan',
      status: ['draft', 'featured'],
      q: 'RAKAPOSHI',
    }).expect(200);
    expect(filtered.body.meta.total).toBe(1);
    expect(filtered.body.data[0].id).toBe(target.id);
    expect((await list({ q: 'HUNZA' }).expect(200)).body.meta.total).toBe(3);

    for (const query of [
      { region: 'sindh' },
      { status: 'yes' },
      { statusMode: 'yes' },
      { archived: 'yes' },
      { q: 'x'.repeat(101) },
    ])
      await list(query).expect(400);
  });

  it('M3-09 AC-5 region and status take several values, included or excluded (Q3 B)', async () => {
    const names = async (query: Record<string, unknown>) =>
      ((await list(query).expect(200)).body.data as Array<{ name: string }>)
        .map((row) => row.name)
        .sort();
    const make = (
      name: string,
      region: DestinationRegion,
      isPublished: boolean,
      isFeatured = false,
    ) => createDestination(prisma, { name, region, isPublished, isFeatured });
    await make('Hunza', 'gilgit_baltistan', true, true);
    await make('Naran', 'khyber_pakhtunkhwa', true);
    await make('Skardu', 'gilgit_baltistan', false, true);
    await make('Swat', 'khyber_pakhtunkhwa', false);
    await make('Murree', 'punjab', false);
    const all = ['Hunza', 'Murree', 'Naran', 'Skardu', 'Swat'];

    const north = ['gilgit_baltistan', 'punjab'];
    expect(await names({ region: north })).toEqual(['Hunza', 'Murree', 'Skardu']);
    expect(await names({ region: north, regionMode: 'exclude' })).toEqual(['Naran', 'Swat']);
    expect(await names({ status: ['draft', 'featured'] })).toEqual(['Skardu']);
    expect(await names({ status: ['published', 'draft'] })).toEqual(all);
    expect(await names({ status: 'featured', statusMode: 'exclude' })).toEqual([
      'Murree',
      'Naran',
      'Swat',
    ]);
    const draftOrFeatured = { status: ['draft', 'featured'], statusMode: 'exclude' };
    expect(await names(draftOrFeatured)).toEqual(['Naran']);
    expect(await names({ status: ['published', 'draft'], statusMode: 'exclude' })).toEqual([]);
    expect(await names({ region: 'gilgit_baltistan', status: 'draft' })).toEqual(['Skardu']);
  });

  it('M3-09 AC-8 published and featured are dropped, a mode alone is ignored; AC-9 bad values are 400', async () => {
    const names = async (query: Record<string, unknown>) =>
      ((await list(query).expect(200)).body.data as Array<{ name: string }>)
        .map((row) => row.name)
        .sort();
    await createDestination(prisma, { name: 'Hunza', isPublished: true, isFeatured: true });
    await createDestination(prisma, { name: 'Swat', isPublished: false });

    expect(await names({ published: false })).toEqual(['Hunza', 'Swat']);
    expect(await names({ featured: true })).toEqual(['Hunza', 'Swat']);
    expect(await names({ regionMode: 'exclude', statusMode: 'exclude' })).toEqual([
      'Hunza',
      'Swat',
    ]);

    for (const [query, field] of [
      [{ region: ['punjab', 'sindh'] }, 'region'],
      [{ regionMode: 'nearby' }, 'regionMode'],
      [{ status: 'price_shown' }, 'status'],
      [{ statusMode: 'without' }, 'statusMode'],
    ] as Array<[Record<string, unknown>, string]>) {
      const response = await list(query).expect(400);
      expect(response.body.errors.map((error: { field: string }) => error.field)).toContain(field);
    }
  });

  it('AC-3 creates with generated slugs, defaults, trimmed text and archived slug reservation', async () => {
    await createDestination(prisma, { name: 'Skardu', slug: 'skardu', deletedAt: new Date() });
    const created = await create({
      name: '  Naran & Kaghan  ',
      region: 'khyber_pakhtunkhwa',
      summary: ' Card text ',
      description: ' Long details ',
      id: randomUUID(),
      createdAt: '2020-01-01T00:00:00.000Z',
      bestSeason: 'wrong',
      deletedAt: null,
    }).expect(201);
    expect(created.body).toMatchObject({
      name: 'Naran & Kaghan',
      slug: 'naran-kaghan',
      region: 'khyber_pakhtunkhwa',
      summary: 'Card text',
      description: 'Long details',
      seasonMonths: ALL_POSSIBLE,
      travelTips: [],
      isFeatured: false,
      isPublished: false,
      sortOrder: 0,
      latitude: null,
      longitude: null,
      bestSeason: null,
      images: [],
      attractions: [],
      archivedAt: null,
    });
    const reserved = await create({ ...VALID, name: 'Skardu' }).expect(201);
    expect(reserved.body.slug).toBe('skardu-2');

    const simultaneous = await Promise.all([
      create({ ...VALID, name: 'Concurrency Skardu' }),
      create({ ...VALID, name: 'Concurrency Skardu' }),
    ]);
    expect(simultaneous.map((response) => response.status)).toEqual([201, 201]);
    expect(simultaneous[0]?.body.slug).not.toBe(simultaneous[1]?.body.slug);
  });

  it('AC-4 saves explicit slugs and returns field 400 or 409 for invalid and reserved values', async () => {
    const taken = await createDestination(prisma, { slug: 'taken', deletedAt: new Date() });
    const saved = await create({ ...VALID, slug: 'my-explicit-slug' }).expect(201);
    expect(saved.body.slug).toBe('my-explicit-slug');
    for (const slug of [
      'Upper',
      '-leading',
      'trailing-',
      'double--dash',
      'with space',
      'a'.repeat(81),
    ]) {
      const response = await create({ ...VALID, slug }).expect(400);
      expect(fieldNames(response.body)).toContain('slug');
    }
    const conflict = await create({ ...VALID, slug: taken.slug }).expect(409);
    expect(conflict.body.message).toBe('This slug is already used by another destination');
    const updateConflict = await patch(saved.body.id, { slug: taken.slug }).expect(409);
    expect(updateConflict.body.message).toBe('This slug is already used by another destination');
  });

  it('AC-5 returns field errors for invalid create and update values', async () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ ...VALID, name: '   ' }, 'name'],
      [{ ...VALID, region: 'sindh' }, 'region'],
      [{ ...VALID, summary: ' ' }, 'summary'],
      [{ ...VALID, summary: 'x'.repeat(301) }, 'summary'],
      [{ ...VALID, description: 'x'.repeat(10001) }, 'description'],
      [{ ...VALID, seasonMonths: Array(11).fill('possible') }, 'seasonMonths'],
      [{ ...VALID, seasonMonths: [...ALL_POSSIBLE.slice(1), 'summer'] }, 'seasonMonths'],
      [{ ...VALID, travelTips: Array(21).fill('tip') }, 'travelTips'],
      [{ ...VALID, travelTips: [' '] }, 'travelTips'],
      [{ ...VALID, travelTips: ['x'.repeat(201)] }, 'travelTips'],
      [{ ...VALID, latitude: 30 }, 'coordinates'],
      [{ ...VALID, latitude: 91, longitude: 70 }, 'latitude'],
      [{ ...VALID, latitude: 30, longitude: -181 }, 'longitude'],
      [{ ...VALID, sortOrder: 1.5 }, 'sortOrder'],
      [{ ...VALID, sortOrder: 10000 }, 'sortOrder'],
      [{ ...VALID, name: '!!!' }, 'name'],
    ];
    for (const [body, field] of cases) {
      const response = await create(body).expect(400);
      expect(includesFieldError(response.body, field)).toBe(true);
    }
    await create({ name: 'missing fields' }).expect(400);
    const row = await create({ ...VALID, slug: 'valid-destination' }).expect(201);
    const badUpdate = await patch(row.body.id, { region: 'sindh' }).expect(400);
    expect(fieldNames(badUpdate.body)).toContain('region');
  });

  it('AC-6 returns full detail, derived season, and active child rows in order', async () => {
    const months = [
      'closed',
      'closed',
      'possible',
      'best',
      'best',
      'best',
      'best',
      'best',
      'best',
      'possible',
      'possible',
      'closed',
    ] as SeasonMonthState[];
    const destination = await createDestination(prisma, {
      seasonMonths: months,
      bestSeason: 'stale',
    });
    const image = await createDestinationImage(
      prisma,
      destination.id,
      'https://images.example.com/active.jpg',
      { sortOrder: 0, caption: 'View' },
    );
    await createDestinationImage(
      prisma,
      destination.id,
      'https://images.example.com/archived.jpg',
      { sortOrder: 1 },
    );
    await prisma.destinationImage.updateMany({
      where: { url: 'https://images.example.com/archived.jpg' },
      data: { deletedAt: new Date() },
    });
    const attraction = await createAttraction(prisma, destination.id, {
      name: 'Altit Fort',
      sortOrder: 0,
    });
    const archivedAttraction = await createAttraction(prisma, destination.id, {
      name: 'Archived Fort',
      sortOrder: 1,
    });
    await prisma.attraction.update({
      where: { id: archivedAttraction.id },
      data: { deletedAt: new Date() },
    });

    const response = await detail(destination.id).expect(200);
    expect(Object.keys(response.body).sort()).toEqual(DESTINATION_KEYS);
    expect(response.body).toMatchObject({
      id: destination.id,
      bestSeason: 'Apr–Sep',
      seasonMonths: months,
      images: [{ id: image.id, caption: 'View', sortOrder: 0 }],
      attractions: [{ id: attraction.id, name: 'Altit Fort', sortOrder: 0 }],
    });
  });

  it('AC-7 changes only sent fields, keeps slug on rename and clears coordinates and tips', async () => {
    const original = await createDestination(prisma, {
      name: 'Old name',
      slug: 'old-name',
      latitude: 36.3,
      longitude: 74.6,
      travelTips: ['Carry cash'],
      seasonMonths: ALL_POSSIBLE,
    });
    const changed = await patch(original.id, { name: '  New name ' }).expect(200);
    expect(changed.body.name).toBe('New name');
    expect(changed.body.slug).toBe('old-name');
    expect(changed.body.summary).toBe(original.summary);

    const cleared = await patch(original.id, {
      latitude: null,
      longitude: null,
      travelTips: [],
    }).expect(200);
    expect(cleared.body).toMatchObject({ latitude: null, longitude: null, travelTips: [] });
    const months = [
      'closed',
      'closed',
      'possible',
      'best',
      'best',
      'best',
      'best',
      'best',
      'best',
      'possible',
      'possible',
      'closed',
    ] as SeasonMonthState[];
    expect((await patch(original.id, { seasonMonths: months }).expect(200)).body.bestSeason).toBe(
      'Apr–Sep',
    );
    const saved = await prisma.destination.findUnique({
      where: { id: original.id },
      select: { bestSeason: true },
    });
    expect(saved?.bestSeason).toBe('Apr–Sep');
    expect(fieldNames((await patch(original.id, {}).expect(400)).body)).toContain('body');
    await patch(original.id, { name: '  ' }).expect(400);
    await patch(original.id, { summary: null }).expect(400);
    await patch(original.id, { latitude: null }).expect(400);
  });

  it('AC-8 publishes and unpublishes on the existing public list and detail routes', async () => {
    const created = await create({ ...VALID, slug: 'visibility-test' }).expect(201);
    await server().get('/api/v1/public/destinations/visibility-test').expect(404);
    await patch(created.body.id, { isPublished: true, isFeatured: true }).expect(200);
    const publicDetail = await server()
      .get('/api/v1/public/destinations/visibility-test')
      .expect(200);
    expect(publicDetail.body.data.isFeatured).toBe(true);
    const publicList = await server()
      .get('/api/v1/public/destinations')
      .query({ featured: true })
      .expect(200);
    expect(publicList.body.data.some((row: { id: string }) => row.id === created.body.id)).toBe(
      true,
    );

    await patch(created.body.id, { isPublished: false, isFeatured: false }).expect(200);
    await server().get('/api/v1/public/destinations/visibility-test').expect(404);
    const hidden = await server()
      .get('/api/v1/public/destinations')
      .query({ featured: true })
      .expect(200);
    expect(hidden.body.data.some((row: { id: string }) => row.id === created.body.id)).toBe(false);
  });

  it('AC-9 archives softly, reserves the slug and returns 404 for archived ids', async () => {
    const destination = await createDestination(prisma, { slug: 'archived-place' });
    const response = await archive(destination.id).expect(200);
    expect(response.body.archivedAt).not.toBeNull();
    expect(
      (await prisma.destination.findUnique({ where: { id: destination.id } }))?.deletedAt,
    ).not.toBeNull();
    expect((await create({ ...VALID, name: 'Archived Place' }).expect(201)).body.slug).toBe(
      'archived-place-2',
    );
    expect((await detail(destination.id).expect(404)).body.message).toBe(NOT_FOUND);
    expect((await patch(destination.id, { name: 'Updated' }).expect(404)).body.message).toBe(
      NOT_FOUND,
    );
    expect((await archive(destination.id).expect(404)).body.message).toBe(NOT_FOUND);
    expect(
      (
        await agent('operations')
          .put(`/api/v1/admin/destinations/${destination.id}/attractions`)
          .send({ attractions: [] })
          .expect(404)
      ).body.message,
    ).toBe(NOT_FOUND);
    expect(
      (
        await agent('operations')
          .put(`/api/v1/admin/destinations/${destination.id}/images`)
          .send({ images: [] })
          .expect(404)
      ).body.message,
    ).toBe(NOT_FOUND);
    await detail(randomUUID()).expect(404);
    await detail('not-a-uuid').expect(404);
  });

  it('AC-12 applies the exact read/write role matrix and requires a session on all seven routes', async () => {
    const destination = await createDestination(prisma);
    for (const role of ['super_admin', 'sales', 'operations', 'accounts', 'customer'] as Role[]) {
      await checkRoleRoutes(role, destination.id);
    }

    const id = destination.id;
    const signedOut = [
      server().get('/api/v1/admin/destinations'),
      server().get(`/api/v1/admin/destinations/${id}`),
      server().post('/api/v1/admin/destinations').send(VALID),
      server().patch(`/api/v1/admin/destinations/${id}`).send({ isFeatured: true }),
      server().delete(`/api/v1/admin/destinations/${id}`),
      server().put(`/api/v1/admin/destinations/${id}/attractions`).send({ attractions: [] }),
      server().put(`/api/v1/admin/destinations/${id}/images`).send({ images: [] }),
    ];
    for (const response of await Promise.all(signedOut)) expect(response.status).toBe(401);
  });

  it('AC-13 logs safe identifiers, enum values and changed field names only', async () => {
    const lines: string[] = [];
    const spy = vi.spyOn(Logger.prototype, 'log').mockImplementation((message: unknown) => {
      lines.push(String(message));
    });
    try {
      const created = await create({ ...VALID, name: 'Private description is not logged' }).expect(
        201,
      );
      await patch(created.body.id, { name: 'Changed title', isPublished: true }).expect(200);
      await archive(created.body.id).expect(200);
    } finally {
      spy.mockRestore();
    }
    const writes = lines.filter((line) => line.startsWith('Destination '));
    expect(writes).toHaveLength(3);
    expect(writes[0]).toContain(`destinationId=`);
    expect(writes[0]).toContain('region=gilgit_baltistan published=false');
    expect(writes[1]).toContain('fields=<name,isPublished>');
    expect(writes[2]).toContain('Destination archived destinationId=');
    expect(writes.join('\n')).not.toContain('Private description is not logged');
    expect(writes[0]).toContain(`by=${userIds.get('operations') ?? ''}`);
  });
});
