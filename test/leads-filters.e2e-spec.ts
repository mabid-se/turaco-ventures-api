import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { createLead, createTrip } from './factories/public-content.factory.js';
import type { SignedInAgent } from './helpers/auth-session.js';
import { signInAs } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

type Prisma = ReturnType<typeof createTestPrismaClient>;

/** M2-13: lead number search, several values per filter, exclude mode, sorting. */
describe('Admin leads list filters and sorting (e2e)', () => {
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

    for (const role of ['super_admin', 'sales'] as Role[]) {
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
    await prisma.lead.deleteMany({});
  });

  function idOf(role: Role): string {
    const id = userIds.get(role);
    if (id === undefined) {
      throw new Error(`No user for ${role}`);
    }
    return id;
  }

  function list(query: Record<string, unknown>, role: Role = 'super_admin') {
    const agent = agents.get(role);
    if (agent === undefined) {
      throw new Error(`No signed-in agent for ${role}`);
    }
    return agent.get('/api/v1/admin/leads').query(query);
  }

  async function names(query: Record<string, unknown>, role: Role = 'super_admin') {
    const response = await list({ pageSize: 50, ...query }, role).expect(200);
    return (response.body.data as Array<{ name: string }>).map((row) => row.name).sort();
  }

  async function otherSales(): Promise<string> {
    const user = await prisma.user.create({
      data: {
        id: randomUUID(),
        name: 'Other Sales',
        email: `other-sales-${randomUUID()}@example.com`,
        role: 'sales',
        emailVerified: true,
      },
      select: { id: true },
    });
    return user.id;
  }

  it('AC-5 q finds a lead by its number in any written form', async () => {
    await createLead(prisma, { name: 'Fifty Eight', leadNumber: 'TV 2611.58' });
    await createLead(prisma, { name: 'Seven', leadNumber: 'TV 2611.7' });
    await createLead(prisma, { name: 'December', leadNumber: 'TV 2612.3' });

    for (const q of ['TV 2611.58', 'tv2611.58', 'Tv 2611.58', '2611.58']) {
      expect(await names({ q })).toEqual(['Fifty Eight']);
    }
    expect(await names({ q: '2611' })).toEqual(['Fifty Eight', 'Seven']);
    // Name search still works as before.
    expect(await names({ q: 'december' })).toEqual(['December']);
  });

  it('AC-6 several values per filter match any of them', async () => {
    const me = idOf('super_admin');
    const other = await otherSales();
    await createLead(prisma, {
      name: 'Web trip new',
      source: 'website',
      requestType: 'trip',
      status: 'new',
    });
    await createLead(prisma, {
      name: 'WhatsApp hotel quoted',
      source: 'whatsapp',
      requestType: 'hotel',
      status: 'quoted',
      assignedToId: me,
    });
    await createLead(prisma, {
      name: 'Call transport postponed',
      source: 'call',
      requestType: 'transport',
      status: 'postponed',
      assignedToId: other,
    });

    expect(await names({ source: ['website', 'whatsapp'] })).toEqual([
      'Web trip new',
      'WhatsApp hotel quoted',
    ]);
    expect(await names({ requestType: ['hotel', 'transport'] })).toEqual([
      'Call transport postponed',
      'WhatsApp hotel quoted',
    ]);
    expect(await names({ status: ['new', 'postponed'] })).toEqual([
      'Call transport postponed',
      'Web trip new',
    ]);
    expect(await names({ assignee: ['me', 'none'] })).toEqual([
      'Web trip new',
      'WhatsApp hotel quoted',
    ]);
    expect(await names({ assignee: [other, 'me'] })).toEqual([
      'Call transport postponed',
      'WhatsApp hotel quoted',
    ]);
    // One value still works, and filters combine with AND.
    expect(await names({ source: 'call' })).toEqual(['Call transport postponed']);
    expect(await names({ source: ['website', 'whatsapp'], status: 'quoted' })).toEqual([
      'WhatsApp hotel quoted',
    ]);
  });

  it('AC-6 sales still sees only their own leads with several values', async () => {
    const sales = idOf('sales');
    const other = await otherSales();
    await createLead(prisma, { name: 'Mine web', source: 'website', assignedToId: sales });
    await createLead(prisma, { name: 'Mine call', source: 'call', assignedToId: sales });
    await createLead(prisma, { name: 'Theirs web', source: 'website', assignedToId: other });
    await createLead(prisma, { name: 'Nobody web', source: 'website' });

    expect(await names({ source: ['website', 'call'] }, 'sales')).toEqual([
      'Mine call',
      'Mine web',
    ]);
    expect(await names({ assignee: ['none', other] }, 'sales')).toEqual([]);
    expect(await names({ source: 'call', sourceMode: 'exclude' }, 'sales')).toEqual(['Mine web']);
  });

  it('AC-7 exclude mode per filter, unassigned leads handled', async () => {
    const me = idOf('super_admin');
    const other = await otherSales();
    await createLead(prisma, {
      name: 'Web trip new',
      source: 'website',
      requestType: 'trip',
      status: 'new',
    });
    await createLead(prisma, {
      name: 'WhatsApp hotel quoted',
      source: 'whatsapp',
      requestType: 'hotel',
      status: 'quoted',
      assignedToId: me,
    });
    await createLead(prisma, {
      name: 'Call transport postponed',
      source: 'call',
      requestType: 'transport',
      status: 'postponed',
      assignedToId: other,
    });

    expect(await names({ source: ['website', 'whatsapp'], sourceMode: 'exclude' })).toEqual([
      'Call transport postponed',
    ]);
    expect(await names({ requestType: 'trip', requestTypeMode: 'exclude' })).toEqual([
      'Call transport postponed',
      'WhatsApp hotel quoted',
    ]);
    expect(await names({ status: ['new', 'quoted'], statusMode: 'exclude' })).toEqual([
      'Call transport postponed',
    ]);
    // Excluding a person keeps the unassigned leads.
    expect(await names({ assignee: other, assigneeMode: 'exclude' })).toEqual([
      'Web trip new',
      'WhatsApp hotel quoted',
    ]);
    // Excluding `none` leaves only assigned leads.
    expect(await names({ assignee: 'none', assigneeMode: 'exclude' })).toEqual([
      'Call transport postponed',
      'WhatsApp hotel quoted',
    ]);
    expect(await names({ assignee: ['none', 'me'], assigneeMode: 'exclude' })).toEqual([
      'Call transport postponed',
    ]);
    // `include` is the default, and a mode without values is ignored.
    expect(await names({ source: 'call', sourceMode: 'include' })).toEqual([
      'Call transport postponed',
    ]);
    expect(await names({ sourceMode: 'exclude' })).toHaveLength(3);
  });

  it('AC-8 sort by received on, name and travel dates, both orders', async () => {
    const day = (value: string) => new Date(`${value}T00:00:00.000Z`);
    await createLead(prisma, {
      name: 'Bilal',
      createdAt: new Date('2026-11-02T09:00:00.000Z'),
      travelStartDate: day('2026-12-10'),
      travelEndDate: day('2026-12-14'),
    });
    await createLead(prisma, {
      name: 'Ayesha',
      createdAt: new Date('2026-11-01T09:00:00.000Z'),
      travelStartDate: day('2026-12-20'),
    });
    await createLead(prisma, {
      name: 'Sara',
      createdAt: new Date('2026-11-03T09:00:00.000Z'),
    });
    await createLead(prisma, {
      name: 'Hamza',
      createdAt: new Date('2026-11-04T09:00:00.000Z'),
    });

    async function ordered(query: Record<string, unknown>) {
      const response = await list(query).expect(200);
      return (response.body.data as Array<{ name: string }>).map((row) => row.name);
    }

    expect(await ordered({})).toEqual(['Hamza', 'Sara', 'Bilal', 'Ayesha']);
    expect(await ordered({ sort: 'received_on', order: 'asc' })).toEqual([
      'Ayesha',
      'Bilal',
      'Sara',
      'Hamza',
    ]);
    expect(await ordered({ sort: 'name', order: 'asc' })).toEqual([
      'Ayesha',
      'Bilal',
      'Hamza',
      'Sara',
    ]);
    expect(await ordered({ sort: 'name', order: 'desc' })).toEqual([
      'Sara',
      'Hamza',
      'Bilal',
      'Ayesha',
    ]);
    // No travel dates last in both orders; ties newest received first.
    expect(await ordered({ sort: 'travel_dates', order: 'asc' })).toEqual([
      'Bilal',
      'Ayesha',
      'Hamza',
      'Sara',
    ]);
    expect(await ordered({ sort: 'travel_dates', order: 'desc' })).toEqual([
      'Ayesha',
      'Bilal',
      'Hamza',
      'Sara',
    ]);
    // Paging follows the sort.
    const second = await list({ sort: 'name', order: 'asc', page: 2, pageSize: 2 }).expect(200);
    expect((second.body.data as Array<{ name: string }>).map((row) => row.name)).toEqual([
      'Hamza',
      'Sara',
    ]);
    expect(second.body.meta).toEqual({ page: 2, pageSize: 2, total: 4 });
  });

  it('AC-9 unknown filter, sort, order and mode values are 400', async () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ source: ['website', 'telegram'] }, 'source'],
      [{ requestType: 'cruise' }, 'requestType'],
      [{ status: 'lost' }, 'status'],
      [{ sort: 'status' }, 'sort'],
      [{ sort: 'name', order: 'up' }, 'order'],
      [{ statusMode: 'without' }, 'statusMode'],
      [{ sourceMode: 'EXCLUDE' }, 'sourceMode'],
      [{ requestTypeMode: '' }, 'requestTypeMode'],
      [{ assigneeMode: 'not' }, 'assigneeMode'],
    ];

    for (const [query, field] of cases) {
      const response = await list(query).expect(400);
      expect(response.body.message).toBe('Validation failed');
      expect(response.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field })]),
      );
    }

    const assignee = await list({ assignee: ['me', 'someone'] }).expect(400);
    expect(assignee.body.errors).toEqual([
      { field: 'assignee', message: 'assignee must be me, none or a user id' },
    ]);
  });

  it('M4-14 AC-3 trip filter: trip ids and none', async () => {
    const hunza = await createTrip(prisma, { title: 'Hunza' });
    const swat = await createTrip(prisma, { title: 'Swat' });
    await createLead(prisma, { name: 'Hunza lead', tripId: hunza.id });
    await createLead(prisma, { name: 'Swat lead', tripId: swat.id });
    await createLead(prisma, { name: 'No trip lead' });

    expect(await names({ trip: hunza.id })).toEqual(['Hunza lead']);
    expect(await names({ trip: [hunza.id, 'none'] })).toEqual(['Hunza lead', 'No trip lead']);
    expect(await names({ trip: 'none' })).toEqual(['No trip lead']);
    // An unknown trip is not an error: nothing matches.
    expect(await names({ trip: randomUUID() })).toEqual([]);
  });

  it('M4-14 AC-4 exclude trips keeps no-trip leads unless none is named', async () => {
    const hunza = await createTrip(prisma, { title: 'Hunza' });
    const swat = await createTrip(prisma, { title: 'Swat' });
    const naran = await createTrip(prisma, { title: 'Naran' });
    await createLead(prisma, { name: 'Hunza lead', tripId: hunza.id });
    await createLead(prisma, { name: 'Swat lead', tripId: swat.id });
    await createLead(prisma, { name: 'Naran lead', tripId: naran.id });
    await createLead(prisma, { name: 'No trip lead' });

    const both = { trip: [hunza.id, swat.id], tripMode: 'exclude' };
    expect(await names(both)).toEqual(['Naran lead', 'No trip lead']);
    expect(await names({ ...both, trip: [hunza.id, swat.id, 'none'] })).toEqual(['Naran lead']);
  });

  it('M4-14 AC-5 exact city: trimmed, any case, none', async () => {
    await createLead(prisma, { name: 'Lahore', city: 'Lahore' });
    await createLead(prisma, { name: 'Lower lahore', city: ' lahore ' });
    await createLead(prisma, { name: 'Cantt', city: 'Lahore Cantt' });
    await createLead(prisma, { name: 'Karachi', city: 'Karachi' });
    await createLead(prisma, { name: 'No city' });
    await createLead(prisma, { name: 'Blank city', city: '   ' });

    expect(await names({ cityIs: 'Lahore' })).toEqual(['Lahore', 'Lower lahore']);
    expect(await names({ cityIs: ['LAHORE', 'karachi'] })).toEqual([
      'Karachi',
      'Lahore',
      'Lower lahore',
    ]);
    expect(await names({ cityIs: 'none' })).toEqual(['Blank city', 'No city']);
    // The old city filter still finds every city that contains the text.
    expect(await names({ city: 'lahore' })).toEqual(['Cantt', 'Lahore', 'Lower lahore']);
  });

  it('M4-14 AC-6 exclude cities keeps no-city leads unless none is named', async () => {
    await createLead(prisma, { name: 'Lahore', city: 'Lahore' });
    await createLead(prisma, { name: 'Karachi', city: ' karachi' });
    await createLead(prisma, { name: 'Multan', city: 'Multan' });
    await createLead(prisma, { name: 'No city' });

    const both = { cityIs: ['Lahore', 'Karachi'], cityIsMode: 'exclude' };
    expect(await names(both)).toEqual(['Multan', 'No city']);
    expect(await names({ ...both, cityIs: ['Lahore', 'Karachi', 'none'] })).toEqual(['Multan']);
  });

  it('M4-14 AC-8 bad trip or city values answer 400', async () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ trip: 'abc' }, 'trip'],
      [{ trip: [randomUUID(), 'everything'] }, 'trip'],
      [{ cityIs: 'x'.repeat(101) }, 'cityIs'],
      [{ tripMode: 'not' }, 'tripMode'],
      [{ cityIsMode: 'EXCLUDE' }, 'cityIsMode'],
    ];

    for (const [query, field] of cases) {
      const response = await list(query).expect(400);
      expect(response.body.message).toBe('Validation failed');
      expect(response.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field })]),
      );
    }
  });
});
