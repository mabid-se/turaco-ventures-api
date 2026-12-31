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
  createDeparture,
  createDestination,
  createTrip,
  createTripImage,
  linkTripDestination,
} from './factories/public-content.factory.js';
import type { SignedInAgent } from './helpers/auth-session.js';
import { signInAs } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

const ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];
const NOT_FOUND = 'Trip not found';
const DESTINATIONS_MESSAGE = 'Choose active destinations';
const DETAIL_KEYS = [
  'createdBy',
  'archivedAt',
  'basePrice',
  'bestSeason',
  'cardNote',
  'categories',
  'createdAt',
  'days',
  'departureCities',
  'departures',
  'description',
  'destinations',
  'durationDays',
  'highlights',
  'id',
  'images',
  'inclusions',
  'isFeatured',
  'isPricePublic',
  'isPublished',
  'scheduleLabel',
  'slug',
  'sortOrder',
  'startsNightBefore',
  'title',
  'type',
  'updatedAt',
].sort();
const LIST_KEYS = [
  'createdBy',
  'archivedAt',
  'basePrice',
  'categories',
  'coverImageUrl',
  'destinations',
  'durationDays',
  'id',
  'isFeatured',
  'isPricePublic',
  'isPublished',
  'nextDepartureDate',
  'slug',
  'sortOrder',
  'title',
  'type',
  'updatedAt',
].sort();

type ErrorBody = { message?: string; errors?: Array<{ field: string; message: string }> };

function fields(body: ErrorBody): string[] {
  return (body.errors ?? []).map((error) => error.field);
}

function tripBody(destinationId: string, overrides: Record<string, unknown> = {}) {
  return {
    title: 'Naran Weekend',
    categories: ['families'],
    type: 'scheduled',
    durationDays: 3,
    departureCities: ['Lahore', 'Islamabad'],
    description: 'Three days by the lakes',
    basePrice: 45_000,
    destinationIds: [destinationId],
    ...overrides,
  };
}

