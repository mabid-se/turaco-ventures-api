import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import {
  createDeparture,
  createLead,
  createTrip,
  createTripDay,
  testNumber,
} from './factories/public-content.factory.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

type Prisma = ReturnType<typeof createTestPrismaClient>;
type Row = { id: string };

const PATH = '/api/v1/admin/trip-runs';
const ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];
const WRITERS: Role[] = ['super_admin', 'operations'];
const READERS: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts'];

describe('M6-01 trip runs (e2e)', () => {
  let app: INestApplication;
  let prisma: Prisma;
  const agents = new Map<Role, SignedInAgent>();
  const ids = new Map<Role, string>();

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    for (const role of ROLES) {
      const signed = await signInAs(app, role, {
        name: role === 'customer' ? 'Ayesha Khan' : undefined,
      });
      agents.set(role, signed);
      const session = await signed.get('/api/auth/get-session').expect(200);
      ids.set(role, session.body.user.id as string);
    }
  });

  afterAll(async () => {
    if (app !== undefined) {
      await app.close();
    }
    await prisma.$disconnect();
  });

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) {
      throw new Error(`No signed-in agent for ${role}`);
    }
    return found;
  }

  function scratch(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      title: 'Skardu family trip',
      startDate: '2027-01-10',
      endDate: '2027-01-14',
      customerName: 'Bilal Ahmed',
      peopleCount: 4,
      ...overrides,
    };
  }

  async function createRun(body: Record<string, unknown> = scratch()): Promise<string> {
    const response = await agent('operations').post(PATH).send(body).expect(201);
    return response.body.id as string;
  }

  /** A saved quotation for Ayesha's lead with one trip line (2 adults, 1 child). */
  async function quotation(
    status: 'draft' | 'sent' | 'accepted',
    tripId: string | null,
  ): Promise<{ id: string; number: string }> {
    const lead = await createLead(prisma, { name: 'Ayesha Khan', userId: ids.get('customer') });
    const number = `QT-2026-${randomUUID().slice(0, 8)}`;
    const items =
      tripId === null
        ? []
        : [
            {
              position: 1,
              kind: 'trip' as const,
              description: 'Hunza Valley',
              quantity: 1,
              unitPrice: 90_000,
              lineTotal: 90_000,
              tripId,
              adults: 2,
              children: 1,
            },
          ];
    return prisma.quotation.create({
      data: {
        number,
        leadId: lead.id,
        userId: ids.get('customer'),
        createdById: ids.get('admin') as string,
        type: 'trip',
        status,
        travelStartDate: new Date('2027-02-01T00:00:00.000Z'),
        validUntil: new Date('2027-01-01T00:00:00.000Z'),
        subtotal: 90_000,
        total: 90_000,
        items: { create: items },
      },
      select: { id: true, number: true },
    });
  }

  async function nightBeforeDeparture(status: 'scheduled' | 'cancelled' = 'scheduled') {
    const trip = await createTrip(prisma, { title: 'Naran by bus', durationDays: 3 });
    for (const dayNumber of [0, 1, 2, 3]) {
      await createTripDay(prisma, trip.id, { dayNumber });
    }
    const departure = await createDeparture(prisma, trip.id, {
      startDate: new Date('2027-01-09T00:00:00.000Z'),
      seatsTaken: 12,
      status,
    });
    return { trip, departure };
  }

  it('AC-1 creates a planned run from scratch', async () => {
    const response = await agent('operations').post(PATH).send(scratch()).expect(201);

    expect(response.body).toMatchObject({
      ...scratch(),
      status: 'planned',
      notes: null,
      trip: null,
      departure: null,
      quotation: null,
      customer: null,
      createdBy: { id: ids.get('operations') },
    });
    expect(typeof response.body.createdAt).toBe('string');
  });

  it('AC-2 fills a run from an accepted quotation', async () => {
    const trip = await createTrip(prisma, { title: 'Hunza Valley', durationDays: 3 });
    const accepted = await quotation('accepted', trip.id);

    const response = await agent('operations')
      .post(PATH)
      .send({ quotationId: accepted.id })
      .expect(201);

    expect(response.body).toMatchObject({
      title: 'Hunza Valley',
      startDate: '2027-02-01',
      endDate: '2027-02-03',
      customerName: 'Ayesha Khan',
      peopleCount: 3,
      trip: { id: trip.id, title: 'Hunza Valley' },
      quotation: { id: accepted.id, number: accepted.number },
      customer: { id: ids.get('customer'), name: 'Ayesha Khan' },
      departure: null,
    });

    const other = await quotation('accepted', trip.id);
    const sent = await agent('super_admin')
      .post(PATH)
      .send({ quotationId: other.id, title: 'Hunza (Khan family)', peopleCount: 5 })
      .expect(201);
    expect(sent.body).toMatchObject({ title: 'Hunza (Khan family)', peopleCount: 5 });
  });

  it('AC-3 fills a run from a departure', async () => {
    const { trip, departure } = await nightBeforeDeparture();

    const response = await agent('operations')
      .post(PATH)
      .send({ departureId: departure.id, customerName: 'Naran group, January' })
      .expect(201);

    expect(response.body).toMatchObject({
      title: 'Naran by bus',
      startDate: '2027-01-09',
      endDate: '2027-01-12',
      customerName: 'Naran group, January',
      peopleCount: 12,
      trip: { id: trip.id, title: 'Naran by bus' },
      departure: { id: departure.id, startDate: '2027-01-09' },
      quotation: null,
    });
  });

  it('AC-5 refuses wrong sources and double runs', async () => {
    const trip = await createTrip(prisma);
    const draft = await quotation('draft', trip.id);
    const draftAnswer = await agent('operations').post(PATH).send({ quotationId: draft.id });
    expect(draftAnswer.status).toBe(409);
    expect(draftAnswer.body.message).toBe('Only an accepted quotation can start a trip run');

    const accepted = await quotation('accepted', trip.id);
    await createRun({ quotationId: accepted.id });
    const twice = await agent('operations').post(PATH).send({ quotationId: accepted.id });
    expect(twice.status).toBe(409);
    expect(twice.body.message).toBe('This quotation already has a trip run');

    const { departure } = await nightBeforeDeparture();
    await createRun({ departureId: departure.id, customerName: 'Naran group' });
    const again = await agent('operations')
      .post(PATH)
      .send({ departureId: departure.id, customerName: 'Naran group 2' });
    expect(again.status).toBe(409);
    expect(again.body.message).toBe('This departure already has a trip run');

    const cancelled = await nightBeforeDeparture('cancelled');
    const off = await agent('operations')
      .post(PATH)
      .send({ departureId: cancelled.departure.id, customerName: 'Naran group' });
    expect(off.status).toBe(409);
    expect(off.body.message).toBe('This departure is cancelled');

    const both = await agent('operations')
      .post(PATH)
      .send({ quotationId: accepted.id, departureId: departure.id, customerName: 'Both' });
    expect(both.status).toBe(400);

    const missingQuotation = await agent('operations')
      .post(PATH)
      .send({ quotationId: randomUUID() });
    expect(missingQuotation.status).toBe(404);
    expect(missingQuotation.body.message).toBe('Quotation not found');
    const missingDeparture = await agent('operations')
      .post(PATH)
      .send({ departureId: randomUUID(), customerName: 'Nobody' });
    expect(missingDeparture.status).toBe(404);
    expect(missingDeparture.body.message).toBe('Departure not found');
  });

  it('AC-5 two clicks at once make one run from a quotation', async () => {
    const trip = await createTrip(prisma);
    const accepted = await quotation('accepted', trip.id);

    const answers = await Promise.all([
      agent('operations').post(PATH).send({ quotationId: accepted.id }),
      agent('super_admin').post(PATH).send({ quotationId: accepted.id }),
    ]);

    expect(answers.map((answer) => answer.status).sort()).toEqual([201, 409]);
    expect(await prisma.tripRun.count({ where: { quotationId: accepted.id } })).toBe(1);
  });

  it('AC-1 missing fields and a reversed date range answer 400', async () => {
    const noTitle = await agent('operations')
      .post(PATH)
      .send(scratch({ title: undefined }));
    expect(noTitle.status).toBe(400);
    expect(noTitle.body.errors).toEqual([{ field: 'title', message: 'title is required' }]);

    const reversed = await agent('operations')
      .post(PATH)
      .send(scratch({ endDate: '2027-01-01' }));
    expect(reversed.status).toBe(400);
    expect(reversed.body.errors).toEqual([
      { field: 'endDate', message: 'The end date must be on or after the start date' },
    ]);

    const tooMany = await agent('operations')
      .post(PATH)
      .send(scratch({ peopleCount: 501 }));
    expect(tooMany.status).toBe(400);
  });

  it('AC-6 status, q and date filters', async () => {
    const tag = randomUUID().slice(0, 6);
    const early = await createRun(
      scratch({ title: `Filter ${tag} early`, startDate: '2030-03-01', endDate: '2030-03-03' }),
    );
    const late = await createRun(
      scratch({ title: `Filter ${tag} late`, startDate: '2030-06-01', endDate: '2030-06-05' }),
    );
    const cancelled = await createRun(
      scratch({
        customerName: `Filter ${tag} family`,
        startDate: '2030-04-01',
        endDate: '2030-04-02',
      }),
    );
    await agent('operations')
      .patch(`${PATH}/${cancelled}`)
      .send({ status: 'cancelled' })
      .expect(200);

    const all = await agent('accounts').get(`${PATH}?q=${tag}`).expect(200);
    expect((all.body.data as Row[]).map((row) => row.id)).toEqual([late, cancelled, early]);
    expect(all.body.meta).toMatchObject({ page: 1, pageSize: 20, total: 3 });

    const onlyCancelled = await agent('admin').get(`${PATH}?q=${tag}&status=cancelled`).expect(200);
    expect((onlyCancelled.body.data as Row[]).map((row) => row.id)).toEqual([cancelled]);

    const notCancelled = await agent('admin')
      .get(`${PATH}?q=${tag}&status=cancelled&statusMode=exclude`)
      .expect(200);
    expect((notCancelled.body.data as Row[]).map((row) => row.id)).toEqual([late, early]);

    const range = await agent('sales')
      .get(`${PATH}?q=${tag}&from=2030-03-15&to=2030-05-31`)
      .expect(200);
    expect((range.body.data as Row[]).map((row) => row.id)).toEqual([cancelled]);

    await agent('admin').get(`${PATH}?status=finished`).expect(400);
    await agent('admin').get(`${PATH}?from=March`).expect(400);
  });

  it('AC-7 updates fields; bad status change 409', async () => {
    const id = await createRun();

    const edited = await agent('operations')
      .patch(`${PATH}/${id}`)
      .send({
        title: 'Skardu (Ahmed family)',
        peopleCount: 6,
        endDate: '2027-01-15',
        notes: 'Jeep',
      })
      .expect(200);
    expect(edited.body).toMatchObject({
      title: 'Skardu (Ahmed family)',
      peopleCount: 6,
      endDate: '2027-01-15',
      notes: 'Jeep',
      status: 'planned',
    });

    const reversed = await agent('operations')
      .patch(`${PATH}/${id}`)
      .send({ endDate: '2027-01-01' });
    expect(reversed.status).toBe(400);

    await agent('operations').patch(`${PATH}/${id}`).send({ status: 'ongoing' }).expect(200);
    await agent('super_admin').patch(`${PATH}/${id}`).send({ status: 'completed' }).expect(200);
    const back = await agent('operations').patch(`${PATH}/${id}`).send({ status: 'ongoing' });
    expect(back.status).toBe(409);
    expect(back.body.message).toBe('A trip run that is completed cannot become ongoing');

    await agent('operations').patch(`${PATH}/${id}`).send({}).expect(400);
    await agent('operations')
      .patch(`${PATH}/${randomUUID()}`)
      .send({ title: 'Nope run' })
      .expect(404);
  });

  it('AC-8 archive hides the run', async () => {
    const trip = await createTrip(prisma);
    const accepted = await quotation('accepted', trip.id);
    const id = await createRun({ quotationId: accepted.id });

    await agent('operations').delete(`${PATH}/${id}`).expect(204);

    const detail = await agent('operations').get(`${PATH}/${id}`).expect(404);
    expect(detail.body.message).toBe('Trip run not found');
    const list = await agent('operations').get(`${PATH}?pageSize=50`).expect(200);
    expect((list.body.data as Row[]).map((row) => row.id)).not.toContain(id);
    const saved = await prisma.tripRun.findUnique({ where: { id } });
    expect(saved?.deletedAt).toBeInstanceOf(Date);
    await agent('operations').delete(`${PATH}/${id}`).expect(404);

    // Only an active run blocks the quotation, so a new one can start.
    await createRun({ quotationId: accepted.id });
  });

  it('M6-01b AC-6 operations creator is assigned', async () => {
    const byBilal = await agent('operations').post(PATH).send(scratch()).expect(201);
    expect(byBilal.body.staff).toEqual([
      { id: ids.get('operations'), name: 'operations test user', image: null, active: true },
    ]);
    const bySuperAdmin = await agent('super_admin').post(PATH).send(scratch()).expect(201);
    expect(bySuperAdmin.body.staff).toEqual([]);
  });

  it('M6-01b AC-8 staff filter with me, none and ids', async () => {
    const omar = await signInAs(app, 'operations', { name: 'Omar Farooq' });
    const omarId = (await omar.get('/api/auth/get-session').expect(200)).body.user.id as string;
    const bilalId = ids.get('operations') as string;
    const run = async (title: string, staff: string[]): Promise<string> => {
      const row = await prisma.tripRun.create({
        data: {
          number: testNumber('TR'),
          title,
          startDate: new Date('2027-03-01T00:00:00.000Z'),
          endDate: new Date('2027-03-03T00:00:00.000Z'),
          customerName: 'Filter family',
          peopleCount: 2,
          createdById: ids.get('super_admin') as string,
          staff: { create: staff.map((userId) => ({ userId, addedById: userId })) },
        },
      });
      return row.id;
    };
    const mine = await run('Staffcheck Bilal', [bilalId]);
    const omars = await run('Staffcheck Omar', [omarId]);
    const nobody = await run('Staffcheck nobody', []);
    const both = await run('Staffcheck both', [bilalId, omarId]);

    async function titlesFor(query: string): Promise<string[]> {
      const res = await agent('operations').get(`${PATH}?q=Staffcheck&${query}`).expect(200);
      return res.body.data.map((row: { id: string }) => row.id).sort();
    }
    expect(await titlesFor('staff=me')).toEqual([mine, both].sort());
    expect(await titlesFor('staff=none')).toEqual([nobody]);
    expect(await titlesFor(`staff=${omarId}`)).toEqual([omars, both].sort());
    expect(await titlesFor('staff=me&staff=none')).toEqual([mine, nobody, both].sort());
    expect(await titlesFor('staff=me&staffMode=exclude')).toEqual([omars, nobody].sort());
    expect(await titlesFor('staff=none&staffMode=exclude')).toEqual([mine, omars, both].sort());
    // A removed person no longer matches.
    await prisma.tripRunStaff.updateMany({
      where: { tripRunId: mine },
      data: { deletedAt: new Date() },
    });
    expect(await titlesFor('staff=me')).toEqual([both]);
    await agent('operations').get(`${PATH}?staff=someone`).expect(400);
  });

  it('roles: each role allowed or forbidden', async () => {
    const id = await createRun();

    for (const role of ROLES) {
      const reads = READERS.includes(role) ? 200 : 403;
      const writes = WRITERS.includes(role);
      await agent(role).get(PATH).expect(reads);
      await agent(role).get(`${PATH}/${id}`).expect(reads);
      await agent(role)
        .post(PATH)
        .send(scratch())
        .expect(writes ? 201 : 403);
      await agent(role)
        .patch(`${PATH}/${id}`)
        .send({ notes: `By ${role}` })
        .expect(writes ? 200 : 403);
    }
    for (const role of ROLES) {
      const target = await createRun();
      await agent(role)
        .delete(`${PATH}/${target}`)
        .expect(WRITERS.includes(role) ? 204 : 403);
    }

    const guest = request(app.getHttpServer());
    await guest.get(PATH).expect(401);
    await guest.post(PATH).send(scratch()).expect(401);
    await guest.get(`${PATH}/${id}`).expect(401);
    await guest.patch(`${PATH}/${id}`).send({ notes: 'x' }).expect(401);
    await guest.delete(`${PATH}/${id}`).expect(401);
    await agent('operations').get(`${PATH}/not-a-uuid`).expect(404);
  });
});
