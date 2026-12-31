import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import {
  createDestination,
  createHotel,
  createLead,
  createLeadItem,
  createTrip,
  createVehicle,
} from './factories/public-content.factory.js';
import type { SignedInAgent } from './helpers/auth-session.js';
import { signInAs } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

type Prisma = ReturnType<typeof createTestPrismaClient>;

const NAMES: Partial<Record<Role, string>> = { admin: 'Bilal Ahmed', sales: 'Sara Khan' };

describe('M4-01 manual leads: edit details and archive (e2e)', () => {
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

    const roles: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];
    for (const role of roles) {
      const signed = await signInAs(app, role, { name: NAMES[role] });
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

  beforeEach(async () => {
    await prisma.lead.deleteMany({});
  });

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) {
      throw new Error(`No signed-in agent for ${role}`);
    }
    return found;
  }

  function patch(leadId: string, body: Record<string, unknown>, role: Role = 'admin') {
    return agent(role).patch(`/api/v1/admin/leads/${leadId}`).send(body);
  }

  function archive(leadId: string, role: Role = 'admin') {
    return agent(role).delete(`/api/v1/admin/leads/${leadId}`);
  }

  function noteTexts(body: { notes: Array<{ kind: string; text: string }> }): string[][] {
    return body.notes.map((note) => [note.kind, note.text]);
  }

  it('M9-11 AC-6 staff save and clear the profession; other roles cannot', async () => {
    const lead = await createLead(prisma, { assignedToId: ids.get('sales') });
    const saved = await patch(lead.id, { profession: 'Entrepreneur' }, 'sales').expect(200);
    expect(saved.body.profession).toBe('Entrepreneur');
    expect(noteTexts(saved.body).at(-1)?.[1]).toContain('profession');
    // The history says that it changed, never the profession itself.
    expect(JSON.stringify(saved.body.notes)).not.toContain('Entrepreneur');

    // Changing something else keeps it.
    const other = await patch(lead.id, { city: 'Lahore' }).expect(200);
    expect(other.body.profession).toBe('Entrepreneur');
    const cleared = await patch(lead.id, { profession: null }).expect(200);
    expect(cleared.body.profession).toBeNull();

    await patch(lead.id, { profession: 'x'.repeat(81) }).expect(400);
    const unassigned = await createLead(prisma);
    await patch(unassigned.id, { profession: 'Doctor' }, 'sales').expect(404);
    for (const role of ['operations', 'accounts', 'customer'] as Role[]) {
      await patch(lead.id, { profession: 'Doctor' }, role).expect(403);
    }
  });

  it('AC-10 sent fields change, null clears, lists replaced', async () => {
    const destination = await createDestination(prisma);
    const oldHotel = await createHotel(prisma, destination.id);
    const newHotel = await createHotel(prisma, destination.id, { isPublished: false });
    const vehicle = await createVehicle(prisma);
    const lead = await createLead(prisma, {
      requestType: 'hotel',
      city: 'Lahore',
      email: 'old@example.com',
      adults: 2,
      travelStartDate: new Date('2020-01-10T00:00:00.000Z'),
      travelEndDate: new Date('2020-01-12T00:00:00.000Z'),
      days: 2,
    });
    await createLeadItem(prisma, lead.id, { kind: 'hotel', hotelId: oldHotel.id, rooms: 1 });

    const response = await patch(lead.id, {
      name: '  Ayesha Malik ',
      countryCode: '+92',
      phoneNumber: '0300 9998877',
      city: null,
      hotels: [{ hotelId: newHotel.id, rooms: 3 }],
    }).expect(200);

    expect(response.body).toMatchObject({
      name: 'Ayesha Malik',
      phone: '+923009998877',
      city: null,
      email: 'old@example.com',
      adults: 2,
      source: 'website',
      travelStartDate: '2020-01-10',
    });
    expect(response.body.items).toEqual([
      expect.objectContaining({
        kind: 'hotel',
        hotel: { id: newHotel.id, name: newHotel.name, slug: newHotel.slug },
        rooms: 3,
      }),
    ]);

    // Changing the request type re-checks the whole lead.
    const wrong = await patch(lead.id, { vehicles: [{ vehicleId: vehicle.id }] }).expect(400);
    expect(wrong.body.errors).toEqual([
      { field: 'vehicles', message: 'Vehicles are not part of a hotel request' },
    ]);

    const past = await patch(lead.id, { travelStartDate: '2020-01-11' }).expect(400);
    expect(past.body.errors[0].field).toBe('travelStartDate');

    const website = await patch(lead.id, { source: 'call' }).expect(400);
    expect(website.body.errors).toEqual([
      { field: 'source', message: 'A website lead keeps its source' },
    ]);

    for (const body of [{ name: null }, { requestType: null }, { phoneNumber: '0300 1112233' }]) {
      await patch(lead.id, body).expect(400);
    }

    const stored = await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } });
    expect(stored.name).toBe('Ayesha Malik');
  });

  it('AC-10 a staff lead moves between staff channels, never to website', async () => {
    const lead = await createLead(prisma, { source: 'call' });
    const moved = await patch(lead.id, { source: 'instagram' }).expect(200);
    expect(moved.body.source).toBe('instagram');
    await patch(lead.id, { source: 'website' }).expect(400);
  });

  it('AC-11 one details note per real change', async () => {
    const trip = await createTrip(prisma);
    const lead = await createLead(prisma, { name: 'Ayesha Khan', city: 'Lahore' });

    const changed = await patch(lead.id, {
      name: 'Ayesha Malik',
      tripId: trip.id,
      travelStartDate: '2027-03-15',
      travelEndDate: '2027-03-18',
      status: 'new',
    }).expect(200);
    expect(noteTexts(changed.body)).toEqual([
      ['history', 'Details changed: name, trip, travel dates, days'],
    ]);
    expect(changed.body.notes[0].author).toMatchObject({ id: ids.get('admin') });

    const same = await patch(lead.id, { name: 'Ayesha Malik', city: 'Lahore' }).expect(200);
    expect(same.body.notes).toHaveLength(1);
  });

  it('AC-12 archived lead leaves inbox, detail, count and check', async () => {
    const lead = await createLead(prisma, { leadNumber: 'TV 2611.7' });

    const response = await archive(lead.id).expect(200);
    expect(response.body.id).toBe(lead.id);
    expect(response.body.archivedAt).toEqual(expect.any(String));

    await agent('admin').get(`/api/v1/admin/leads/${lead.id}`).expect(404);
    const inbox = await agent('admin').get('/api/v1/admin/leads').expect(200);
    expect(inbox.body.meta.total).toBe(0);
    const dashboard = await agent('admin').get('/api/v1/admin/dashboard').expect(200);
    expect(dashboard.body.newLeads).toBe(0);
    await patch(lead.id, { name: 'Again' }).expect(404);
    await archive(lead.id).expect(404);

    const stored = await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } });
    expect(stored.leadNumber).toBe('TV 2611.7');
    expect(stored.deletedAt).not.toBeNull();
  });

  it('sales edits and archives only their own leads', async () => {
    const own = await createLead(prisma, { assignedToId: ids.get('sales') });
    const other = await createLead(prisma, { assignedToId: ids.get('admin') });

    await patch(own.id, { city: 'Multan' }, 'sales').expect(200);
    await patch(other.id, { city: 'Multan' }, 'sales').expect(404);
    await archive(other.id, 'sales').expect(404);
    await archive(own.id, 'sales').expect(200);
  });

  it('each role allowed or forbidden on edit and archive', async () => {
    for (const role of ['super_admin', 'admin'] as Role[]) {
      const lead = await createLead(prisma);
      await patch(lead.id, { city: 'Quetta' }, role).expect(200);
      await archive(lead.id, role).expect(200);
    }

    const lead = await createLead(prisma);
    for (const role of ['operations', 'accounts', 'customer'] as Role[]) {
      await patch(lead.id, { city: 'Quetta' }, role).expect(403);
      await archive(lead.id, role).expect(403);
    }
    const server = app.getHttpServer();
    await request(server)
      .patch(`/api/v1/admin/leads/${lead.id}`)
      .send({ city: 'Quetta' })
      .expect(401);
    await request(server).delete(`/api/v1/admin/leads/${lead.id}`).expect(401);
  });
});
