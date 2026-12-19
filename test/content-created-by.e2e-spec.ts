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
  createTrip,
  createVehicle,
} from './factories/public-content.factory.js';
import type { SignedInAgent } from './helpers/auth-session.js';
import { signInAs } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

/**
 * M3-11: each destination, hotel, vehicle and trip remembers the staff member
 * who added it; the four admin lists show that person and filter by them.
 */

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

const ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];
const READERS: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts'];

type Person = { id: string; name: string };
type Row = { id: string; createdBy: Person | null };
type Overrides = { name: string; createdById: string | null; deletedAt?: Date | null };

interface Kind {
  path: string;
  /** Saves one item straight to the database, as older rows were. */
  seed: (prisma: PrismaClient, overrides: Overrides) => Promise<{ id: string }>;
  /** A valid create body. */
  body: (prisma: PrismaClient) => Promise<Record<string, unknown>>;
}

const KINDS: Kind[] = [
  {
    path: 'destinations',
    seed: (prisma, { name, ...rest }) => createDestination(prisma, { name, ...rest }),
    body: async () => ({
      name: `Hunza ${randomUUID().slice(0, 8)}`,
      region: 'gilgit_baltistan',
      summary: 'Apricot orchards and mountain views',
      description: 'A destination description for the public website.',
    }),
  },
  {
    path: 'hotels',
    seed: async (prisma, { name, ...rest }) =>
      createHotel(prisma, (await createDestination(prisma)).id, { name, ...rest }),
    body: async (prisma) => ({
      name: 'Serena Gilgit',
      address: 'Jutial, Gilgit',
      destinationId: (await createDestination(prisma)).id,
    }),
  },
  {
    path: 'vehicles',
    seed: (prisma, { name, ...rest }) => createVehicle(prisma, { name, ...rest }),
    body: async () => ({ name: 'Toyota Prado', type: 'jeep', capacity: 6, description: '4x4' }),
  },
  {
    path: 'trips',
    seed: (prisma, { name, ...rest }) =>
      createTrip(prisma, { title: name, slug: `trip-${randomUUID()}`, ...rest }),
    body: async (prisma) => ({
      title: `Naran ${randomUUID().slice(0, 8)}`,
      categories: ['families'],
      type: 'scheduled',
      durationDays: 3,
      departureCities: ['Lahore'],
      description: 'Three days by the lakes',
      basePrice: 45_000,
      destinationIds: [(await createDestination(prisma)).id],
    }),
  },
];

function ids(rows: Row[]): string[] {
  return rows.map((row) => row.id).sort();
}

function sorted(...values: string[]): string[] {
  return [...values].sort();
}

