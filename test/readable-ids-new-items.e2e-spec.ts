import { pakistanYear } from '../src/common/numbering/yearly-number.logic.js';
import {
  createDestination,
  createHotel,
  createLead,
  createLeadItem,
  createTrip,
  createVehicle,
  linkTripDestination,
} from './factories/public-content.factory.js';
import { pakistanDayPlus } from './factories/quotation.factory.js';
import { neelumCost } from './factories/trip-cost.factory.js';
import { createVendor } from './factories/vendor.factory.js';
import { startRoleApp } from './helpers/role-app.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

const API = '/api/v1';
const ADMIN = `${API}/admin`;
const RESERVED = 'This word is reserved. Choose another slug';

type Person = 'owner' | 'ayesha';

describe('M9-02 slugs and numbers of saved items (e2e)', () => {
  let started: Awaited<ReturnType<typeof startRoleApp<Person>>>;
  let destinationId: string;
  let categoryId: string;
  const year = pakistanYear(new Date());
  const lastYear = String(Number(year) - 1);

  const owner = () => started.people.owner.agent;
  const ayesha = () => started.people.ayesha.agent;

  beforeAll(async () => {
    started = await startRoleApp<Person>({ owner: 'super_admin', ayesha: 'customer' });
    destinationId = (await createDestination(started.prisma)).id;
    categoryId = (await started.prisma.expenseCategory.create({ data: { name: 'Fuel' } })).id;
  });

  afterAll(async () => {
    await started?.stop();
  });

  const hotelBody = (name: string) => ({ destinationId, name, address: 'Shogran' });
  const vehicleBody = (name: string) => ({
    name,
    type: 'coaster',
    capacity: 22,
    description: 'Seats 22',
  });
  const destinationBody = (name: string) => ({
    name,
    region: 'khyber_pakhtunkhwa',
    summary: 'A valley',
    description: 'A quiet valley',
  });
  const tripBody = (title: string) => ({
    title,
    categories: ['families'],
    type: 'flexible',
    durationDays: 3,
    departureCities: ['Islamabad'],
    description: 'Three days',
    basePrice: 45_000,
    destinationIds: [destinationId],
  });
  const runBody = (title = 'Hunza family trip') => ({
    title,
    startDate: '2027-01-10',
    endDate: '2027-01-14',
    customerName: 'Ayesha Khan',
    peopleCount: 4,
  });

  async function add(path: string, body: Record<string, unknown>) {
    const response = await owner().post(`${ADMIN}${path}`).send(body);
    expect(response.status, `${path} ${response.text}`).toBe(201);
    return response.body as { id: string; slug: string; number: string };
  }

  async function book(hotelId: string, days: number) {
    const response = await ayesha()
      .post(`${API}/me/booking-requests`)
      .send({ hotelId, travelStartDate: pakistanDayPlus(days), people: 2 });
    expect(response.status, `booking ${response.text}`).toBe(201);
    return response.body as { id: string; number: string };
  }

  it.each([
    ['/hotels', hotelBody],
    ['/vehicles', vehicleBody],
  ])('AC-4 %s: a second name gets -2; renaming and archiving keep the slug', async (path, body) => {
    const first = await add(path, body('Pine Park Shogran'));
    expect(first.slug).toBe('pine-park-shogran');
    const second = await add(path, body('Pine Park, Shogran!'));
    expect(second.slug).toBe('pine-park-shogran-2');

    const renamed = await owner()
      .patch(`${ADMIN}${path}/${first.id}`)
      .send({ name: 'Pine Park Resort', slug: 'typed-by-hand' })
      .expect(200);
    expect(renamed.body).toMatchObject({ name: 'Pine Park Resort', slug: 'pine-park-shogran' });

    const archived = await owner().delete(`${ADMIN}${path}/${second.id}`).expect(200);
    expect(archived.body.slug).toBe('pine-park-shogran-2');
    expect((await add(path, body('Pine Park Shogran'))).slug).toBe('pine-park-shogran-3');

    const list = await owner().get(`${ADMIN}${path}`).query({ q: 'Resort' }).expect(200);
    expect(list.body.data[0].slug).toBe('pine-park-shogran');
  });

  it('AC-4 hotels saved at the same moment, and names without English letters', async () => {
    const together = await Promise.all(
      Array.from({ length: 4 }, () => add('/hotels', hotelBody('Twin Peaks'))),
    );
    expect(together.map((hotel) => hotel.slug).toSorted()).toEqual([
      'twin-peaks',
      'twin-peaks-2',
      'twin-peaks-3',
      'twin-peaks-4',
    ]);
    expect((await add('/hotels', hotelBody('ہوٹل'))).slug).toBe('hotel');
    expect((await add('/hotels', hotelBody('ہوٹل'))).slug).toBe('hotel-2');
    expect((await add('/vehicles', vehicleBody('گاڑی'))).slug).toBe('vehicle');
  });

  it.each([
    ['/hotels', hotelBody],
    ['/vehicles', vehicleBody],
    ['/destinations', destinationBody],
    ['/trips', tripBody],
  ])('AC-9 %s: "New" and "Creators" get a number', async (path, body) => {
    expect((await add(path, body('New'))).slug).toBe('new-2');
    expect((await add(path, body('Creators'))).slug).toBe('creators-2');
  });

  it.each([
    ['/destinations', destinationBody],
    ['/trips', tripBody],
  ])('AC-9 %s: a typed reserved slug is refused', async (path, body) => {
    const saved = await add(path, body('Kalam'));
    for (const slug of ['new', 'creators']) {
      const create = await owner()
        .post(`${ADMIN}${path}`)
        .send({ ...body('Kalam'), slug });
      const change = await owner().patch(`${ADMIN}${path}/${saved.id}`).send({ slug });
      for (const response of [create, change]) {
        expect(response.status).toBe(400);
        expect(response.body.errors).toEqual([{ field: 'slug', message: RESERVED }]);
      }
    }
  });

  it('AC-5 trip runs count from 0001 each year, also when saved together', async () => {
    const { prisma } = started;
    await prisma.tripRunNumberCounter.create({ data: { year: lastYear, lastSerial: 50 } });
    expect((await add('/trip-runs', runBody())).number).toBe(`TR-${year}-0001`);

    const together = await Promise.all(
      Array.from({ length: 4 }, () => add('/trip-runs', runBody())),
    );
    expect(together.map((run) => run.number).toSorted()).toEqual(
      ['0002', '0003', '0004', '0005'].map((serial) => `TR-${year}-${serial}`),
    );

    const last = together.find((run) => run.number.endsWith('0005'));
    await owner().delete(`${ADMIN}/trip-runs/${last?.id}`).expect(204);
    expect((await add('/trip-runs', runBody())).number).toBe(`TR-${year}-0006`);
    const old = await prisma.tripRunNumberCounter.findUniqueOrThrow({ where: { year: lastYear } });
    expect(old.lastSerial).toBe(50);
  });

  it('AC-5 a trip run that is refused uses no number', async () => {
    const { prisma } = started;
    const trip = await createTrip(prisma);
    const departure = await prisma.departure.create({
      data: { tripId: trip.id, startDate: new Date('2027-03-15T00:00:00.000Z'), seatsTotal: 20 },
    });
    const send = () =>
      owner()
        .post(`${ADMIN}/trip-runs`)
        .send({ departureId: departure.id, customerName: 'Group', peopleCount: 9 });
    const before = await prisma.tripRunNumberCounter.findUniqueOrThrow({ where: { year } });
    const results = await Promise.all([send(), send(), send()]);
    expect(results.map((response) => response.status).toSorted()).toEqual([201, 409, 409]);
    const after = await prisma.tripRunNumberCounter.findUniqueOrThrow({ where: { year } });
    expect(after.lastSerial).toBe(before.lastSerial + 1);
  });

  it('AC-5 expenses and booking requests have their own numbers', async () => {
    const run = await add('/trip-runs', runBody());
    const expense = () =>
      add(`/trip-runs/${run.id}/expenses`, { amount: 100, categoryId, paymentMethod: 'cash' });
    expect((await expense()).number).toBe(`EX-${year}-0001`);
    const together = await Promise.all([expense(), expense(), expense()]);
    expect(together.map((row) => row.number).toSorted()).toEqual(
      ['0002', '0003', '0004'].map((serial) => `EX-${year}-${serial}`),
    );

    const hotel = await createHotel(started.prisma, destinationId);
    expect((await book(hotel.id, 10)).number).toBe(`BR-${year}-0001`);
    const bookings = await Promise.all([book(hotel.id, 11), book(hotel.id, 12)]);
    expect(bookings.map((row) => row.number).toSorted()).toEqual([
      `BR-${year}-0002`,
      `BR-${year}-0003`,
    ]);
  });

  it('AC-10 the lists find a trip run and a booking request by number', async () => {
    const run = await add('/trip-runs', runBody('Found by number'));
    await add('/trip-runs', runBody('Another run'));
    const runs = await owner()
      .get(`${ADMIN}/trip-runs`)
      .query({ q: ` ${run.number.toLowerCase()} ` })
      .expect(200);
    expect(runs.body.data.map((row: { id: string }) => row.id)).toEqual([run.id]);

    const hotel = await createHotel(started.prisma, destinationId);
    const booking = await book(hotel.id, 20);
    await book(hotel.id, 21);
    const found = await owner()
      .get(`${ADMIN}/booking-requests`)
      .query({ q: booking.number.toLowerCase() })
      .expect(200);
    expect(found.body.data.map((row: { id: string }) => row.id)).toEqual([booking.id]);
  });

  it('AC-7 content names its vendor, destination, hotels and vehicles with their readable ids', async () => {
    const { prisma } = started;
    const destination = await createDestination(prisma, { slug: 'naran' });
    const vendor = await createVendor(prisma, { types: ['hotel', 'transport'] });
    const code = `TVN-${String(vendor.codeNumber).padStart(3, '0')}`;
    const hotel = await add('/hotels', {
      ...hotelBody('Linked Hotel'),
      destinationId: destination.id,
      vendorId: vendor.id,
    });
    const vehicle = await add('/vehicles', {
      ...vehicleBody('Linked Coaster'),
      vendorId: vendor.id,
    });

    const hotels = await owner().get(`${ADMIN}/hotels`).query({ q: 'Linked' }).expect(200);
    for (const row of [hotel, hotels.body.data[0]]) {
      expect(row).toMatchObject({ destination: { slug: 'naran' }, vendor: { code } });
    }
    const vehicles = await owner().get(`${ADMIN}/vehicles`).query({ q: 'Linked' }).expect(200);
    for (const row of [vehicle, vehicles.body.data[0]]) {
      expect(row).toMatchObject({ vendor: { code } });
    }
    const detail = await owner().get(`${ADMIN}/vendors/${code}`).expect(200);
    expect(detail.body).toMatchObject({
      hotels: [{ id: hotel.id, slug: 'linked-hotel' }],
      vehicles: [{ id: vehicle.id, slug: 'linked-coaster' }],
    });

    const trip = await createTrip(prisma, { title: 'Linked Trip', slug: 'linked-trip' });
    await linkTripDestination(prisma, trip.id, destination.id);
    const trips = await owner().get(`${ADMIN}/trips`).query({ q: 'Linked' }).expect(200);
    expect(trips.body.data[0].destinations[0]).toMatchObject({ slug: 'naran' });
    const departure = await add(`/trips/${trip.id}/departures`, {
      startDate: pakistanDayPlus(40),
      seatsTotal: 20,
    });
    expect(departure).toMatchObject({ tripId: trip.id, tripSlug: 'linked-trip' });
    const cost = await add(`/trips/${trip.id}/costs`, neelumCost());
    expect(cost).toMatchObject({ tripId: trip.id, tripSlug: 'linked-trip' });
    const costs = await owner().get(`${ADMIN}/trips/${trip.id}/costs`).expect(200);
    expect(costs.body.tripSlug).toBe('linked-trip');
  });

  it('AC-7 leads, bookings, runs, money and reports name items with their readable ids', async () => {
    const { prisma } = started;
    const hotel = await createHotel(prisma, destinationId, { slug: 'lead-hotel' });
    const vehicle = await createVehicle(prisma, { slug: 'lead-coaster' });
    const trip = await createTrip(prisma, { slug: 'lead-trip' });
    const lead = await createLead(prisma, { tripId: trip.id, status: 'confirmed' });
    await createLeadItem(prisma, lead.id, { hotelId: hotel.id, rooms: 1 });
    await createLeadItem(prisma, lead.id, { kind: 'vehicle', vehicleId: vehicle.id, vehicles: 1 });
    const detail = await owner().get(`${ADMIN}/leads/${lead.id}`).expect(200);
    const named = detail.body.items as Array<Record<'hotel' | 'vehicle', { slug: string } | null>>;
    expect(named.find((item) => item.hotel !== null)?.hotel?.slug).toBe('lead-hotel');
    expect(named.find((item) => item.vehicle !== null)?.vehicle?.slug).toBe('lead-coaster');

    const insights = await owner().get(`${ADMIN}/dashboard/insights`).expect(200);
    expect(insights.body.byTrip[0]).toMatchObject({ tripId: trip.id, tripSlug: 'lead-trip' });
    expect(insights.body.highlights.topTrip).toMatchObject({ tripSlug: 'lead-trip' });

    const booking = await book(hotel.id, 50);
    expect(booking).toMatchObject({ item: { slug: 'lead-hotel' } });

    const departure = await add(`/trips/${trip.id}/departures`, {
      startDate: '2027-06-01',
      seatsTotal: 20,
    });
    const run = await add('/trip-runs', {
      departureId: departure.id,
      customerName: 'Group',
      peopleCount: 9,
    });
    expect(run).toMatchObject({ trip: { id: trip.id, slug: 'lead-trip' } });
    const link = { id: run.id, number: run.number };
    const path = `/trip-runs/${run.id}`;
    const expense = await add(`${path}/expenses`, {
      amount: 100,
      categoryId,
      paymentMethod: 'cash',
    });
    expect(expense).toMatchObject({ tripRun: link });
    const payment = await add(`${path}/payments`, { amount: 100, method: 'cash' });
    expect(payment).toMatchObject({ tripRun: link });
    const summary = await owner().get(`${ADMIN}${path}/summary`).expect(200);
    expect(summary.body.tripRun).toMatchObject(link);
    const report = await owner()
      .get(`${ADMIN}/reports/trip-runs`)
      .query({ from: '2027-06-01', to: '2027-06-01' })
      .expect(200);
    expect(report.body.data).toEqual([expect.objectContaining(link)]);
  });
});
