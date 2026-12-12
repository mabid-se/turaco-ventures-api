import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';
import { TEST_WEB_PROXY_SECRET } from './setup/e2e.setup.js';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 300_000 });

const BLOCKS = '/api/v1/admin/ip-blocks';
const REFUSALS = '/api/v1/admin/refused-requests';
const ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];
const HOUR = 60 * 60 * 1000;

const viaWebsite = (ip: string) => ({
  'x-turaco-proxy-secret': TEST_WEB_PROXY_SECRET,
  'x-turaco-client-ip': ip,
});

describe('M7-09 IP blocks and refused requests admin (e2e)', () => {
  let app: INestApplication;
  const prisma = createTestPrismaClient();
  const agents = new Map<Role, SignedInAgent>();
  const ids = new Map<Role, string>();
  let ipSerial = 0;

  const nextIp = () => {
    ipSerial += 1;
    return `203.0.113.${100 + ipSerial}`;
  };

  beforeAll(async () => {
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    for (const role of ROLES) {
      const signed = await signInAs(app, role, { name: `${role} person` });
      agents.set(role, signed);
      const session = await signed.get('/api/auth/get-session').expect(200);
      ids.set(role, session.body.user.id as string);
    }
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

  const admin = () => agent('admin');
  const inOneDay = () => new Date(Date.now() + 24 * HOUR).toISOString();

  describe('AC-5 block by hand', () => {
    it('blocks an address until the end time and the address gets 403', async () => {
      const ip = nextIp();
      const endsAt = inOneDay();

      const created = await admin()
        .post(BLOCKS)
        .send({ ip, reason: 'Sent 500 quote requests', endsAt })
        .expect(201);

      expect(created.body).toEqual({
        id: expect.any(String),
        ip,
        kind: 'manual',
        status: 'active',
        reason: 'Sent 500 quote requests',
        startsAt: expect.any(String),
        endsAt,
        endedAt: null,
        createdBy: { id: ids.get('admin'), name: 'admin person' },
        endedBy: null,
        stoppedCount: 0,
      });
      await request(app.getHttpServer())
        .get('/api/v1/public/destinations')
        .set(viaWebsite(ip))
        .expect(403);
    });

    it('blocks until unblocked when no end time is given', async () => {
      const created = await agent('super_admin')
        .post(BLOCKS)
        .send({ ip: nextIp(), reason: 'Scraping every trip page' })
        .expect(201);

      expect(created.body).toMatchObject({ status: 'active', endsAt: null });
    });

    it('409 for a private address and for an address already blocked', async () => {
      const ip = nextIp();
      await admin().post(BLOCKS).send({ ip, reason: 'First block' }).expect(201);

      const again = await admin().post(BLOCKS).send({ ip, reason: 'Second block' }).expect(409);
      const internal = await admin()
        .post(BLOCKS)
        .send({ ip: '192.168.1.10', reason: 'Office router' })
        .expect(409);

      expect(again.body.message).toBe('This address is already blocked');
      expect(internal.body.message).toBe('This address cannot be blocked');
    });

    it.each([
      ['an address that is not an IP', { ip: 'lahore', reason: 'Spam' }, 'ip'],
      ['a reason under 3 characters', { reason: 'no' }, 'reason'],
      ['an end time in the past', { endsAt: '2026-01-01T00:00:00.000Z' }, 'endsAt'],
      ['an end time that is not a date', { endsAt: 'tomorrow' }, 'endsAt'],
    ])('400 for %s', async (_name, overrides, field) => {
      const response = await admin()
        .post(BLOCKS)
        .send({ ip: nextIp(), reason: 'Spam requests', ...overrides })
        .expect(400);

      expect(response.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field })]),
      );
    });
  });

  describe('AC-6 unblock', () => {
    it('ends the block at once and keeps it in the list as ended', async () => {
      const ip = nextIp();
      const created = await admin().post(BLOCKS).send({ ip, reason: 'Spam requests' }).expect(201);

      await agent('super_admin').delete(`${BLOCKS}/${created.body.id}`).expect(204);

      await request(app.getHttpServer())
        .get('/api/v1/public/destinations')
        .set(viaWebsite(ip))
        .expect(200);
      const list = await admin().get(`${BLOCKS}?ip=${ip}`).expect(200);
      expect(list.body.data).toEqual([
        expect.objectContaining({
          id: created.body.id,
          status: 'ended',
          endedAt: expect.any(String),
          endedBy: { id: ids.get('super_admin'), name: 'super_admin person' },
        }),
      ]);
    });

    it('409 for a block that already ended, 404 for an unknown one', async () => {
      const created = await admin()
        .post(BLOCKS)
        .send({ ip: nextIp(), reason: 'Spam requests' })
        .expect(201);
      await admin().delete(`${BLOCKS}/${created.body.id}`).expect(204);

      const again = await admin().delete(`${BLOCKS}/${created.body.id}`).expect(409);
      const unknown = await admin().delete(`${BLOCKS}/${randomUUID()}`).expect(404);

      expect(again.body.message).toBe('This block has already ended');
      expect(unknown.body.message).toBe('Block not found');
    });

    it('409 for an automatic block whose hour has passed', async () => {
      const expired = await prisma.ipBlock.create({
        data: {
          ip: nextIp(),
          kind: 'automatic',
          reason: '20 refused requests in 10 minutes',
          startsAt: new Date(Date.now() - 2 * HOUR),
          endsAt: new Date(Date.now() - HOUR),
        },
      });

      await admin().delete(`${BLOCKS}/${expired.id}`).expect(409);
    });
  });

  describe('AC-7 refused requests list', () => {
    beforeEach(async () => {
      await prisma.refusedRequest.deleteMany();
      await prisma.refusedRequest.createMany({
        data: [
          {
            createdAt: new Date('2026-12-05T20:00:00Z'), // December 6th in Pakistan
            ip: '203.0.113.7',
            countryCode: 'PK',
            country: 'Pakistan',
            province: 'Punjab',
            city: 'Lahore',
            latitude: 31.5,
            longitude: 74.3,
            method: 'POST',
            path: '/api/v1/public/quote-requests',
            reason: 'rate_limit',
          },
          {
            createdAt: new Date('2026-12-07T10:00:00Z'),
            ip: '203.0.113.8',
            method: 'POST',
            path: '/api/auth/sign-in/email',
            reason: 'auth_rate_limit',
          },
          {
            createdAt: new Date('2026-12-08T10:00:00Z'),
            ip: '203.0.113.7',
            method: 'POST',
            path: '/api/v1/public/contact',
            reason: 'turnstile',
          },
        ],
      });
    });

    const paths = (body: { data: Array<{ path: string }> }) => body.data.map((row) => row.path);

    it('lists refusals newest first, 20 a page, with the location', async () => {
      const response = await admin().get(REFUSALS).expect(200);

      expect(response.body.meta).toEqual({ page: 1, pageSize: 20, total: 3 });
      expect(response.body.data[2]).toEqual({
        id: expect.any(String),
        createdAt: '2026-12-05T20:00:00.000Z',
        ip: '203.0.113.7',
        location: {
          countryCode: 'PK',
          country: 'Pakistan',
          province: 'Punjab',
          city: 'Lahore',
          latitude: 31.5,
          longitude: 74.3,
        },
        method: 'POST',
        path: '/api/v1/public/quote-requests',
        reason: 'rate_limit',
      });
      expect(response.body.data[0]).toMatchObject({ reason: 'turnstile', location: null });
    });

    it.each([
      [
        'from and to (Pakistan days)',
        '?from=2026-12-06&to=2026-12-07',
        ['/api/auth/sign-in/email', '/api/v1/public/quote-requests'],
      ],
      ['an IP', '?ip=203.0.113.7', ['/api/v1/public/contact', '/api/v1/public/quote-requests']],
      ['a reason', '?reason=auth_rate_limit', ['/api/auth/sign-in/email']],
      ['filters together', '?ip=203.0.113.7&reason=turnstile', ['/api/v1/public/contact']],
    ])('filters by %s', async (_name, query, expected) => {
      const response = await admin().get(`${REFUSALS}${query}`).expect(200);

      expect(paths(response.body)).toEqual(expected);
    });

    it.each([
      ['an unknown reason', '?reason=spam', 'reason'],
      ['to before from', '?from=2026-12-07&to=2026-12-06', 'to'],
      ['a bad IP', '?ip=lahore', 'ip'],
    ])('400 for %s', async (_name, query, field) => {
      const response = await admin().get(`${REFUSALS}${query}`).expect(400);

      expect(response.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field })]),
      );
    });
  });

  describe('AC-8 blocks list', () => {
    let seeded: Record<string, string>;

    beforeEach(async () => {
      await prisma.ipBlock.deleteMany();
      const now = Date.now();
      const make = (data: Parameters<typeof prisma.ipBlock.create>[0]['data']) =>
        prisma.ipBlock.create({ data }).then((row) => row.id);
      seeded = {
        expiredAuto: await make({
          ip: '203.0.113.20',
          kind: 'automatic',
          reason: '20 refused requests in 10 minutes',
          startsAt: new Date(now - 3 * HOUR),
          endsAt: new Date(now - 2 * HOUR),
          stoppedCount: 14,
        }),
        activeManual: await make({
          ip: '203.0.113.21',
          kind: 'manual',
          reason: 'Scraping',
          startsAt: new Date(now - HOUR),
          createdById: ids.get('admin') as string,
        }),
        endedManual: await make({
          ip: '203.0.113.22',
          kind: 'manual',
          reason: 'Spam',
          startsAt: new Date(now - 2 * HOUR),
          endedAt: new Date(now - HOUR),
          createdById: ids.get('admin') as string,
          endedById: ids.get('super_admin') as string,
        }),
      };
    });

    const idsOf = (body: { data: Array<{ id: string }> }) => body.data.map((row) => row.id);

    it('lists blocks newest first with status, kind, who and the stopped count', async () => {
      const response = await admin().get(BLOCKS).expect(200);

      expect(idsOf(response.body)).toEqual([
        seeded.activeManual,
        seeded.endedManual,
        seeded.expiredAuto,
      ]);
      expect(response.body.data[2]).toMatchObject({
        kind: 'automatic',
        status: 'ended',
        createdBy: null,
        endedBy: null,
        stoppedCount: 14,
      });
      expect(response.body.meta).toEqual({ page: 1, pageSize: 20, total: 3 });
    });

    it.each([
      ['active', '?status=active', ['activeManual']],
      ['ended (by hand or by time)', '?status=ended', ['endedManual', 'expiredAuto']],
      ['kind', '?kind=automatic', ['expiredAuto']],
      ['IP', '?ip=203.0.113.22', ['endedManual']],
    ])('filters by %s', async (_name, query, expected) => {
      const response = await admin().get(`${BLOCKS}${query}`).expect(200);

      expect(idsOf(response.body)).toEqual(expected.map((key) => seeded[key]));
    });
  });

  describe('AC-9 audit', () => {
    it('records a manual block and its end, with who did it', async () => {
      const ip = nextIp();
      const created = await admin().post(BLOCKS).send({ ip, reason: 'Spam requests' }).expect(201);
      await agent('super_admin').delete(`${BLOCKS}/${created.body.id}`).expect(204);

      const entries = await prisma.auditLog.findMany({
        where: { entity: 'ip_block', entityId: created.body.id },
        orderBy: { createdAt: 'asc' },
      });
      expect(entries.map((entry) => [entry.action, entry.actorId, entry.summary])).toEqual([
        ['created', ids.get('admin'), `IP block ${ip} created`],
        ['ended', ids.get('super_admin'), `IP block ${ip} ended`],
      ]);
    });
  });

  describe('authorization', () => {
    it.each(['super_admin', 'admin'] as const)('%s reads both lists', async (role) => {
      await agent(role).get(BLOCKS).expect(200);
      await agent(role).get(REFUSALS).expect(200);
    });

    it.each(['sales', 'operations', 'accounts', 'customer'] as const)(
      '%s is refused with 403 on every route',
      async (role) => {
        await agent(role).get(BLOCKS).expect(403);
        await agent(role).get(REFUSALS).expect(403);
        await agent(role).post(BLOCKS).send({ ip: nextIp(), reason: 'Spam requests' }).expect(403);
        await agent(role).delete(`${BLOCKS}/${randomUUID()}`).expect(403);
      },
    );

    it('a guest gets 401', async () => {
      await request(app.getHttpServer()).get(BLOCKS).expect(401);
      await request(app.getHttpServer()).get(REFUSALS).expect(401);
    });
  });
});
