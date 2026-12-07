import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/common/setup-app.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import type { SignedInAgent } from './helpers/auth-session.js';
import { signInAs } from './helpers/auth-session.js';
import { createVendor } from './factories/vendor.factory.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

/**
 * M4-12: the `admin` role adds, edits and archives destinations, trips, hotels
 * and vehicles like operations (Q1 A). Vendors stay closed to admins (Q2 C) and
 * cost prices stay owner-only. Each step goes through the real API, signed in
 * as an admin.
 */

vi.setConfig({ testTimeout: 120_000, hookTimeout: 300_000 });

const SUMMER = { validFrom: '2027-06-01', validTo: '2027-08-31' };

describe('Admins manage content (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let admin: SignedInAgent;
  let sales: SignedInAgent;
  let accounts: SignedInAgent;

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    admin = await signInAs(app, 'admin');
    sales = await signInAs(app, 'sales');
    accounts = await signInAs(app, 'accounts');
  });

  afterAll(async () => {
    if (app !== undefined) await app.close();
    await prisma.$disconnect();
  });

  async function addDestination(name: string): Promise<string> {
    const created = await admin
      .post('/api/v1/admin/destinations')
      .send({
        name,
        region: 'gilgit_baltistan',
        summary: 'Apricot orchards and mountain views',
        description: 'A destination description for the public website.',
      })
      .expect(201);
    return created.body.id;
  }

  function tripBody(destinationId: string, title: string) {
    return {
      title,
      categories: ['families'],
      type: 'scheduled',
      durationDays: 2,
      departureCities: ['Islamabad'],
      description: 'Two days by the lakes',
      basePrice: 45_000,
      destinationIds: [destinationId],
    };
  }

  it('AC-2 and AC-3 M4-12 admin builds, publishes and archives a trip', async () => {
    const destinationId = await addDestination('Skardu Admin');
    const trip = await admin
      .post('/api/v1/admin/trips')
      .send(tripBody(destinationId, 'Skardu 2 days'))
      .expect(201);
    const id = trip.body.id;

    const days = [
      { title: 'Arrive', details: 'Drive to Skardu' },
      { title: 'Lakes', details: 'Shangrila and Upper Kachura' },
    ];
    await admin.put(`/api/v1/admin/trips/${id}/days`).send({ days }).expect(200);
    await admin
      .put(`/api/v1/admin/trips/${id}/inclusions`)
      .send({ inclusions: [{ kind: 'included', text: 'Transport' }] })
      .expect(200);
    const departure = await admin
      .post(`/api/v1/admin/trips/${id}/departures`)
      .send({ startDate: '2027-04-10', seatsTotal: 20 })
      .expect(201);
    await admin
      .patch(`/api/v1/admin/departures/${departure.body.id}`)
      .send({ seatsTotal: 25 })
      .expect(200);
    await admin.put(`/api/v1/admin/trips/${id}/images`).send({ images: [] }).expect(200);
    await admin.patch(`/api/v1/admin/trips/${id}`).send({ isPublished: true }).expect(200);

    await admin.delete(`/api/v1/admin/trips/${id}`).expect(200);
    const row = await prisma.trip.findUniqueOrThrow({ where: { id } });
    expect(row.deletedAt).not.toBeNull();
  });

  it('AC-2 and AC-6 M4-12 admin adds and archives a hotel, room type and rate', async () => {
    const destinationId = await addDestination('Hunza Admin');
    const hotel = await admin
      .post('/api/v1/admin/hotels')
      .send({ name: 'Admin Inn', address: 'Karimabad, Hunza', destinationId })
      .expect(201);
    const room = await admin
      .post(`/api/v1/admin/hotels/${hotel.body.id}/room-types`)
      .send({ name: 'Deluxe', capacity: 2 })
      .expect(201);
    const rate = await admin
      .post(`/api/v1/admin/room-types/${room.body.id}/rates`)
      .send({ pricePerNight: 12_000, ...SUMMER })
      .expect(201);

    await admin.delete(`/api/v1/admin/hotel-rates/${rate.body.id}`).expect(200);
    await admin.delete(`/api/v1/admin/room-types/${room.body.id}`).expect(200);
    await admin.delete(`/api/v1/admin/hotels/${hotel.body.id}`).expect(200);
    await admin.delete(`/api/v1/admin/destinations/${destinationId}`).expect(200);
  });

  it('AC-2 and AC-6 M4-12 admin adds and archives a vehicle and its rate', async () => {
    const vehicle = await admin
      .post('/api/v1/admin/vehicles')
      .send({ name: 'Admin Prado', type: 'jeep', capacity: 6, description: 'Four by four' })
      .expect(201);
    const rate = await admin
      .post(`/api/v1/admin/vehicles/${vehicle.body.id}/rates`)
      .send({ pricePerDay: 22_000 })
      .expect(201);

    await admin.delete(`/api/v1/admin/vehicle-rates/${rate.body.id}`).expect(200);
    await admin.delete(`/api/v1/admin/vehicles/${vehicle.body.id}`).expect(200);
  });

  it('AC-7 M4-12 admin reads vendors but cannot add, change or archive one', async () => {
    const vendor = await createVendor(prisma);
    await admin.get('/api/v1/admin/vendors').expect(200);

    await admin
      .post('/api/v1/admin/vendors')
      .send({
        name: 'Karim Hotel Skardu',
        types: ['hotel'],
        contactPerson: 'Karim Baig',
        countryCode: '+92',
        phoneNumber: '0300 1234567',
        city: 'Skardu',
      })
      .expect(403);
    await admin.patch(`/api/v1/admin/vendors/${vendor.id}`).send({ city: 'Gilgit' }).expect(403);
    await admin.delete(`/api/v1/admin/vendors/${vendor.id}`).expect(403);
  });

  it('AC-8 M4-12 sales and accounts still cannot add a trip', async () => {
    const destinationId = await addDestination('Naran Admin');
    for (const agent of [sales, accounts]) {
      await agent
        .post('/api/v1/admin/trips')
        .send(tripBody(destinationId, 'Not allowed'))
        .expect(403);
    }
  });
});
