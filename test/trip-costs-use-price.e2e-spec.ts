import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/common/setup-app.js';
import { createDeparture, createLead, createTrip } from './factories/public-content.factory.js';
import { createPricedContent, quotationBody } from './factories/quotation.factory.js';
import { neelumCost } from './factories/trip-cost.factory.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

const COSTS = '/api/v1/admin/trip-costs';

describe('M9-01 AC-7 use this price (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof createTestPrismaClient>;
  let owner: SignedInAgent;

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    owner = await signInAs(app, 'super_admin');
  });

  afterAll(async () => {
    if (app !== undefined) await app.close();
    await prisma.$disconnect();
  });

  async function saved(tripId: string, overrides: Record<string, unknown> = {}) {
    const response = await owner
      .post(`/api/v1/admin/trips/${tripId}/costs`)
      .send(neelumCost(overrides));
    expect(response.status).toBe(201);
    return response.body;
  }

  const usePrice = (id: string, cityId: unknown) =>
    owner.post(`${COSTS}/${id}/use-price`).send({ cityId });
  const priceOf = async (id: string): Promise<number> =>
    (await prisma.trip.findUniqueOrThrow({ where: { id } })).basePrice;

  it("makes the city's price the trip's price and records it", async () => {
    const trip = await createTrip(prisma, { basePrice: 10_000 });
    const version = await saved(trip.id);
    expect(await priceOf(trip.id)).toBe(10_000);
    const start = Date.now();

    const { body } = await usePrice(version.id, version.cities[1].id).expect(200);

    expect(body.tripPrice).toBe(15_000);
    expect(body.version).toMatchObject({ id: version.id, usedPrice: 15_000 });
    expect(Date.parse(body.version.usedPriceAt)).toBeGreaterThanOrEqual(start);
    expect(await priceOf(trip.id)).toBe(15_000);

    // A later change of the version never moves the trip's price.
    const cities = [{ city: 'Lahore', extraKm: 0, extraAmount: 0, sellingPrice: 20_000 }];
    const changed = await owner.patch(`${COSTS}/${version.id}`).send({ cities }).expect(200);
    expect(changed.body.usedPrice).toBe(15_000);
    expect(await priceOf(trip.id)).toBe(15_000);
  });

  it('leaves saved quotations and departures with their own price alone', async () => {
    const content = await createPricedContent(prisma);
    const departure = await createDeparture(prisma, content.tripId, { priceOverride: 41_000 });
    const lead = await createLead(prisma);
    const quotation = await owner
      .post('/api/v1/admin/quotations')
      .send(quotationBody(lead.id, content))
      .expect(201);
    const version = await saved(content.tripId);

    await usePrice(version.id, version.cities[0].id).expect(200);

    const after = await owner.get(`/api/v1/admin/quotations/${quotation.body.id}`).expect(200);
    expect(after.body).toEqual(quotation.body);
    const row = await prisma.departure.findUniqueOrThrow({ where: { id: departure.id } });
    expect(row.priceOverride).toBe(41_000);
  });

  it('refuses a city without a price, or of another version', async () => {
    const trip = await createTrip(prisma, { basePrice: 10_000 });
    const version = await saved(trip.id, {
      cities: [{ city: 'Multan', extraKm: 0, extraAmount: 0 }],
    });
    const other = await saved(trip.id);

    const empty = await usePrice(version.id, version.cities[0].id).expect(400);
    expect(empty.body.errors).toEqual([{ field: 'cityId', message: 'Type a selling price first' }]);
    const foreign = await usePrice(version.id, other.cities[0].id).expect(400);
    expect(foreign.body.errors).toEqual([
      { field: 'cityId', message: 'Choose a city of this version' },
    ]);
    await usePrice(version.id, 'x').expect(400);
    expect(await priceOf(trip.id)).toBe(10_000);
  });
});