describe('Content "added by" (M3-11, e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  const agents = new Map<Role, SignedInAgent>();
  const people = new Map<Role, Person>();

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    for (const role of ROLES) {
      const agent = await signInAs(app, role);
      const session = await agent.get('/api/auth/get-session').expect(200);
      agents.set(role, agent);
      people.set(role, { id: session.body.user.id as string, name: session.body.user.name });
    }
  });

  afterAll(async () => {
    if (app !== undefined) await app.close();
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.trip.deleteMany({});
    await prisma.hotel.deleteMany({});
    await prisma.vehicle.deleteMany({});
    await prisma.destination.deleteMany({});
  });

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) throw new Error(`No signed-in agent for ${role}`);
    return found;
  }

  function person(role: Role): Person {
    const found = people.get(role);
    if (found === undefined) throw new Error(`No user for ${role}`);
    return found;
  }

  describe.each(KINDS)('/admin/$path', (kind) => {
    const base = `/api/v1/admin/${kind.path}`;

    function list(query: Record<string, unknown>, role: Role = 'sales') {
      return agent(role).get(base).query(query);
    }

    async function seedThree() {
      const ops = await kind.seed(prisma, { name: 'Alpha', createdById: person('operations').id });
      const admin = await kind.seed(prisma, { name: 'Beta', createdById: person('admin').id });
      const unknown = await kind.seed(prisma, { name: 'Gamma', createdById: null });
      const archived = await kind.seed(prisma, {
        name: 'Delta',
        createdById: person('operations').id,
        deletedAt: new Date(),
      });
      return { ops: ops.id, admin: admin.id, unknown: unknown.id, archived: archived.id };
    }

    it('AC-1 AC-2 records the caller on create and shows them; the client cannot set it', async () => {
      const body = await kind.body(prisma);
      const created = await agent('operations')
        .post(base)
        .send({ ...body, createdBy: person('admin'), createdById: person('admin').id })
        .expect(201);
      expect(created.body.createdBy).toEqual(person('operations'));

      const detail = await agent('accounts').get(`${base}/${created.body.id}`).expect(200);
      expect(detail.body.createdBy).toEqual(person('operations'));

      const old = await kind.seed(prisma, { name: 'Older', createdById: null });
      const rows = (await list({ pageSize: 50 }).expect(200)).body.data as Row[];
      expect(rows.find((row) => row.id === created.body.id)?.createdBy).toEqual(
        person('operations'),
      );
      expect(rows.find((row) => row.id === old.id)?.createdBy).toBeNull();
    });

    it('AC-3 AC-4 filters by people and by unknown, included or excluded', async () => {
      const seeded = await seedThree();
      const ops = person('operations').id;
      const admin = person('admin').id;
      const pick = async (query: Record<string, unknown>) =>
        ids((await list(query).expect(200)).body.data as Row[]);

      expect(await pick({ createdBy: ops })).toEqual([seeded.ops]);
      expect(await pick({ createdBy: [ops, admin] })).toEqual(sorted(seeded.ops, seeded.admin));
      expect(await pick({ createdBy: ops, createdByMode: 'exclude' })).toEqual(
        sorted(seeded.admin, seeded.unknown),
      );
      expect(await pick({ createdBy: 'unknown' })).toEqual([seeded.unknown]);
      expect(await pick({ createdBy: ['unknown', admin] })).toEqual(
        sorted(seeded.admin, seeded.unknown),
      );
      expect(await pick({ createdBy: 'unknown', createdByMode: 'exclude' })).toEqual(
        sorted(seeded.ops, seeded.admin),
      );
    });

    it('AC-7 combines with q, archived and paging', async () => {
      const seeded = await seedThree();
      const ops = person('operations').id;
      const archived = await list({ createdBy: ops, archived: true }).expect(200);
      expect(ids(archived.body.data)).toEqual([seeded.archived]);
      const searched = await list({ createdBy: [ops, 'unknown'], q: 'gam' }).expect(200);
      expect(ids(searched.body.data)).toEqual([seeded.unknown]);
      const paged = await list({ createdBy: [ops, 'unknown'], pageSize: 1, page: 2 }).expect(200);
      expect(paged.body.meta).toEqual({ page: 2, pageSize: 1, total: 2 });
      expect(paged.body.data).toHaveLength(1);
    });

    it('AC-5 lists each person who added an item once, by name, archived items included', async () => {
      await seedThree();
      await kind.seed(prisma, {
        name: 'Old archived',
        createdById: person('super_admin').id,
        deletedAt: new Date(),
      });
      const response = await agent('sales').get(`${base}/creators`).expect(200);
      expect(response.body).toEqual({
        data: [person('admin'), person('operations'), person('super_admin')],
      });
    });

    it('AC-5 every staff role may read the creators; a customer and a visitor may not', async () => {
      for (const role of READERS) await agent(role).get(`${base}/creators`).expect(200);
      await agent('customer').get(`${base}/creators`).expect(403);
      await request(app.getHttpServer()).get(`${base}/creators`).expect(401);
    });

    it('AC-6 refuses a value that is neither a UUID nor unknown, and a bad mode', async () => {
      const bad = await list({ createdBy: ['unknown', 'someone'] }).expect(400);
      expect(bad.body.errors.map((error: { field: string }) => error.field)).toContain('createdBy');
      const mode = await list({ createdBy: 'unknown', createdByMode: 'maybe' }).expect(400);
      expect(mode.body.errors.map((error: { field: string }) => error.field)).toContain(
        'createdByMode',
      );
    });
  });
});
