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
  createTrip,
  createTripDay,
  createTripDayStop,
  createTripInclusion,
} from './factories/public-content.factory.js';
import type { SignedInAgent } from './helpers/auth-session.js';
import { signInAs } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

const ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];
const SEATS_MESSAGE = 'Seats taken cannot be more than seats total';
const PAST_DATE_MESSAGE = 'Choose today or a later date';
const SAME_DATE_MESSAGE = 'This trip already has a departure on this date';

type ErrorBody = { message?: string; errors?: Array<{ field: string; message: string }> };

function issues(body: ErrorBody): Array<{ field: string; message: string }> {
  return body.errors ?? [];
}

function day(title: string, extra: Record<string, unknown> = {}) {
  return { title, details: `${title} details`, ...extra };
}

describe('Admin trip itinerary, inclusions and departures (e2e)', () => {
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
  });

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) throw new Error(`No signed-in agent for ${role}`);
    return found;
  }

  const detail = (id: string, role: Role = 'sales') => agent(role).get(`/api/v1/admin/trips/${id}`);
  const putDays = (id: string, days: unknown[], role: Role = 'operations') =>
    agent(role).put(`/api/v1/admin/trips/${id}/days`).send({ days });
  const putInclusions = (id: string, inclusions: unknown[], role: Role = 'operations') =>
    agent(role).put(`/api/v1/admin/trips/${id}/inclusions`).send({ inclusions });
  const addDeparture = (id: string, body: Record<string, unknown>, role: Role = 'operations') =>
    agent(role).post(`/api/v1/admin/trips/${id}/departures`).send(body);
  const patchDeparture = (id: string, body: Record<string, unknown>, role: Role = 'operations') =>
    agent(role).patch(`/api/v1/admin/departures/${id}`).send(body);
  const publicDetail = (slug: string) =>
    request(app.getHttpServer()).get(`/api/v1/public/trips/${slug}`);
  const publicCard = async (slug: string) => {
    const response = await request(app.getHttpServer()).get('/api/v1/public/trips').expect(200);
    return response.body.data.find((row: { slug: string }) => row.slug === slug);
  };

  it('AC-1 the detail returns days with stops, inclusions and every active departure', async () => {
    const trip = await createTrip(prisma, { durationDays: 2 });
    const second = await createTripDay(prisma, trip.id, { dayNumber: 2, title: 'Lake day' });
    const first = await createTripDay(prisma, trip.id, { dayNumber: 1, title: 'Arrive' });
    await createTripDayStop(prisma, first.id, { time: '18:00', label: 'Check-in', sortOrder: 1 });
    await createTripDayStop(prisma, first.id, { time: '07:30', label: 'Pickup', sortOrder: 0 });
    await createTripInclusion(prisma, trip.id, { text: 'Lunch', kind: 'excluded', sortOrder: 1 });
    await createTripInclusion(prisma, trip.id, { text: 'Transport', sortOrder: 0 });
    const later = await createDeparture(prisma, trip.id, {
      startDate: new Date('2027-05-01T00:00:00.000Z'),
      status: 'cancelled',
    });
    const past = await createDeparture(prisma, trip.id, {
      startDate: new Date('2020-01-10T00:00:00.000Z'),
      status: 'completed',
      seatsTaken: 18,
      priceOverride: 40_000,
    });
    await createDeparture(prisma, trip.id, {
      startDate: new Date('2027-06-01T00:00:00.000Z'),
    }).then((row) =>
      prisma.departure.update({ where: { id: row.id }, data: { deletedAt: new Date() } }),
    );

    const { body } = await detail(trip.id).expect(200);
    expect(body.days.map((row: { dayNumber: number }) => row.dayNumber)).toEqual([1, 2]);
    expect(body.days[0]).toEqual({
      id: first.id,
      dayNumber: 1,
      title: 'Arrive',
      details: first.details,
      meals: [],
      overnightPlace: null,
      travelTime: null,
      stops: [
        expect.objectContaining({ time: '07:30', label: 'Pickup', sortOrder: 0 }),
        expect.objectContaining({ time: '18:00', label: 'Check-in', sortOrder: 1 }),
      ],
    });
    expect(body.days[1].id).toBe(second.id);
    expect(body.inclusions).toEqual([
      expect.objectContaining({ kind: 'included', text: 'Transport', sortOrder: 0 }),
      expect.objectContaining({ kind: 'excluded', text: 'Lunch', sortOrder: 1 }),
    ]);
    expect(body.departures).toEqual([
      {
        id: past.id,
        tripId: trip.id,
        tripSlug: trip.slug,
        startDate: '2020-01-10',
        seatsTotal: 20,
        seatsTaken: 18,
        priceOverride: 40_000,
        status: 'completed',
        updatedAt: past.updatedAt.toISOString(),
      },
      expect.objectContaining({ id: later.id, startDate: '2027-05-01', status: 'cancelled' }),
    ]);
  });

  it('AC-2 AC-3 AC-4 replaces and clears the days; refuses a wrong count or a bad time', async () => {
    const trip = await createTrip(prisma, { durationDays: 2 });
    await createTripDay(prisma, trip.id, { dayNumber: 1, title: 'Old day' });

    const replaced = await putDays(trip.id, [
      day(' Arrive ', {
        meals: ['dinner'],
        travelTime: ' About 7 hours ',
        stops: [
          { time: '18:00', label: ' Hotel check-in ' },
          { time: '07:30', label: 'Pickup in Islamabad' },
        ],
      }),
      day('Lake day', { overnightPlace: 'Naran' }),
    ]).expect(200);
    expect(replaced.body.data).toEqual([
      expect.objectContaining({
        dayNumber: 1,
        title: 'Arrive',
        meals: ['dinner'],
        travelTime: 'About 7 hours',
        stops: [
          expect.objectContaining({ time: '18:00', label: 'Hotel check-in', sortOrder: 0 }),
          expect.objectContaining({ time: '07:30', label: 'Pickup in Islamabad', sortOrder: 1 }),
        ],
      }),
      expect.objectContaining({ dayNumber: 2, title: 'Lake day', overnightPlace: 'Naran' }),
    ]);
    expect((await detail(trip.id).expect(200)).body.days).toEqual(replaced.body.data);

    const before = await prisma.tripDay.findMany({ where: { tripId: trip.id } });
    const wrongCount = await putDays(trip.id, [day('Only one')]).expect(400);
    expect(issues(wrongCount.body)).toEqual([
      { field: 'days', message: "Add one day for each of the trip's 2 days" },
    ]);
    const badTime = await putDays(trip.id, [
      day('A', { stops: [{ time: '24:00', label: 'Too late' }] }),
      day('B'),
    ]).expect(400);
    expect(issues(badTime.body)).toEqual([
      { field: 'days.0.stops.0.time', message: 'Use a time like 09:30' },
    ]);
    await putDays(trip.id, [day('A', { meals: ['lunch', 'lunch'] }), day('B')]).expect(400);
    expect(await prisma.tripDay.findMany({ where: { tripId: trip.id } })).toEqual(before);

    await putDays(trip.id, []).expect(200, { data: [], startsNightBefore: false });
    expect(await prisma.tripDayStop.count()).toBe(0);
    await putDays(randomUUID(), []).expect(404);
  });

  it('M3-10 AC-4 AC-5 AC-6 AC-7 days save from Day 0 and read back for staff and the public', async () => {
    const trip = await createTrip(prisma, { durationDays: 3, slug: 'naran-night-bus' });
    const nightBus = (startsNightBefore: unknown, count: number) =>
      agent('operations')
        .put(`/api/v1/admin/trips/${trip.id}/days`)
        .send({
          startsNightBefore,
          days: ['Night bus', 'Naran', 'Lake', 'Home'].slice(0, count).map((t) => day(t)),
        });

    const saved = await nightBus(true, 4).expect(200);
    expect(saved.body.startsNightBefore).toBe(true);
    expect(saved.body.data.map((row: { dayNumber: number }) => row.dayNumber)).toEqual([
      0, 1, 2, 3,
    ]);
    const staff = (await detail(trip.id).expect(200)).body;
    expect(staff.startsNightBefore).toBe(true);
    expect(staff.days.map((row: { title: string }) => row.title)).toEqual([
      'Night bus',
      'Naran',
      'Lake',
      'Home',
    ]);
    const page = (await publicDetail('naran-night-bus').expect(200)).body.data;
    expect(page.itineraryDays.map((row: { dayNumber: number }) => row.dayNumber)).toEqual([
      0, 1, 2, 3,
    ]);

    const short = await nightBus(true, 3).expect(400);
    expect(issues(short.body)).toEqual([
      { field: 'days', message: "Add Day 0 and one day for each of the trip's 3 days" },
    ]);
    const notBoolean = await nightBus('yes', 4).expect(400);
    expect(issues(notBoolean.body)).toEqual([
      { field: 'startsNightBefore', message: 'startsNightBefore must be true or false' },
    ]);
    expect((await detail(trip.id).expect(200)).body.days).toHaveLength(4);

    const plain = await nightBus(false, 3).expect(200);
    expect(plain.body.startsNightBefore).toBe(false);
    expect(plain.body.data.map((row: { dayNumber: number }) => row.dayNumber)).toEqual([1, 2, 3]);
    expect((await putDays(trip.id, []).expect(200)).body.startsNightBefore).toBe(false);
  });

  it('AC-5 replaces and clears the inclusions; refuses a repeated line', async () => {
    const trip = await createTrip(prisma);
    await createTripInclusion(prisma, trip.id, { text: 'Old line' });

    const replaced = await putInclusions(trip.id, [
      { kind: 'included', text: ' Transport ' },
      { kind: 'excluded', text: 'Lunch' },
      { kind: 'included', text: 'Lunch' },
    ]).expect(200);
    expect(replaced.body.data).toEqual([
      { id: expect.any(String), kind: 'included', text: 'Transport', sortOrder: 0 },
      { id: expect.any(String), kind: 'excluded', text: 'Lunch', sortOrder: 1 },
      { id: expect.any(String), kind: 'included', text: 'Lunch', sortOrder: 2 },
    ]);

    const repeat = await putInclusions(trip.id, [
      { kind: 'included', text: 'Hotel stay' },
      { kind: 'included', text: 'hotel STAY' },
    ]).expect(400);
    expect(issues(repeat.body)).toEqual([{ field: 'inclusions', message: 'List each line once' }]);
    await putInclusions(trip.id, [{ kind: 'maybe', text: 'Tea' }]).expect(400);
    expect(await prisma.tripInclusion.count({ where: { tripId: trip.id } })).toBe(3);

    await putInclusions(trip.id, []).expect(200, { data: [] });
    await putInclusions(randomUUID(), []).expect(404);
  });

  it('AC-6 AC-7 adds a departure; refuses a past date, the same date and a flexible trip', async () => {
    const trip = await createTrip(prisma);
    const created = await addDeparture(trip.id, { startDate: '2027-04-10', seatsTotal: 25 }).expect(
      201,
    );
    expect(created.body).toEqual({
      id: expect.any(String),
      tripId: trip.id,
      tripSlug: trip.slug,
      startDate: '2027-04-10',
      seatsTotal: 25,
      seatsTaken: 0,
      priceOverride: null,
      status: 'scheduled',
      updatedAt: expect.any(String),
    });
    const priced = await addDeparture(trip.id, {
      startDate: '2027-04-17',
      seatsTotal: 25,
      seatsTaken: 5,
      priceOverride: 42_000,
    }).expect(201);
    expect(priced.body).toMatchObject({ seatsTaken: 5, priceOverride: 42_000 });

    const past = await addDeparture(trip.id, { startDate: '2020-01-01', seatsTotal: 10 }).expect(
      400,
    );
    expect(issues(past.body)).toEqual([{ field: 'startDate', message: PAST_DATE_MESSAGE }]);
    const same = await addDeparture(trip.id, { startDate: '2027-04-10', seatsTotal: 10 }).expect(
      409,
    );
    expect(same.body.message).toBe(SAME_DATE_MESSAGE);
    await patchDeparture(created.body.id, { status: 'cancelled' }).expect(200);
    await addDeparture(trip.id, { startDate: '2027-04-10', seatsTotal: 10 }).expect(201);
    await addDeparture(trip.id, { startDate: '2027-02-30', seatsTotal: 10 }).expect(400);
    await addDeparture(trip.id, { startDate: '2027-04-20' }).expect(400);

    const flexible = await createTrip(prisma, { type: 'flexible' });
    const refused = await addDeparture(flexible.id, { startDate: '2027-04-10', seatsTotal: 10 });
    expect(refused.status).toBe(400);
    expect(refused.body.message).toBe('A flexible trip has no fixed departures');
    const archived = await createTrip(prisma, { deletedAt: new Date() });
    await addDeparture(archived.id, { startDate: '2027-04-10', seatsTotal: 10 }).expect(404);
    expect(await prisma.departure.count()).toBe(3);
  });

  it('AC-8 AC-9 updates a subset; never lets seats taken pass seats total', async () => {
    const trip = await createTrip(prisma);
    const departure = await createDeparture(prisma, trip.id, { seatsTotal: 20, seatsTaken: 15 });
    await createDeparture(prisma, trip.id, { startDate: new Date('2027-08-01T00:00:00.000Z') });

    const updated = await patchDeparture(departure.id, {
      seatsTaken: 18,
      priceOverride: 39_000,
    }).expect(200);
    expect(updated.body).toMatchObject({ seatsTotal: 20, seatsTaken: 18, priceOverride: 39_000 });
    const moved = await patchDeparture(departure.id, {
      startDate: '2027-07-01',
      priceOverride: null,
      status: 'completed',
    }).expect(200);
    expect(moved.body).toMatchObject({
      startDate: '2027-07-01',
      priceOverride: null,
      status: 'completed',
    });

    for (const body of [{ seatsTotal: 17 }, { seatsTaken: 21 }]) {
      const response = await patchDeparture(departure.id, body).expect(400);
      expect(issues(response.body)).toEqual([{ field: 'seatsTaken', message: SEATS_MESSAGE }]);
    }
    const tooMany = await addDeparture(trip.id, {
      startDate: '2027-09-01',
      seatsTotal: 10,
      seatsTaken: 11,
    }).expect(400);
    expect(issues(tooMany.body)).toEqual([{ field: 'seatsTaken', message: SEATS_MESSAGE }]);

    const clash = await patchDeparture(departure.id, { startDate: '2027-08-01' }).expect(409);
    expect(clash.body.message).toBe(SAME_DATE_MESSAGE);
    const pastMove = await patchDeparture(departure.id, { startDate: '2020-01-01' }).expect(400);
    expect(issues(pastMove.body)).toEqual([{ field: 'startDate', message: PAST_DATE_MESSAGE }]);
    const empty = await patchDeparture(departure.id, {}).expect(400);
    expect(empty.body.message).toBe('Send at least one field to change');
    await patchDeparture(departure.id, { status: 'full' }).expect(400);
    await patchDeparture(departure.id, { seatsTotal: null }).expect(400);
    const saved = await prisma.departure.findUniqueOrThrow({ where: { id: departure.id } });
    expect(saved).toMatchObject({ seatsTotal: 20, seatsTaken: 18, status: 'completed' });

    await patchDeparture(randomUUID(), { seatsTaken: 1 }).expect(404);
    await prisma.trip.update({ where: { id: trip.id }, data: { deletedAt: new Date() } });
    const gone = await patchDeparture(departure.id, { seatsTaken: 1 }).expect(404);
    expect(gone.body.message).toBe('Departure not found');
    await patchDeparture('not-a-uuid', { seatsTaken: 1 }).expect(400);
  });

  it('AC-10 the public detail and card follow the writes', async () => {
    const trip = await createTrip(prisma, { durationDays: 1, slug: 'public-follow' });
    await putDays(trip.id, [
      day('Only day', { stops: [{ time: '08:15', label: 'Start' }] }),
    ]).expect(200);
    await putInclusions(trip.id, [{ kind: 'included', text: 'Tea' }]).expect(200);
    const first = await addDeparture(trip.id, { startDate: '2027-03-01', seatsTotal: 12 }).expect(
      201,
    );
    await addDeparture(trip.id, { startDate: '2027-04-01', seatsTotal: 12 }).expect(201);

    const page = (await publicDetail('public-follow').expect(200)).body.data;
    expect(page.itineraryDays[0]).toMatchObject({ title: 'Only day' });
    expect(page.itineraryDays[0].stops).toEqual([expect.objectContaining({ time: '08:15' })]);
    expect(page.inclusions).toEqual([expect.objectContaining({ text: 'Tea' })]);
    expect(page.departures.map((row: { startDate: string }) => row.startDate)).toEqual([
      '2027-03-01',
      '2027-04-01',
    ]);
    expect((await publicCard('public-follow')).nextDeparture.startDate).toBe('2027-03-01');

    await patchDeparture(first.body.id, { status: 'cancelled' }).expect(200);
    const after = (await publicDetail('public-follow').expect(200)).body.data;
    expect(after.departures).toHaveLength(1);
    expect((await publicCard('public-follow')).nextDeparture.startDate).toBe('2027-04-01');
  });

  it('AC-11 lets each role use exactly the routes the matrix allows; 401 when signed out', async () => {
    const trip = await createTrip(prisma, { durationDays: 1 });
    const departure = await createDeparture(prisma, trip.id);
    for (const [index, role] of ROLES.entries()) {
      // M4-12: admins manage content too.
      const canWrite = role === 'super_admin' || role === 'admin' || role === 'operations';
      const write = canWrite ? 200 : 403;
      await detail(trip.id, role).expect(role === 'customer' ? 403 : 200);
      await putDays(trip.id, [day('Day')], role).expect(write);
      await putInclusions(trip.id, [], role).expect(write);
      const startDate = `2027-10-${String(index + 10)}`;
      await addDeparture(trip.id, { startDate, seatsTotal: 5 }, role).expect(canWrite ? 201 : 403);
      await patchDeparture(departure.id, { seatsTaken: 1 }, role).expect(write);
    }

    const server = () => request(app.getHttpServer());
    for (const call of [
      () => server().put(`/api/v1/admin/trips/${trip.id}/days`).send({ days: [] }),
      () => server().put(`/api/v1/admin/trips/${trip.id}/inclusions`).send({ inclusions: [] }),
      () => server().post(`/api/v1/admin/trips/${trip.id}/departures`).send({}),
      () => server().patch(`/api/v1/admin/departures/${departure.id}`).send({}),
    ])
      await call().expect(401);
  });

  it('AC-11 logs ids and counts, never text or prices', async () => {
    const trip = await createTrip(prisma, { durationDays: 1 });
    const lines: string[] = [];
    const spy = vi.spyOn(Logger.prototype, 'log').mockImplementation((message: unknown) => {
      lines.push(String(message));
    });
    try {
      await putDays(trip.id, [
        day('Secret day', { stops: [{ time: '09:00', label: 'Secret stop' }] }),
      ]).expect(200);
      await putInclusions(trip.id, [{ kind: 'excluded', text: 'Secret line' }]).expect(200);
      const created = await addDeparture(trip.id, {
        startDate: '2027-11-01',
        seatsTotal: 9,
        priceOverride: 87_654,
      }).expect(201);
      await patchDeparture(created.body.id, { priceOverride: 76_543, status: 'cancelled' }).expect(
        200,
      );
    } finally {
      spy.mockRestore();
    }
    const ours = lines.filter((line) => /^(Trip days|Trip inclusions|Departure) /.test(line));
    expect(ours).toHaveLength(4);
    expect(ours[0]).toContain('days=1 stops=1');
    expect(ours[1]).toContain('included=0 excluded=1');
    expect(ours[3]).toContain('fields=priceOverride,status');
    const joined = ours.join('\n');
    for (const secret of ['Secret day', 'Secret stop', 'Secret line', '87654', '76543'])
      expect(joined).not.toContain(secret);
  });
});