describe('Admin trips (e2e)', () => {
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
    await prisma.trip.deleteMany({});
    await prisma.destination.deleteMany({});
  });

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) throw new Error(`No signed-in agent for ${role}`);
    return found;
  }

  const list = (query: Record<string, unknown> = {}, role: Role = 'sales') =>
    agent(role).get('/api/v1/admin/trips').query(query);
  const detail = (id: string, role: Role = 'sales') => agent(role).get(`/api/v1/admin/trips/${id}`);
  const create = (body: Record<string, unknown>, role: Role = 'operations') =>
    agent(role).post('/api/v1/admin/trips').send(body);
  const patch = (id: string, body: Record<string, unknown>, role: Role = 'operations') =>
    agent(role).patch(`/api/v1/admin/trips/${id}`).send(body);
  const archive = (id: string, role: Role = 'operations') =>
    agent(role).delete(`/api/v1/admin/trips/${id}`);
  const putImages = (id: string, images: unknown[], role: Role = 'operations') =>
    agent(role).put(`/api/v1/admin/trips/${id}/images`).send({ images });
  const publicList = (query: Record<string, unknown> = {}) =>
    request(app.getHttpServer()).get('/api/v1/public/trips').query(query);
  const publicDetail = (slug: string) =>
    request(app.getHttpServer()).get(`/api/v1/public/trips/${slug}`);
  const publicSlugs = async (query: Record<string, unknown> = {}) =>
    (await publicList(query).expect(200)).body.data.map((row: { slug: string }) => row.slug);

  it('AC-1 lists in the public order, hides archived and combines filters with AND', async () => {
    const hunza = await createDestination(prisma, { name: 'Hunza Valley' });
    const alpha = await createTrip(prisma, {
      title: 'Alpha Hunza',
      slug: 'alpha-hunza',
      categories: ['students'],
      type: 'flexible',
      isPublished: false,
      isFeatured: true,
      sortOrder: 1,
    });
    await linkTripDestination(prisma, alpha.id, hunza.id);
    const bravo = await createTrip(prisma, { title: 'Bravo Naran', slug: 'bravo-naran' });
    await createTripImage(prisma, bravo.id, 'https://images.example.com/bravo.jpg');
    await createTrip(prisma, { title: 'Old Trip', deletedAt: new Date() });

    const all = await list().expect(200);
    expect(all.body.meta).toEqual({ page: 1, pageSize: 20, total: 2 });
    expect(all.body.data.map((row: { title: string }) => row.title)).toEqual([
      'Bravo Naran',
      'Alpha Hunza',
    ]);
    expect(Object.keys(all.body.data[0]).sort()).toEqual(LIST_KEYS);
    expect(all.body.data[0]).toMatchObject({
      coverImageUrl: 'https://images.example.com/bravo.jpg',
      destinations: [],
      basePrice: 50_000,
    });
    expect(all.body.data[1].destinations).toEqual([
      { id: hunza.id, name: 'Hunza Valley', slug: hunza.slug },
    ]);

    const titles = async (query: Record<string, unknown>) =>
      (await list(query).expect(200)).body.data.map((row: { title: string }) => row.title);
    expect(await titles({ q: 'ALPHA' })).toEqual(['Alpha Hunza']);
    expect(await titles({ q: 'bravo-na' })).toEqual(['Bravo Naran']);
    expect(await titles({ category: 'students' })).toEqual(['Alpha Hunza']);
    expect(await titles({ type: 'flexible' })).toEqual(['Alpha Hunza']);
    expect(await titles({ destinationId: hunza.id })).toEqual(['Alpha Hunza']);
    expect(await titles({ status: 'draft' })).toEqual(['Alpha Hunza']);
    expect(await titles({ status: 'featured' })).toEqual(['Alpha Hunza']);
    expect(await titles({ type: 'flexible', status: 'published' })).toEqual([]);
    const archived = await list({ archived: true }).expect(200);
    expect(archived.body.meta.total).toBe(1);
    expect(archived.body.data[0].archivedAt).not.toBeNull();

    for (const query of [
      { pageSize: 51 },
      { category: 'boat' },
      { type: 'cruise' },
      { destinationId: 'not-a-uuid' },
      { status: 'yes' },
      { q: 'x'.repeat(101) },
    ])
      await list(query).expect(400);
  });

  it('M3-10 AC-1 AC-2 list rows carry the next departure date', async () => {
    const naran = await createTrip(prisma, { title: 'Naran', slug: 'naran' });
    const date = (value: string) => new Date(`${value}T00:00:00.000Z`);
    await createDeparture(prisma, naran.id, { startDate: date('2027-06-03') });
    await createDeparture(prisma, naran.id, { startDate: date('2027-05-06'), seatsTaken: 20 });
    await createDeparture(prisma, naran.id, { startDate: date('2020-01-10') });
    const quiet = await createTrip(prisma, { title: 'Quiet', slug: 'quiet' });
    await createDeparture(prisma, quiet.id, { startDate: date('2027-04-01'), status: 'cancelled' });
    await createDeparture(prisma, quiet.id, { startDate: date('2027-04-08') }).then((row) =>
      prisma.departure.update({ where: { id: row.id }, data: { deletedAt: new Date() } }),
    );
    await createTrip(prisma, { title: 'Open', slug: 'open', type: 'flexible' });

    const rows = (await list().expect(200)).body.data as Array<{
      slug: string;
      nextDepartureDate: string | null;
    }>;
    const next = Object.fromEntries(rows.map((row) => [row.slug, row.nextDepartureDate]));
    expect(next).toEqual({ naran: '2027-05-06', quiet: null, open: null });
  });

  it('M3-09 AC-7 category, type and status take several values, included or excluded', async () => {
    const titles = async (query: Record<string, unknown>) =>
      ((await list(query).expect(200)).body.data as Array<{ title: string }>)
        .map((row) => row.title)
        .sort();
    await createTrip(prisma, {
      title: 'Alpha Students',
      slug: 'alpha-students',
      categories: ['students'],
      type: 'scheduled',
      isFeatured: true,
    });
    await createTrip(prisma, {
      title: 'Bravo Families',
      slug: 'bravo-families',
      categories: ['families', 'honeymoon'],
      type: 'flexible',
      isPublished: false,
      isFeatured: true,
    });
    await createTrip(prisma, {
      title: 'Charlie Corporate',
      slug: 'charlie-corporate',
      categories: ['corporate'],
      type: 'both',
      isPublished: false,
    });

    const picked = ['students', 'honeymoon'];
    expect(await titles({ category: picked })).toEqual(['Alpha Students', 'Bravo Families']);
    expect(await titles({ category: picked, categoryMode: 'exclude' })).toEqual([
      'Charlie Corporate',
    ]);
    expect(await titles({ category: 'families', categoryMode: 'exclude' })).toEqual([
      'Alpha Students',
      'Charlie Corporate',
    ]);
    expect(await titles({ type: ['scheduled', 'both'] })).toEqual([
      'Alpha Students',
      'Charlie Corporate',
    ]);
    expect(await titles({ type: ['scheduled', 'both'], typeMode: 'exclude' })).toEqual([
      'Bravo Families',
    ]);
    expect(await titles({ status: ['draft', 'featured'] })).toEqual(['Bravo Families']);
    expect(await titles({ status: 'featured', statusMode: 'exclude' })).toEqual([
      'Charlie Corporate',
    ]);
    expect(await titles({ category: 'honeymoon', type: 'flexible', status: 'draft' })).toEqual([
      'Bravo Families',
    ]);
  });

  it('M3-09 AC-8 featured and published are dropped, a mode alone is ignored; AC-9 bad values are 400', async () => {
    await createTrip(prisma, { title: 'Alpha', slug: 'alpha', isFeatured: true });
    await createTrip(prisma, { title: 'Bravo', slug: 'bravo', isPublished: false });
    const total = async (query: Record<string, unknown>) =>
      (await list(query).expect(200)).body.meta.total as number;

    expect(await total({ featured: true })).toBe(2);
    expect(await total({ published: false })).toBe(2);
    expect(
      await total({ categoryMode: 'exclude', typeMode: 'exclude', statusMode: 'exclude' }),
    ).toBe(2);
    for (const [query, field] of [
      [{ category: ['students', 'boat'] }, 'category'],
      [{ categoryMode: 'nearby' }, 'categoryMode'],
      [{ type: ['scheduled', 'cruise'] }, 'type'],
      [{ typeMode: 'nearby' }, 'typeMode'],
      [{ status: 'price_shown' }, 'status'],
      [{ statusMode: 'without' }, 'statusMode'],
    ] as Array<[Record<string, unknown>, string]>) {
      const response = await list(query).expect(400);
      expect(response.body.errors.map((error: { field: string }) => error.field)).toContain(field);
    }
  });

  it('AC-2 creates a trip with trimmed text and the documented defaults', async () => {
    const destination = await createDestination(prisma);
    const created = await create({
      ...tripBody(destination.id),
      title: '  Naran Weekend ',
      description: ' Three days by the lakes ',
      highlights: [' Saif-ul-Malook ', 'Babusar'],
      scheduleLabel: ' Every Thursday ',
      id: randomUUID(),
      deletedAt: null,
    }).expect(201);
    expect(Object.keys(created.body).sort()).toEqual(DETAIL_KEYS);
    expect(created.body).toMatchObject({
      title: 'Naran Weekend',
      slug: 'naran-weekend',
      description: 'Three days by the lakes',
      highlights: ['Saif-ul-Malook', 'Babusar'],
      scheduleLabel: 'Every Thursday',
      bestSeason: null,
      cardNote: null,
      basePrice: 45_000,
      isPublished: false,
      isFeatured: false,
      isPricePublic: false,
      sortOrder: 0,
      images: [],
      archivedAt: null,
    });

    const base = tripBody(destination.id);
    for (const body of [
      { ...base, title: '   ' },
      { ...base, title: 'x'.repeat(121) },
      { ...base, type: 'cruise' },
      { ...base, durationDays: 0 },
      { ...base, durationDays: 31 },
      { ...base, durationDays: 2.5 },
      { ...base, description: ' ' },
      { ...base, basePrice: 0 },
      { ...base, basePrice: 10_000_001 },
      { ...base, basePrice: 999.5 },
      { ...base, highlights: Array.from({ length: 11 }, (_, index) => `H${index}`) },
      { ...base, highlights: ['x'.repeat(81)] },
      { ...base, scheduleLabel: 'x'.repeat(81) },
      { ...base, bestSeason: 'x'.repeat(41) },
      { ...base, cardNote: 'x'.repeat(121) },
      { ...base, sortOrder: 10_000 },
      { ...base, isPublished: 'yes' },
    ])
      await create(body).expect(400);
    expect(await prisma.trip.count()).toBe(1);
  });

  it('AC-3 makes unique slugs from the title, reserves archived ones and refuses taken ones', async () => {
    const destination = await createDestination(prisma);
    const body = tripBody(destination.id, { title: 'Skardu & Deosai' });
    const first = await create(body).expect(201);
    expect(first.body.slug).toBe('skardu-deosai');
    expect((await create(body).expect(201)).body.slug).toBe('skardu-deosai-2');
    await archive(first.body.id).expect(200);
    expect((await create(body).expect(201)).body.slug).toBe('skardu-deosai-3');

    const taken = await create({ ...body, slug: 'skardu-deosai' }).expect(409);
    expect(taken.body.message).toBe('This slug is already used by another trip');
    const bad = await create({ ...body, slug: 'Bad Slug' }).expect(400);
    expect(fields(bad.body)).toEqual(['slug']);
    const noLetters = await create({ ...body, title: '!!!' }).expect(400);
    expect(fields(noLetters.body)).toEqual(['title']);

    const own = await create({ ...body, slug: 'deosai-plains-tour' }).expect(201);
    expect(own.body.slug).toBe('deosai-plains-tour');
    await patch(own.body.id, { slug: 'skardu-deosai-2' }).expect(409);
  });

  it('AC-4 refuses the custom category and the public category filter follows at once', async () => {
    const destination = await createDestination(prisma);
    const base = tripBody(destination.id);
    const custom = await create({ ...base, categories: ['families', 'custom'] }).expect(400);
    expect(custom.body.errors).toEqual([
      { field: 'categories', message: 'A listed trip cannot be custom' },
    ]);
    for (const categories of [[], ['families', 'families'], ['boat']])
      await create({ ...base, categories }).expect(400);

    const trip = await create({
      ...base,
      categories: ['honeymoon', 'corporate'],
      isPublished: true,
    }).expect(201);
    expect(await publicSlugs({ category: 'honeymoon' })).toEqual([trip.body.slug]);
    await patch(trip.body.id, { categories: ['families'] }).expect(200);
    expect(await publicSlugs({ category: 'honeymoon' })).toEqual([]);
    expect(await publicSlugs({ category: 'families' })).toEqual([trip.body.slug]);
  });

  it('AC-5 links 1 to 10 active destinations and replaces the whole set on PATCH', async () => {
    const a = await createDestination(prisma, { name: 'Alpha Place' });
    const b = await createDestination(prisma, { name: 'Bravo Place', isPublished: false });
    const c = await createDestination(prisma, { name: 'Charlie Place' });
    const gone = await createDestination(prisma, { deletedAt: new Date() });

    for (const destinationIds of [[randomUUID()], [a.id, gone.id]]) {
      const response = await create(tripBody(a.id, { destinationIds })).expect(400);
      expect(response.body.errors).toEqual([
        { field: 'destinationIds', message: DESTINATIONS_MESSAGE },
      ]);
    }
    const eleven = Array.from({ length: 11 }, () => randomUUID());
    for (const destinationIds of [[], [a.id, a.id], ['not-a-uuid'], eleven])
      await create(tripBody(a.id, { destinationIds })).expect(400);
    expect(await prisma.trip.count()).toBe(0);

    const trip = await create(tripBody(a.id)).expect(201);
    expect(trip.body.destinations).toEqual([
      { id: a.id, name: 'Alpha Place', slug: a.slug, isPublished: true },
    ]);
    const replaced = await patch(trip.body.id, { destinationIds: [c.id, b.id] }).expect(200);
    expect(replaced.body.destinations.map((row: { name: string }) => row.name)).toEqual([
      'Bravo Place',
      'Charlie Place',
    ]);
    expect(replaced.body.destinations[0].isPublished).toBe(false);
    const refused = await patch(trip.body.id, { destinationIds: [gone.id] }).expect(400);
    expect(fields(refused.body)).toEqual(['destinationIds']);
    expect(await prisma.tripDestination.count({ where: { tripId: trip.body.id } })).toBe(2);
  });

  it('AC-6 keeps departure cities in staff order and refuses repeats and bad lists', async () => {
    const destination = await createDestination(prisma);
    const base = tripBody(destination.id);
    const created = await create({
      ...base,
      departureCities: [' Lahore ', 'Islamabad'],
      isPublished: true,
    }).expect(201);
    expect(created.body.departureCities).toEqual(['Lahore', 'Islamabad']);

    const repeat = await create({ ...base, departureCities: ['Lahore', 'LAHORE'] }).expect(400);
    expect(repeat.body.errors).toEqual([
      { field: 'departureCities', message: 'List each departure city once' },
    ]);
    for (const departureCities of [
      [],
      ['A', 'B', 'C', 'D', 'E', 'F'],
      ['x'.repeat(61)],
      [' '],
      'Lahore',
    ])
      await create({ ...base, departureCities }).expect(400);

    const card = (await publicList().expect(200)).body.data[0];
    expect(card).toMatchObject({ departureCities: ['Lahore', 'Islamabad'] });
    expect(card).not.toHaveProperty('startCity');
    await patch(created.body.id, { departureCities: ['Islamabad'] }).expect(200);
    const page = (await publicDetail(created.body.slug).expect(200)).body.data;
    expect(page).toMatchObject({ departureCities: ['Islamabad'] });
    expect(page).not.toHaveProperty('startCity');
  });

  it('AC-7 returns the full detail with destinations by name and ordered active images', async () => {
    const trip = await createTrip(prisma, { title: 'Hunza Escape', bestSeason: 'Sep to Nov' });
    const zeta = await createDestination(prisma, { name: 'Zeta Lake', isPublished: false });
    const hunza = await createDestination(prisma, { name: 'Hunza Valley' });
    await linkTripDestination(prisma, trip.id, zeta.id);
    await linkTripDestination(prisma, trip.id, hunza.id);
    await createTripImage(prisma, trip.id, 'https://images.example.com/b.jpg', { sortOrder: 1 });
    await createTripImage(prisma, trip.id, 'https://images.example.com/a.jpg', {
      sortOrder: 0,
      caption: 'Attabad',
    });
    const old = await createTripImage(prisma, trip.id, 'https://images.example.com/x.jpg');
    await prisma.tripImage.update({ where: { id: old.id }, data: { deletedAt: new Date() } });

    const body = (await detail(trip.id).expect(200)).body;
    expect(Object.keys(body).sort()).toEqual(DETAIL_KEYS);
    expect(body).toMatchObject({ title: 'Hunza Escape', bestSeason: 'Sep to Nov' });
    expect(body.destinations).toEqual([
      { id: hunza.id, name: 'Hunza Valley', slug: hunza.slug, isPublished: true },
      { id: zeta.id, name: 'Zeta Lake', slug: zeta.slug, isPublished: false },
    ]);
    expect(body.images).toEqual([
      expect.objectContaining({ url: 'https://images.example.com/a.jpg', caption: 'Attabad' }),
      expect.objectContaining({ url: 'https://images.example.com/b.jpg', caption: null }),
    ]);
    await detail('not-a-uuid').expect(404);
    expect((await detail(randomUUID()).expect(404)).body.message).toBe(NOT_FOUND);
  });

  it('AC-8 updates a subset, keeps the slug on rename, clears with null and []', async () => {
    const trip = await createTrip(prisma, {
      title: 'Old Title',
      slug: 'old-title',
      scheduleLabel: 'Every Friday',
      bestSeason: 'May to Sep',
      cardNote: 'Groups of 10',
      highlights: ['Lake'],
    });
    const changed = await patch(trip.id, {
      title: ' New Title ',
      scheduleLabel: null,
      bestSeason: '',
      cardNote: null,
      highlights: [],
      durationDays: 4,
    }).expect(200);
    expect(changed.body).toMatchObject({
      title: 'New Title',
      slug: 'old-title',
      scheduleLabel: null,
      bestSeason: null,
      cardNote: null,
      highlights: [],
      durationDays: 4,
      description: trip.description,
      basePrice: trip.basePrice,
    });
    expect((await patch(trip.id, { slug: 'new-title' }).expect(200)).body.slug).toBe('new-title');

    const empty = await patch(trip.id, {}).expect(400);
    expect(empty.body.message).toBe('Send at least one field to change');
    for (const body of [
      { title: null },
      { categories: null },
      { type: null },
      { durationDays: null },
      { departureCities: null },
      { description: '' },
      { basePrice: null },
      { destinationIds: null },
      { highlights: null },
      { isPublished: null },
      { sortOrder: null },
      { slug: null },
    ])
      await patch(trip.id, body).expect(400);
  });

  it('AC-9 publish, featured and price flags change the public list and detail at once', async () => {
    const trip = await createTrip(prisma, {
      slug: 'quiet-trip',
      isPublished: false,
      isPricePublic: false,
      basePrice: 60_000,
    });
    expect(await publicSlugs()).toEqual([]);
    await publicDetail('quiet-trip').expect(404);

    await patch(trip.id, { isPublished: true }).expect(200);
    const hidden = (await publicList().expect(200)).body.data[0];
    expect(hidden).toMatchObject({ slug: 'quiet-trip', defaultPrice: null, startingPrice: null });
    expect(await publicSlugs({ featured: true })).toEqual([]);

    await patch(trip.id, { isFeatured: true, isPricePublic: true }).expect(200);
    expect(await publicSlugs({ featured: true })).toEqual(['quiet-trip']);
    const page = (await publicDetail('quiet-trip').expect(200)).body.data;
    expect(page).toMatchObject({ defaultPrice: 60_000, startingPrice: 60_000 });

    await patch(trip.id, { isPublished: false }).expect(200);
    await publicDetail('quiet-trip').expect(404);
  });

  it('AC-10 archives the trip, keeps its rows and then answers 404 everywhere', async () => {
    const destination = await createDestination(prisma);
    const trip = await createTrip(prisma, { slug: 'to-archive' });
    await linkTripDestination(prisma, trip.id, destination.id);
    await createTripImage(prisma, trip.id, 'https://images.example.com/a.jpg');

    const archived = await archive(trip.id).expect(200);
    expect(archived.body.archivedAt).not.toBeNull();
    expect(await prisma.trip.count({ where: { id: trip.id } })).toBe(1);
    expect(await prisma.tripImage.count({ where: { tripId: trip.id, deletedAt: null } })).toBe(1);
    expect(await prisma.tripDestination.count({ where: { tripId: trip.id } })).toBe(1);
    await publicDetail('to-archive').expect(404);
    for (const response of [
      await detail(trip.id),
      await patch(trip.id, { title: 'Again' }),
      await archive(trip.id),
      await putImages(trip.id, []),
    ]) {
      expect(response.status).toBe(404);
      expect(response.body.message).toBe(NOT_FOUND);
    }
    await archive('not-a-uuid').expect(404);
  });

  it('AC-11 replaces images in order, keeps ids, archives the rest and the cover follows', async () => {
    const trip = await createTrip(prisma);
    const a = await createTripImage(prisma, trip.id, 'https://images.example.com/a.jpg');
    const b = await createTripImage(prisma, trip.id, 'https://images.example.com/b.jpg', {
      sortOrder: 1,
    });

    const replaced = await putImages(trip.id, [
      { id: b.id, url: 'https://images.example.com/b.jpg', caption: ' Lake view ' },
      { url: 'https://images.example.com/c.jpg', caption: '' },
    ]).expect(200);
    expect(replaced.body.data).toEqual([
      { id: b.id, url: 'https://images.example.com/b.jpg', caption: 'Lake view', sortOrder: 0 },
      expect.objectContaining({ url: 'https://images.example.com/c.jpg', caption: null }),
    ]);
    const archivedImage = await prisma.tripImage.findUniqueOrThrow({ where: { id: a.id } });
    expect(archivedImage.deletedAt).not.toBeNull();
    const card = (await publicList().expect(200)).body.data[0];
    expect(card.coverImageUrl).toBe('https://images.example.com/b.jpg');

    const before = await prisma.tripImage.findMany({ where: { deletedAt: null } });
    for (const [images, field] of [
      [[{ url: 'http://images.example.com/x.jpg' }], 'images.0.url'],
      [
        [{ url: 'https://images.example.com/x.jpg' }, { url: 'https://images.example.com/x.jpg' }],
        'images.1.url',
      ],
      [[{ id: a.id, url: 'https://images.example.com/a.jpg' }], 'images.0.id'],
    ] as const) {
      const response = await putImages(trip.id, [...images]).expect(400);
      expect(fields(response.body)).toContain(field);
    }
    const unknown = await putImages(trip.id, [
      { id: randomUUID(), url: 'https://images.example.com/z.jpg' },
    ]).expect(400);
    expect(unknown.body.errors[0].message).toBe('This item does not belong to this trip');
    const tooMany = Array.from({ length: 21 }, (_, index) => ({
      url: `https://images.example.com/${index}.jpg`,
    }));
    await putImages(trip.id, tooMany).expect(400);
    expect(await prisma.tripImage.findMany({ where: { deletedAt: null } })).toEqual(before);
  });

  it('AC-12 lets each role use exactly the trip routes the matrix allows', async () => {
    const destination = await createDestination(prisma);
    const trip = await createTrip(prisma);
    for (const role of ROLES) {
      const canRead = role !== 'customer';
      // M4-12: admins manage content too.
      const canWrite = role === 'super_admin' || role === 'admin' || role === 'operations';
      const read = canRead ? 200 : 403;
      await list({}, role).expect(read);
      await detail(trip.id, role).expect(read);
      const created = await create(tripBody(destination.id, { title: `Role ${role}` }), role);
      expect(created.status).toBe(canWrite ? 201 : 403);
      await patch(trip.id, { isPublished: true }, role).expect(canWrite ? 200 : 403);
      await putImages(trip.id, [], role).expect(canWrite ? 200 : 403);
      if (canWrite) await archive(created.body.id, role).expect(200);
      else await archive(trip.id, role).expect(403);
    }

    const server = () => request(app.getHttpServer());
    const id = trip.id;
    for (const call of [
      () => server().get('/api/v1/admin/trips'),
      () => server().get(`/api/v1/admin/trips/${id}`),
      () => server().post('/api/v1/admin/trips').send({}),
      () => server().patch(`/api/v1/admin/trips/${id}`).send({}),
      () => server().delete(`/api/v1/admin/trips/${id}`),
      () => server().put(`/api/v1/admin/trips/${id}/images`).send({ images: [] }),
    ])
      await call().expect(401);
  });

  it('AC-13 logs ids, the slug, field names and counts, never prices or text', async () => {
    const destination = await createDestination(prisma);
    const lines: string[] = [];
    const spy = vi.spyOn(Logger.prototype, 'log').mockImplementation((message: unknown) => {
      lines.push(String(message));
    });
    try {
      const created = await create(
        tripBody(destination.id, {
          title: 'Secret Title',
          description: 'Hidden description',
          highlights: ['Quiet highlight'],
          cardNote: 'Quiet note',
          basePrice: 87_654,
        }),
      ).expect(201);
      const id = created.body.id as string;
      await patch(id, { title: 'Secret Other', basePrice: 76_543 }).expect(200);
      await putImages(id, [{ url: 'https://images.example.com/secret.jpg' }]).expect(200);
      await archive(id).expect(200);
    } finally {
      spy.mockRestore();
    }
    const tripLines = lines.filter((line) => line.startsWith('Trip '));
    expect(tripLines).toHaveLength(4);
    expect(tripLines[0]).toContain('slug=secret-title');
    expect(tripLines[1]).toContain('fields=<title,basePrice>');
    expect(tripLines[2]).toContain('added=1');
    const joined = tripLines.join('\n');
    for (const secret of [
      'Secret Title',
      'Secret Other',
      'Hidden description',
      'Quiet highlight',
      'Quiet note',
      '87654',
      '76543',
      'secret.jpg',
    ])
      expect(joined).not.toContain(secret);
  });
});
