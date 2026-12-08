import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { toPakistanDateOnly } from '../src/common/listing/public-listing.logic.js';
import { configureApp } from '../src/common/setup-app.js';
import { createLead, createTrip } from './factories/public-content.factory.js';
import type { SignedInAgent } from './helpers/auth-session.js';
import { signInAs } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

type Prisma = ReturnType<typeof createTestPrismaClient>;
type LeadOverrides = Parameters<typeof createLead>[1];
type PersonRow = { userId: string; handled: number; confirmed: number };

const PATH = '/api/v1/admin/dashboard/insights';
const NOVEMBER = '?from=2026-11-01&to=2026-11-30';
const IN_NOVEMBER = new Date('2026-11-10T06:00:00.000Z');
const ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];

describe('Admin dashboard insights (e2e)', () => {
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

    for (const role of ROLES) {
      const agent = await signInAs(app, role, { name: `Insights ${role}` });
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
    await prisma.quotation.deleteMany({});
    await prisma.lead.deleteMany({});
  });

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) {
      throw new Error(`No signed-in agent for ${role}`);
    }
    return found;
  }

  function id(role: Role): string {
    return userIds.get(role) as string;
  }

  function insights(role: Role, query = NOVEMBER) {
    return agent(role).get(`${PATH}${query}`);
  }

  async function leads(count: number, overrides: LeadOverrides = {}): Promise<string[]> {
    const ids: string[] = [];
    for (let index = 0; index < count; index += 1) {
      ids.push((await createLead(prisma, { createdAt: IN_NOVEMBER, ...overrides })).id);
    }
    return ids;
  }

  async function quotation(leadId: string, overrides: Record<string, unknown> = {}) {
    await prisma.quotation.create({
      data: {
        number: `QT-TEST-${randomUUID()}`,
        leadId,
        createdById: id('admin'),
        type: 'trip',
        status: 'sent',
        sentAt: new Date('2026-11-12T06:00:00.000Z'),
        validUntil: new Date('2026-12-31T00:00:00.000Z'),
        subtotal: 10_000,
        total: 10_000,
        ...overrides,
      },
    });
  }

  async function staffMember(isActive: boolean, role: 'sales' | 'operations' = 'sales') {
    const user = await prisma.user.create({
      data: {
        id: randomUUID(),
        name: `Staff ${randomUUID().slice(0, 6)}`,
        email: `insights-${randomUUID()}@example.com`,
        role,
        isActive,
        emailVerified: true,
      },
    });
    return user.id;
  }

  function person(body: { people: PersonRow[] }, userId: string): PersonRow | undefined {
    return body.people.find((row) => row.userId === userId);
  }

  it('AC-1 counts leads received on the Pakistan days of the period', async () => {
    // 19:30 UTC on October 31st is November 1st, 00:30 in Pakistan.
    await leads(1, { createdAt: new Date('2026-10-31T19:30:00.000Z') });
    await leads(1, { createdAt: new Date('2026-10-31T18:59:00.000Z') });
    await leads(1, { createdAt: new Date('2026-11-30T18:59:00.000Z') });
    await leads(1, { createdAt: new Date('2026-11-30T19:00:00.000Z') });

    const response = await insights('super_admin').expect(200);

    expect(response.body.period).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(response.body.team.handled).toBe(2);
    expect(response.body.byMonth).toEqual([
      { month: '2026-11', handled: 2, confirmed: 0, successRate: 0 },
    ]);
  });

  it('AC-1 with no dates the period is the current Pakistan month (Q3 A)', async () => {
    await leads(1, { createdAt: new Date() });
    await leads(1, { createdAt: new Date(Date.now() - 70 * 24 * 60 * 60 * 1000) });
    const today = toPakistanDateOnly(new Date());

    const response = await insights('super_admin', '').expect(200);

    expect(response.body.period.from).toBe(`${today.slice(0, 7)}-01`);
    expect(response.body.period.to.slice(0, 7)).toBe(today.slice(0, 7));
    expect(response.body.team.handled).toBe(1);
  });

  it('AC-2 and AC-3 lead and quotation numbers; drafts and archived quotations ignored', async () => {
    const [confirmed] = await leads(1, { status: 'confirmed', assignedToId: id('sales') });
    const [quoted] = await leads(1, { status: 'quoted', assignedToId: id('sales') });
    await leads(2, { status: 'in_discussion', assignedToId: id('sales') });
    await quotation(confirmed, { status: 'accepted', decidedAt: IN_NOVEMBER });
    await quotation(quoted);
    await quotation(quoted, { status: 'draft', sentAt: null });
    await quotation(quoted, { deletedAt: new Date() });

    const response = await insights('super_admin').expect(200);

    expect(response.body.team).toEqual({
      handled: 4,
      confirmed: 1,
      successRate: 25,
      quotationsSent: 2,
      quotationsAccepted: 1,
    });
    expect(person(response.body, id('sales'))).toMatchObject({
      handled: 4,
      confirmed: 1,
      quotationsSent: 2,
      quotationsAccepted: 1,
    });
  });

  it('AC-4 deleted and invalid leads are left out of every number', async () => {
    await leads(1, { status: 'confirmed' });
    await leads(1, { status: 'invalid', source: 'call' });
    const [deleted] = await leads(1, { status: 'confirmed', deletedAt: new Date() });
    await quotation(deleted, { status: 'accepted' });

    const response = await insights('super_admin').expect(200);

    expect(response.body.team).toMatchObject({ handled: 1, confirmed: 1, quotationsAccepted: 0 });
    expect(response.body.bySource.find((row: { source: string }) => row.source === 'call')).toEqual(
      { source: 'call', handled: 0, confirmed: 0, successRate: null },
    );
  });

  it('AC-5 admins see every person and the team, unassigned leads in the team only', async () => {
    const idle = await staffMember(true);
    const gone = await staffMember(false);
    const quiet = await staffMember(false);
    const ops = await staffMember(true, 'operations');
    await leads(2, { assignedToId: id('sales'), status: 'confirmed' });
    await leads(1, { assignedToId: gone });
    await leads(3);

    for (const role of ['super_admin', 'admin'] as Role[]) {
      const { body } = await insights(role).expect(200);

      expect(body.team).toMatchObject({ handled: 6, confirmed: 2, successRate: 33 });
      expect(person(body, id('sales'))).toMatchObject({ handled: 2, confirmed: 2 });
      expect(person(body, idle)).toMatchObject({ handled: 0, confirmed: 0, successRate: null });
      expect(person(body, gone)).toMatchObject({ handled: 1 });
      expect(person(body, id('admin'))).toMatchObject({ handled: 0, name: 'Insights admin' });
      expect(person(body, id('super_admin'))).toBeDefined();
      for (const hidden of [quiet, ops, id('operations'), id('accounts'), id('customer')]) {
        expect(person(body, hidden)).toBeUndefined();
      }
      expect(body.highlights.topPerson).toMatchObject({ userId: id('sales'), confirmed: 2 });
    }
  });

  it('AC-6 sales see only the leads assigned to them', async () => {
    const other = await staffMember(true);
    const trip = await createTrip(prisma, { title: 'Hunza Escape' });
    await leads(1, { assignedToId: id('sales'), status: 'confirmed', tripId: trip.id });
    await leads(1, { assignedToId: id('sales'), city: 'Lahore' });
    await leads(4, { assignedToId: other, status: 'confirmed', city: 'Karachi' });
    await leads(2);

    const { body } = await insights('sales').expect(200);

    expect(body.team).toMatchObject({ handled: 2, confirmed: 1, successRate: 50 });
    expect(body.people).toHaveLength(1);
    expect(body.people[0]).toMatchObject({ userId: id('sales'), handled: 2, confirmed: 1 });
    expect(body.byCity.map((row: { city: string | null }) => row.city)).toEqual(['Lahore', null]);
    expect(body.byTrip[0]).toMatchObject({ tripId: trip.id, title: 'Hunza Escape', handled: 1 });
    expect(body.highlights.topPerson).toBeNull();
  });

  it('AC-9 numbers equal the filtered leads list total', async () => {
    await leads(2, { assignedToId: id('sales'), source: 'call', city: 'Lahore' });
    await leads(1, { assignedToId: id('sales'), source: 'facebook', city: 'Multan' });
    await leads(1, { assignedToId: id('sales'), status: 'invalid', source: 'call' });
    await leads(1, { source: 'call', city: 'Lahore', createdAt: new Date('2026-10-15') });

    const { body } = await insights('super_admin').expect(200);
    const base = '/api/v1/admin/leads?createdFrom=2026-11-01&createdTo=2026-11-30';
    const notInvalid = '&status=invalid&statusMode=exclude';
    async function listTotal(filters: string): Promise<number> {
      const list = await agent('super_admin').get(`${base}${notInvalid}${filters}`).expect(200);
      return list.body.meta.total as number;
    }

    expect(await listTotal('')).toBe(body.team.handled);
    expect(await listTotal(`&assignee=${id('sales')}`)).toBe(person(body, id('sales'))?.handled);
    const call = body.bySource.find((row: { source: string }) => row.source === 'call');
    expect(await listTotal('&source=call')).toBe(call.handled);
    const lahore = body.byCity.find((row: { city: string | null }) => row.city === 'Lahore');
    expect(await listTotal('&city=Lahore')).toBe(lahore.handled);
  });

  it('M4-14 AC-7 trip and city rows equal the filtered list total', async () => {
    const trips = [];
    for (let index = 0; index < 11; index += 1) {
      trips.push(await createTrip(prisma, { title: `Trip ${String(index).padStart(2, '0')}` }));
    }
    // Trip 00 gets 13 leads, trip 01 12, and so on down to trip 10 with 3; 5 leads have no trip.
    for (const [index, trip] of trips.entries()) {
      await leads(13 - index, { tripId: trip.id, city: `City ${String(index).padStart(2, '0')}` });
    }
    await leads(5, { city: ' lahore ' });
    await leads(1, { city: 'Lahore', status: 'invalid' });

    const { body } = await insights('super_admin').expect(200);
    const base = '/api/v1/admin/leads?createdFrom=2026-11-01&createdTo=2026-11-30';
    async function listTotal(query: Record<string, string[] | string>): Promise<number> {
      const list = await agent('super_admin')
        .get(base)
        .query({ status: 'invalid', statusMode: 'exclude', ...query })
        .expect(200);
      return list.body.meta.total as number;
    }

    type Row = { tripId: string | null; city: string | null; isOther: boolean; handled: number };
    const tripRows = body.byTrip as Row[];
    const cityRows = body.byCity as Row[];
    const named = (rows: Row[], key: 'tripId' | 'city') =>
      rows.filter((row) => !row.isOther).map((row) => row[key] ?? 'none');

    for (const row of tripRows.filter((item) => !item.isOther)) {
      expect(await listTotal({ trip: row.tripId ?? 'none' })).toBe(row.handled);
    }
    const otherTrip = tripRows.find((row) => row.isOther) as Row;
    expect(await listTotal({ trip: named(tripRows, 'tripId'), tripMode: 'exclude' })).toBe(
      otherTrip.handled,
    );

    for (const row of cityRows.filter((item) => !item.isOther)) {
      expect(await listTotal({ cityIs: row.city ?? 'none' })).toBe(row.handled);
    }
    const otherCity = cityRows.find((row) => row.isOther) as Row;
    expect(await listTotal({ cityIs: named(cityRows, 'city'), cityIsMode: 'exclude' })).toBe(
      otherCity.handled,
    );
  });

  it('the body holds no lead names, phones or emails', async () => {
    await leads(1, { name: 'Private Person', phone: '+923009998877', email: 'p@example.com' });

    const { body } = await insights('super_admin').expect(200);

    const text = JSON.stringify(body);
    for (const secret of ['Private Person', '+923009998877', 'p@example.com']) {
      expect(text).not.toContain(secret);
    }
  });

  it('roles: super_admin, admin and sales allowed; operations, accounts and customer 403', async () => {
    for (const role of ['super_admin', 'admin', 'sales'] as Role[]) {
      await insights(role).expect(200);
    }
    for (const role of ['operations', 'accounts', 'customer'] as Role[]) {
      const response = await insights(role).expect(403);
      expect(response.body.message).toBe('You do not have permission to do this');
    }
  });

  it('roles: signed out is 401', async () => {
    const response = await request(app.getHttpServer()).get(`${PATH}${NOVEMBER}`).expect(401);

    expect(response.body.message).toBe('Please sign in to continue');
  });

  it('a bad period is 400 with the field and message', async () => {
    const cases: Array<[string, string, string]> = [
      ['?from=2026-13-01&to=2026-12-01', 'from', 'Must be a date like 2026-11-30'],
      ['?from=2026-11-01', 'to', 'Send both from and to, or neither'],
      ['?from=2026-11-02&to=2026-11-01', 'from', 'from must be on or before to'],
      ['?from=2024-12-31&to=2026-12-01', 'to', 'The period can be at most 24 months'],
    ];

    for (const [query, field, message] of cases) {
      const response = await insights('super_admin', query).expect(400);
      expect(response.body).toEqual({
        statusCode: 400,
        message: 'Validation failed',
        errors: [{ field, message }],
      });
    }
  });
});
