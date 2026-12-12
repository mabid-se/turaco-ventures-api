import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 300_000 });

const LIST = '/api/v1/admin/visits';
const ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];

type SeedVisit = {
  startedAt: string;
  ip?: string;
  countryCode?: string | null;
  country?: string | null;
  province?: string | null;
  city?: string | null;
  utmCampaign?: string | null;
  isBot?: boolean;
  userId?: string | null;
  path?: string;
};

describe('M7-08 GET /admin/visits (e2e)', () => {
  let app: INestApplication;
  const prisma = createTestPrismaClient();
  const agents = new Map<Role, SignedInAgent>();
  let customerId: string;

  /** Saves one visit; a city adds a position and a campaign adds its source and medium. */
  async function seed(visit: SeedVisit): Promise<string> {
    const position = visit.city ? { latitude: 31.5, longitude: 74.3 } : {};
    const ad = visit.utmCampaign ? { utmSource: 'facebook', utmMedium: 'paid' } : {};
    const row = await prisma.visit.create({
      data: {
        visitId: randomUUID(),
        ip: '198.51.100.200',
        path: '/',
        userAgent: 'Mozilla/5.0',
        ...visit,
        ...position,
        ...ad,
        startedAt: new Date(visit.startedAt),
      },
    });
    return row.id;
  }

  beforeAll(async () => {
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    for (const role of ROLES) {
      agents.set(role, await signInAs(app, role, { name: `${role} person` }));
    }
    const customer = await prisma.user.findFirstOrThrow({ where: { role: 'customer' } });
    customerId = customer.id;
    await prisma.user.update({
      where: { id: customerId },
      data: { name: 'Amna Siddiqui', email: `amna.${randomUUID()}@example.com` },
    });
  });

  beforeEach(async () => {
    await prisma.visit.deleteMany();
  });

  afterAll(async () => {
    await app?.close();
    await prisma.$disconnect();
  });

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) {
      throw new Error(`No signed-in agent for ${role}`);
    }
    return found;
  }

  const list = (query = '') => agent('admin').get(`${LIST}${query}`).expect(200);

  describe('AC-6 list', () => {
    it('lists visits newest first, 20 a page, with the location and the user', async () => {
      for (let index = 0; index < 23; index += 1) {
        await seed({ startedAt: `2026-12-10T${String(index).padStart(2, '0')}:00:00Z` });
      }
      const newest = await seed({
        startedAt: '2026-12-11T09:30:00Z',
        ip: '203.0.113.50',
        countryCode: 'PK',
        country: 'Pakistan',
        province: 'Punjab',
        city: 'Lahore',
        utmCampaign: 'winter-hunza',
        userId: customerId,
        path: '/trips/hunza-valley',
      });

      const page1 = await list();
      const page2 = await list('?page=2');

      expect(page1.body.meta).toEqual({ page: 1, pageSize: 20, total: 24 });
      expect(page1.body.data).toHaveLength(20);
      expect(page2.body.data).toHaveLength(4);
      const first = page1.body.data[0];
      expect(first).toEqual({
        id: newest,
        startedAt: '2026-12-11T09:30:00.000Z',
        ip: '203.0.113.50',
        location: {
          countryCode: 'PK',
          country: 'Pakistan',
          province: 'Punjab',
          city: 'Lahore',
          latitude: 31.5,
          longitude: 74.3,
        },
        path: '/trips/hunza-valley',
        referrer: null,
        utmSource: 'facebook',
        utmMedium: 'paid',
        utmCampaign: 'winter-hunza',
        isBot: false,
        user: {
          id: customerId,
          name: 'Amna Siddiqui',
          email: expect.stringMatching(/^amna\./),
          image: null,
        },
      });
      expect(page1.body.data[1]).toMatchObject({ location: null, user: null });
    });

    it('leaves bots out unless includeBots=true', async () => {
      await seed({ startedAt: '2026-12-10T10:00:00Z' });
      const bot = await seed({ startedAt: '2026-12-10T11:00:00Z', isBot: true });

      const people = await list();
      const all = await list('?includeBots=true');

      expect(people.body.data.map((row: { isBot: boolean }) => row.isBot)).toEqual([false]);
      expect(all.body.data.map((row: { id: string }) => row.id)[0]).toBe(bot);
      expect(all.body.meta.total).toBe(2);
    });
  });

  describe('AC-7 filters', () => {
    let ids: Record<string, string>;

    beforeEach(async () => {
      ids = {
        lahoreAd: await seed({
          startedAt: '2026-12-05T20:00:00Z', // December 6th, 01:00 in Pakistan
          ip: '203.0.113.50',
          countryCode: 'PK',
          country: 'Pakistan',
          city: 'Lahore',
          utmCampaign: 'winter-hunza',
          userId: customerId,
        }),
        karachi: await seed({
          startedAt: '2026-12-07T10:00:00Z',
          ip: '203.0.113.60',
          countryCode: 'PK',
          country: 'Pakistan',
          city: 'Karachi',
        }),
        dubai: await seed({
          startedAt: '2026-12-08T10:00:00Z',
          ip: '203.0.113.70',
          countryCode: 'AE',
          country: 'United Arab Emirates',
          city: 'Dubai',
          utmCampaign: 'winter-hunza',
        }),
      };
    });

    const idsOf = (body: { data: Array<{ id: string }> }) => body.data.map((row) => row.id);

    it.each([
      ['from and to (Pakistan days)', '?from=2026-12-06&to=2026-12-07', ['karachi', 'lahoreAd']],
      ['to only', '?to=2026-12-05', []],
      ['guests', '?visitor=guest', ['dubai', 'karachi']],
      ['registered visitors', '?visitor=registered', ['lahoreAd']],
      ['a country code', '?country=pk', ['karachi', 'lahoreAd']],
      ['a country name', '?country=united%20arab%20emirates', ['dubai']],
      ['a city', '?city=lahore', ['lahoreAd']],
      ['a campaign', '?campaign=winter-hunza', ['dubai', 'lahoreAd']],
      ['an IP', '?ip=203.0.113.60', ['karachi']],
      ['a name', '?q=amna', ['lahoreAd']],
      ['an email', '?q=AMNA.', ['lahoreAd']],
      ['filters together', '?campaign=winter-hunza&country=PK', ['lahoreAd']],
    ])('filters by %s', async (_name, query, expected) => {
      const response = await list(query);

      expect(idsOf(response.body)).toEqual(expected.map((key) => ids[key]));
    });

    it.each([
      ['a bad day', '?from=2026-13-01', 'from'],
      ['to before from', '?from=2026-12-07&to=2026-12-06', 'to'],
      ['an unknown visitor kind', '?visitor=staff', 'visitor'],
      ['an IP that is not an address', '?ip=lahore', 'ip'],
      ['a page size over the limit', '?pageSize=51', 'pageSize'],
    ])('400 for %s', async (_name, query, field) => {
      const response = await agent('admin').get(`${LIST}${query}`).expect(400);

      expect(response.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field })]),
      );
    });
  });

  describe('authorization', () => {
    it.each(['super_admin', 'admin'] as const)('%s reads the visits', async (role) => {
      await agent(role).get(LIST).expect(200);
    });

    it.each(['sales', 'operations', 'accounts', 'customer'] as const)(
      '%s is refused with 403',
      async (role) => {
        await agent(role).get(LIST).expect(403);
      },
    );

    it('a guest gets 401', async () => {
      await request(app.getHttpServer()).get(LIST).expect(401);
    });
  });
});
