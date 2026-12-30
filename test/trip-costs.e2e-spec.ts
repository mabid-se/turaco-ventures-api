import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/common/setup-app.js';
import { createTrip } from './factories/public-content.factory.js';
import { neelumCost } from './factories/trip-cost.factory.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

const COSTS = '/api/v1/admin/trip-costs';
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
const costsOf = (tripId: string): string => `/api/v1/admin/trips/${tripId}/costs`;
const companiesOf = (tripId: string): string => `/api/v1/admin/trips/${tripId}/company-prices`;

type Body = Record<string, unknown>;

describe('M9-01 trip costs (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof createTestPrismaClient>;
  let owner: SignedInAgent;

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    owner = await signInAs(app, 'super_admin');
  });

  afterAll(async () => {
    if (app !== undefined) await app.close();
    await prisma.$disconnect();
  });

  async function newTrip(overrides: Body = {}): Promise<string> {
    return (await createTrip(prisma, { durationDays: 3, ...overrides })).id;
  }

  async function saved(tripId: string, overrides: Body = {}) {
    const response = await owner.post(costsOf(tripId)).send(neelumCost(overrides));
    expect(response.status).toBe(201);
    return response.body;
  }

  const archiveTrip = (id: string) =>
    prisma.trip.update({ where: { id }, data: { deletedAt: new Date() } });

  describe('preview', () => {
    it('AC-4 returns every total and result, and saves nothing', async () => {
      const tripId = await newTrip();
      const before = await prisma.tripCost.count();

      const { status, body } = await owner
        .post(`${COSTS}/preview`)
        .send(neelumCost({ tripId, totalCost: 1, costPerPerson: 1 }));

      expect(status).toBe(200);
      expect(body).toMatchObject({
        people: 21,
        totalCost: 243_010,
        costPerPerson: 11_572,
        warnings: [],
      });
      expect(body.lines.map((line: Body) => line.total)).toEqual([
        42_000, 28_560, 7_500, 94_500, 18_900, 18_900, 19_000, 13_650,
      ]);
      expect(body.cities).toEqual([
        {
          city: 'Islamabad',
          extraKm: 0,
          extraAmount: 0,
          sellingPrice: 13_500,
          extraCost: 0,
          totalCost: 243_010,
          costPerPerson: 11_572,
          profitPerPerson: 1_928,
        },
        {
          city: 'Lahore',
          extraKm: 800,
          extraAmount: 8_000,
          sellingPrice: 15_000,
          extraCost: 48_800,
          totalCost: 291_810,
          costPerPerson: 13_896,
          profitPerPerson: 1_104,
        },
      ]);
      expect(await prisma.tripCost.count()).toBe(before);
    });

    it('answers 404 for an unknown or archived trip', async () => {
      const tripId = await newTrip({ deletedAt: new Date() });

      await owner.post(`${COSTS}/preview`).send(neelumCost({ tripId })).expect(404);
      await owner
        .post(`${COSTS}/preview`)
        .send(neelumCost({ tripId: UNKNOWN_ID }))
        .expect(404);
    });
  });

  describe('versions', () => {
    it('AC-1 AC-5 saves a version and lists it with its results', async () => {
      const tripId = await newTrip({ title: 'Neelum', basePrice: 13_000 });
      const first = await saved(tripId);
      const second = await saved(tripId, { name: 'Winter', cities: [] });

      expect(first).toMatchObject({
        tripId,
        name: 'Summer 2025',
        days: 3,
        payingGuests: 21,
        staff: 0,
        vehicles: 1,
        kmPerLitre: 5,
        petrolPrice: 255,
        totalCost: 243_010,
        costPerPerson: 11_572,
        usedPrice: null,
        usedPriceAt: null,
      });
      expect(first.lines[1]).toEqual({
        type: 'fuel',
        label: 'Fuel',
        price: null,
        km: 560,
        nights: null,
        quantity: null,
        payingGuestsOnly: false,
        total: 28_560,
      });
      expect(first.lines[7].payingGuestsOnly).toBe(true);

      const { body } = await owner.get(costsOf(tripId)).expect(200);
      expect(body).toMatchObject({
        tripId,
        tripTitle: 'Neelum',
        tripDays: 3,
        tripPrice: 13_000,
        companyPrices: { data: [], average: null },
      });
      expect(body.versions).toEqual([second, first]);
      expect((await owner.get(`${COSTS}/${first.id}`).expect(200)).body).toEqual(first);
    });

    it('AC-5 changes only the sent fields of one version', async () => {
      const tripId = await newTrip();
      const other = await saved(tripId);
      const target = await saved(tripId);

      const { body } = await owner
        .patch(`${COSTS}/${target.id}`)
        .send({ staff: 3, lines: [{ type: 'per_person', label: 'BBQ', price: 100 }] })
        .expect(200);

      expect(body).toMatchObject({ name: 'Summer 2025', staff: 3, people: 24, totalCost: 2_400 });
      expect(body.lines).toHaveLength(1);
      expect(body.cities).toEqual([
        expect.objectContaining({ id: target.cities[0].id, city: 'Islamabad' }),
        expect.objectContaining({ id: target.cities[1].id, city: 'Lahore' }),
      ]);
      expect((await owner.get(`${COSTS}/${other.id}`)).body).toEqual(other);
    });

    it('AC-5 a refused change keeps the whole version', async () => {
      const version = await saved(await newTrip());

      await owner
        .patch(`${COSTS}/${version.id}`)
        .send({ name: 'New', lines: [{ type: 'fixed', label: 'Tax', price: -1 }] })
        .expect(400);

      expect((await owner.get(`${COSTS}/${version.id}`)).body).toEqual(version);
    });

    it('AC-5 copies a version, without the price that was used', async () => {
      const tripId = await newTrip();
      const original = await saved(tripId);
      await owner
        .post(`${COSTS}/${original.id}/use-price`)
        .send({ cityId: original.cities[0].id })
        .expect(200);
      const before = (await owner.get(`${COSTS}/${original.id}`)).body;

      const { body } = await owner.post(`${COSTS}/${original.id}/duplicate`).expect(201);

      expect(body).toMatchObject({
        tripId,
        name: 'Summer 2025 (copy)',
        lines: original.lines,
        totalCost: 243_010,
        usedPrice: null,
        usedPriceAt: null,
      });
      expect(body.id).not.toBe(original.id);
      expect(body.cities.map((city: Body) => city.sellingPrice)).toEqual([13_500, 15_000]);
      expect((await owner.get(`${COSTS}/${original.id}`)).body).toEqual(before);
    });

    it('AC-5 archives a version and keeps its rows', async () => {
      const tripId = await newTrip();
      const kept = await saved(tripId);
      const gone = await saved(tripId);

      const { body } = await owner.delete(`${COSTS}/${gone.id}`).expect(200);
      expect(body.id).toBe(gone.id);

      const list = (await owner.get(costsOf(tripId))).body;
      expect(list.versions).toEqual([kept]);
      const row = await prisma.tripCost.findUniqueOrThrow({
        where: { id: gone.id },
        include: { lines: true },
      });
      expect(row.deletedAt).not.toBeNull();
      expect(row.lines).toHaveLength(8);
    });

    it('AC-6 saves a version with warnings', async () => {
      const version = await saved(await newTrip({ durationDays: 5 }), {
        days: 7,
        lines: [
          { type: 'per_person_night', label: 'Skardu', price: 900, nights: 7 },
          { type: 'per_person_night', label: 'Chilas', price: 900, nights: 2 },
        ],
      });

      expect(version.warnings).toEqual([
        'Hotel nights add up to 9; a 7-day trip has 6',
        'This version is for 7 days; the trip has 5',
      ]);
    });
  });

  describe('AC-8 other companies', () => {
    it('replaces the list and returns the average', async () => {
      const tripId = await newTrip();
      const companies = [
        { name: 'Blue Sky', price: 14_000, city: 'Lahore', note: 'May 2025' },
        { name: 'Hill Tours', price: 15_001 },
      ];

      const first = await owner.put(companiesOf(tripId)).send({ companies }).expect(200);
      expect(first.body).toEqual({
        data: [
          { name: 'Blue Sky', price: 14_000, city: 'Lahore', note: 'May 2025' },
          { name: 'Hill Tours', price: 15_001, city: null, note: null },
        ],
        average: 14_501,
      });
      expect((await owner.get(costsOf(tripId))).body.companyPrices).toEqual(first.body);

      const cleared = await owner.put(companiesOf(tripId)).send({ companies: [] }).expect(200);
      expect(cleared.body).toEqual({ data: [], average: null });
    });

    it('refuses a bad price, over 30 companies, and an archived trip', async () => {
      const tripId = await newTrip();
      const put = (companies: Body[]) => owner.put(companiesOf(tripId)).send({ companies });

      const bad = await put([{ name: 'A', price: 1.5 }]).expect(400);
      expect(bad.body.errors[0].field).toBe('companies.0.price');
      await put(Array.from({ length: 31 }, () => ({ name: 'A', price: 1 }))).expect(400);
      await archiveTrip(tripId);
      await put([]).expect(404);
    });
  });

  describe('refusals', () => {
    const fixed = { type: 'fixed', label: 'Tax', price: 1 };
    const city = { city: 'Lahore', extraKm: 0, extraAmount: 0 };

    it.each<[string, Body, string]>([
      ['no paying guests', { payingGuests: 0 }, 'payingGuests'],
      ['0 km a litre', { kmPerLitre: 0 }, 'kmPerLitre'],
      ['a negative petrol price', { petrolPrice: -1 }, 'petrolPrice'],
      ['a part-rupee price', { lines: [{ ...fixed, price: 1.5 }] }, 'lines.0.price'],
      ['a line without its price', { lines: [{ type: 'fixed', label: 'Tax' }] }, 'lines.0.price'],
      ['fuel without km', { lines: [{ type: 'fuel', label: 'Fuel' }] }, 'lines.0.km'],
      ['an unknown line type', { lines: [{ ...fixed, type: 'other' }] }, 'lines.0.type'],
      ['over 40 lines', { lines: Array.from({ length: 41 }, () => fixed) }, 'lines'],
      [
        'over 10 cities',
        { cities: Array.from({ length: 11 }, (_, i) => ({ ...city, city: `City ${i}` })) },
        'cities',
      ],
      ['a repeated city', { cities: [city, { ...city, city: ' lahore ' }] }, 'cities.1.city'],
    ])('refuses %s on create, change and preview', async (_name, wrong, field) => {
      const tripId = await newTrip();
      const version = await saved(tripId);
      const answers = [
        await owner.post(costsOf(tripId)).send(neelumCost(wrong)),
        await owner.patch(`${COSTS}/${version.id}`).send(wrong),
        await owner.post(`${COSTS}/preview`).send(neelumCost({ ...wrong, tripId })),
      ];

      for (const { status, body } of answers) {
        expect(status).toBe(400);
        expect(body.errors.map((error: Body) => error.field)).toContain(field);
      }
    });

    it('answers 404 for an archived version, and for every version of an archived trip', async () => {
      const tripId = await newTrip();
      const [archived, live] = [await saved(tripId), await saved(tripId)];
      await owner.delete(`${COSTS}/${archived.id}`).expect(200);

      const expectAll404 = async (id: string, cityId: string) => {
        await owner.get(`${COSTS}/${id}`).expect(404);
        await owner.patch(`${COSTS}/${id}`).send({ name: 'X' }).expect(404);
        await owner.post(`${COSTS}/${id}/duplicate`).expect(404);
        await owner.post(`${COSTS}/${id}/use-price`).send({ cityId }).expect(404);
        await owner.delete(`${COSTS}/${id}`).expect(404);
      };
      await expectAll404(archived.id, archived.cities[0].id);

      await archiveTrip(tripId);
      await expectAll404(live.id, live.cities[0].id);
      await owner.get(costsOf(tripId)).expect(404);
      await owner.post(costsOf(tripId)).send(neelumCost()).expect(404);
    });
  });

  it('AC-9 no trip answer, for staff or the public, holds a cost', async () => {
    const trip = await createTrip(prisma, { basePrice: 99_999 });
    const version = await saved(trip.id, { name: 'Secret version' });
    await owner
      .put(companiesOf(trip.id))
      .send({ companies: [{ name: 'Secret company', price: 1 }] });
    const admin = await signInAs(app, 'admin');

    const answers = [
      await admin.get(`/api/v1/admin/trips/${trip.id}`).expect(200),
      await admin.get('/api/v1/admin/trips').expect(200),
      await admin.get(`/api/v1/admin/trips/${trip.id}/quotation-plan`).expect(200),
      await request(app.getHttpServer()).get(`/api/v1/public/trips/${trip.slug}`).expect(200),
    ];
    for (const { text } of answers) {
      expect(text).not.toMatch(/Secret|cost|companyPrice/i);
      expect(text).not.toContain(version.id);
    }
  });
});
