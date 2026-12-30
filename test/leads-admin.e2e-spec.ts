import type { INestApplication } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import {
  createDeparture,
  createDestination,
  createHotel,
  createHotelRoomType,
  createLead,
  createLeadItem,
  createLeadNote,
  createTrip,
  createVehicle,
  linkTripDestination,
} from './factories/public-content.factory.js';
import type { SignedInAgent } from './helpers/auth-session.js';
import { signInAs } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

type Prisma = ReturnType<typeof createTestPrismaClient>;

const FORBIDDEN_MESSAGE = 'You do not have permission to do this';
const SIGN_IN_MESSAGE = 'Please sign in to continue';
const LEAD_NOT_FOUND_MESSAGE = 'Lead not found';
const ASSIGNEE_INELIGIBLE_MESSAGE = 'Choose an active sales, admin or super admin user';

const LIST_KEYS = [
  'adults',
  'assignedTo',
  'children',
  'city',
  'createdAt',
  'destination',
  'destinationText',
  'id',
  'leadNumber',
  'name',
  'phone',
  'preferredContact',
  'requestType',
  'source',
  'status',
  'travelEndDate',
  'travelStartDate',
  'trip',
];

const DETAIL_KEYS = [
  'account',
  'adults',
  'archivedAt',
  'assignedTo',
  'category',
  'children',
  'city',
  'createdAt',
  'days',
  'departure',
  'destination',
  'destinationText',
  'email',
  'id',
  'items',
  'leadNumber',
  'message',
  'name',
  'notes',
  'phone',
  'preferredContact',
  'profession',
  'requestType',
  'source',
  'startCity',
  'status',
  'travelEndDate',
  'travelStartDate',
  'trip',
  'updatedAt',
];

/** A search-safe tag: letters only, so a `q` tag never looks like phone digits. */
function tag(label: string): string {
  return `${label}${randomUUID()
    .replace(/[^a-z]/gi, '')
    .slice(0, 8)}`;
}

function day(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

describe('Admin leads inbox (e2e)', () => {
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

    for (const role of [
      'super_admin',
      'admin',
      'sales',
      'operations',
      'accounts',
      'customer',
    ] as Role[]) {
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
    // Leads cascade to their items and notes, so each test starts clean.
    await prisma.lead.deleteMany({});
  });

  function server(): ReturnType<typeof request> {
    return request(app.getHttpServer());
  }

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) {
      throw new Error(`No signed-in agent for ${role}`);
    }
    return found;
  }

  function list(query: Record<string, unknown> = {}, role: Role = 'super_admin') {
    return agent(role).get('/api/v1/admin/leads').query(query);
  }

  function detail(id: string, role: Role = 'super_admin') {
    return agent(role).get(`/api/v1/admin/leads/${id}`);
  }

  async function createMember(input: {
    name: string;
    role: Role;
    isActive?: boolean;
    image?: string;
  }): Promise<string> {
    const user = await prisma.user.create({
      data: {
        id: randomUUID(),
        name: input.name,
        email: `lead-user-${randomUUID()}@example.com`,
        role: input.role,
        isActive: input.isActive ?? true,
        emailVerified: true,
        image: input.image ?? null,
      },
      select: { id: true },
    });
    return user.id;
  }

  async function noteTexts(leadId: string): Promise<string[]> {
    const notes = await prisma.leadNote.findMany({
      where: { leadId },
      orderBy: { createdAt: 'asc' },
      select: { text: true },
    });
    return notes.map((note) => note.text);
  }

  it('AC-1 lists leads newest first, paginated, without soft-deleted rows', async () => {
    const marker = tag('acl');
    const oldest = await createLead(prisma, {
      name: `Oldest ${marker}`,
      createdAt: new Date('2026-11-01T09:00:00.000Z'),
    });
    const newest = await createLead(prisma, {
      name: `Newest ${marker}`,
      createdAt: new Date('2026-11-03T09:00:00.000Z'),
    });
    const middle = await createLead(prisma, {
      name: `Middle ${marker}`,
      createdAt: new Date('2026-11-02T09:00:00.000Z'),
    });
    await createLead(prisma, {
      name: `Deleted ${marker}`,
      createdAt: new Date('2026-11-04T09:00:00.000Z'),
      deletedAt: new Date('2026-11-05T09:00:00.000Z'),
    });

    const all = await list({ q: marker }).expect(200);
    expect(all.body.meta).toEqual({ page: 1, pageSize: 20, total: 3 });
    expect(all.body.data.map((row: { id: string }) => row.id)).toEqual([
      newest.id,
      middle.id,
      oldest.id,
    ]);
    expect(Object.keys(all.body.data[0]).sort()).toEqual(LIST_KEYS);
    expect(all.body.data[0].name).toBe(`Newest ${marker}`);
    expect(all.body.data[0].createdAt).toBe('2026-11-03T09:00:00.000Z');

    const page = await list({ q: marker, page: 2, pageSize: 2 }).expect(200);
    expect(page.body.meta).toEqual({ page: 2, pageSize: 2, total: 3 });
    expect(page.body.data.map((row: { id: string }) => row.id)).toEqual([oldest.id]);

    await list({ pageSize: 51 }).expect(400);
    await list({ page: 0 }).expect(400);
  });

  it('AC-2 filters by one or several statuses, source, requestType and assignee', async () => {
    const marker = tag('acf');
    const superAdminId = userIds.get('super_admin') as string;
    const otherSalesId = await createMember({ name: `Other ${marker}`, role: 'sales' });

    const newWebsite = await createLead(prisma, {
      name: `New ${marker}`,
      status: 'new',
      source: 'website',
      requestType: 'trip',
      assignedToId: superAdminId,
    });
    const quotedWhatsApp = await createLead(prisma, {
      name: `Quoted ${marker}`,
      status: 'quoted',
      source: 'whatsapp',
      requestType: 'hotel',
      assignedToId: otherSalesId,
    });
    const confirmedGeneral = await createLead(prisma, {
      name: `Confirmed ${marker}`,
      status: 'confirmed',
      source: 'website',
      requestType: 'general',
      assignedToId: null,
    });

    const newOnly = await list({ q: marker, status: 'new' }).expect(200);
    expect(newOnly.body.data.map((row: { id: string }) => row.id)).toEqual([newWebsite.id]);
    expect(newOnly.body.meta.total).toBe(1);

    const either = await list({
      q: marker,
      status: ['new', 'quoted'],
    }).expect(200);
    expect(either.body.data.map((row: { id: string }) => row.id).sort()).toEqual(
      [newWebsite.id, quotedWhatsApp.id].sort(),
    );
    expect(either.body.meta.total).toBe(2);

    const whatsapp = await list({ q: marker, source: 'whatsapp' }).expect(200);
    expect(whatsapp.body.data.map((row: { id: string }) => row.id)).toEqual([quotedWhatsApp.id]);

    const general = await list({ q: marker, requestType: 'general' }).expect(200);
    expect(general.body.data.map((row: { id: string }) => row.id)).toEqual([confirmedGeneral.id]);

    const mine = await list({ q: marker, assignee: 'me' }).expect(200);
    expect(mine.body.data.map((row: { id: string }) => row.id)).toEqual([newWebsite.id]);

    const unassigned = await list({ q: marker, assignee: 'none' }).expect(200);
    expect(unassigned.body.data.map((row: { id: string }) => row.id)).toEqual([
      confirmedGeneral.id,
    ]);

    const oneUser = await list({ q: marker, assignee: otherSalesId }).expect(200);
    expect(oneUser.body.data.map((row: { id: string }) => row.id)).toEqual([quotedWhatsApp.id]);

    const combined = await list({
      q: marker,
      status: 'new',
      source: 'website',
      requestType: 'trip',
      assignee: 'me',
    }).expect(200);
    expect(combined.body.data.map((row: { id: string }) => row.id)).toEqual([newWebsite.id]);

    const nothing = await list({ q: marker, status: 'new', source: 'whatsapp' }).expect(200);
    expect(nothing.body.data).toEqual([]);
    expect(nothing.body.meta.total).toBe(0);
  });

  it('AC-2 400 for unknown filter values', async () => {
    await list({ status: 'won' }).expect(400);
    await list({ status: ['new', 'lost'] }).expect(400);
    await list({ source: 'carrier' }).expect(400);
    await list({ requestType: 'flight' }).expect(400);
    const badAssignee = await list({ assignee: 'bilal' }).expect(400);
    expect(badAssignee.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'assignee' })]),
    );
  });

  it('AC-3 q matches name, email and phone digits', async () => {
    const marker = tag('acq');
    const ayesha = await createLead(prisma, {
      name: `Ayesha Khan ${marker}`,
      email: 'ayesha@example.com',
      phone: '+923001234567',
    });
    const bilal = await createLead(prisma, {
      name: `Bilal Ahmed ${marker}`,
      email: 'bilal@other.org',
      phone: '+923009999999',
    });

    for (const value of ['ayesha', 'EXAMPLE.com', '0300 1234567', '3001234']) {
      const response = await list({ q: value }).expect(200);
      expect(response.body.data.map((row: { id: string }) => row.id)).toEqual([ayesha.id]);
    }

    const quoted = await list({ q: `"${marker}" OR 1=1` }).expect(200);
    expect(quoted.body.meta.total).toBe(0);
    expect(bilal.id).not.toBe(ayesha.id);

    await list({ q: 'x'.repeat(101) }).expect(400);
  });

  it('AC-4 detail returns every field, items with names, account, assignee and notes oldest first', async () => {
    const marker = tag('acd');
    const destination = await createDestination(prisma, { name: `Naran ${marker}` });
    const tripDestination = await createDestination(prisma, { name: `Kaghan ${marker}` });
    const hotel = await createHotel(prisma, destination.id, {
      name: `Pine Park ${marker}`,
      isPublished: false,
    });
    const roomType = await createHotelRoomType(prisma, hotel.id, { name: 'Deluxe Double' });
    const vehicle = await createVehicle(prisma, { name: `Hiace ${marker}` });
    const trip = await createTrip(prisma, { title: `Naran 5 Days ${marker}`, isPublished: false });
    await linkTripDestination(prisma, trip.id, tripDestination.id);
    const departure = await createDeparture(prisma, trip.id, { startDate: day('2026-12-04') });
    const assigneeId = await createMember({ name: 'Bilal (Sales)', role: 'sales' });
    const account = await prisma.user.create({
      data: {
        id: randomUUID(),
        name: 'Ayesha Account',
        email: `ayesha-${randomUUID()}@example.com`,
        role: 'customer',
        emailVerified: true,
      },
      select: { id: true, name: true, email: true },
    });

    const lead = await createLead(prisma, {
      name: `Ayesha Khan ${marker}`,
      phone: '+923001234567',
      preferredContact: 'whatsapp',
      email: 'ayesha@example.com',
      city: 'Lahore',
      requestType: 'trip',
      source: 'website',
      status: 'in_discussion',
      category: 'families',
      tripId: trip.id,
      departureId: departure.id,
      destinationId: null,
      destinationText: 'Naran and Kaghan',
      startCity: 'Lahore',
      travelStartDate: day('2026-12-04'),
      travelEndDate: day('2026-12-08'),
      days: 5,
      adults: 2,
      children: 1,
      notes: 'We need a vegetarian meal option.',
      userId: account.id,
      assignedToId: assigneeId,
    });

    const hotelItem = await createLeadItem(prisma, lead.id, {
      kind: 'hotel',
      hotelId: hotel.id,
      roomTypeId: roomType.id,
      rooms: 2,
    });
    const vehicleItem = await createLeadItem(prisma, lead.id, {
      kind: 'vehicle',
      vehicleId: vehicle.id,
      vehicles: 1,
    });
    const hiddenItem = await createLeadItem(prisma, lead.id, {
      kind: 'hotel',
      hotelId: hotel.id,
      rooms: 1,
      deletedAt: new Date('2026-11-12T10:00:00.000Z'),
    });

    const systemNote = await createLeadNote(prisma, lead.id, {
      text: 'The customer sent the same request again on November 12th, 2026',
      createdAt: new Date('2026-11-12T10:00:00.000Z'),
    });
    const staffNote = await createLeadNote(prisma, lead.id, {
      text: 'Called the customer.',
      authorId: assigneeId,
      createdAt: new Date('2026-11-12T11:00:00.000Z'),
    });
    await createLeadNote(prisma, lead.id, {
      text: 'Deleted note',
      createdAt: new Date('2026-11-12T09:00:00.000Z'),
      deletedAt: new Date('2026-11-12T12:00:00.000Z'),
    });

    const response = await detail(lead.id, 'admin').expect(200);
    const body = response.body;

    expect(Object.keys(body).sort()).toEqual(DETAIL_KEYS);
    expect(body).toMatchObject({
      id: lead.id,
      name: `Ayesha Khan ${marker}`,
      phone: '+923001234567',
      preferredContact: 'whatsapp',
      email: 'ayesha@example.com',
      city: 'Lahore',
      requestType: 'trip',
      source: 'website',
      status: 'in_discussion',
      category: 'families',
      startCity: 'Lahore',
      travelStartDate: '2026-12-04',
      travelEndDate: '2026-12-08',
      days: 5,
      adults: 2,
      children: 1,
      message: 'We need a vegetarian meal option.',
      destination: null,
      destinationText: 'Naran and Kaghan',
      trip: { id: trip.id, title: `Naran 5 Days ${marker}`, slug: trip.slug },
      departure: { id: departure.id, startDate: '2026-12-04' },
      account: { id: account.id, name: account.name, email: account.email },
      assignedTo: { id: assigneeId, name: 'Bilal (Sales)', image: null },
    });

    expect(body.createdAt).toEqual(expect.any(String));
    expect(body.updatedAt).toEqual(expect.any(String));

    expect(body.items).toHaveLength(2);
    expect(body.items.map((item: { id: string }) => item.id).sort()).toEqual(
      [hotelItem.id, vehicleItem.id].sort(),
    );
    expect(body.items.map((item: { id: string }) => item.id)).not.toContain(hiddenItem.id);
    // Find by id: two items created in the same millisecond must not depend on tie order.
    const hotelItemBody = body.items.find((item: { id: string }) => item.id === hotelItem.id);
    expect(hotelItemBody).toEqual({
      id: hotelItem.id,
      kind: 'hotel',
      hotel: { id: hotel.id, name: `Pine Park ${marker}`, slug: hotel.slug },
      roomType: { id: roomType.id, name: 'Deluxe Double' },
      rooms: 2,
      vehicle: null,
      vehicles: null,
    });
    const vehicleItemBody = body.items.find((item: { id: string }) => item.id === vehicleItem.id);
    expect(vehicleItemBody).toMatchObject({
      kind: 'vehicle',
      hotel: null,
      roomType: null,
      rooms: null,
      vehicle: { id: vehicle.id, name: `Hiace ${marker}`, slug: vehicle.slug },
      vehicles: 1,
    });

    expect(body.notes.map((note: { id: string }) => note.id)).toEqual([
      systemNote.id,
      staffNote.id,
    ]);
    expect(body.notes[0]).toMatchObject({
      text: 'The customer sent the same request again on November 12th, 2026',
      author: null,
    });
    expect(body.notes[1]).toMatchObject({
      text: 'Called the customer.',
      author: { id: assigneeId, name: 'Bilal (Sales)', image: null },
    });
  });

  it('AC-5 404 for unknown and soft-deleted leads on all three id routes; a mistyped id too', async () => {
    const deleted = await createLead(prisma, { deletedAt: new Date('2026-11-12T10:00:00.000Z') });
    const salesAgent = agent('sales');
    const unknown = randomUUID();

    for (const id of [unknown, deleted.id]) {
      const get = await detail(id).expect(404);
      expect(get.body.message).toBe(LEAD_NOT_FOUND_MESSAGE);

      const patch = await salesAgent
        .patch(`/api/v1/admin/leads/${id}`)
        .send({ status: 'in_discussion' })
        .expect(404);
      expect(patch.body.message).toBe(LEAD_NOT_FOUND_MESSAGE);

      const note = await salesAgent
        .post(`/api/v1/admin/leads/${id}/notes`)
        .send({ text: 'Hello' })
        .expect(404);
      expect(note.body.message).toBe(LEAD_NOT_FOUND_MESSAGE);
    }

    await detail('not-a-uuid').expect(404);
    await salesAgent.patch('/api/v1/admin/leads/not-a-uuid').send({ status: 'new' }).expect(404);
    await salesAgent
      .post('/api/v1/admin/leads/not-a-uuid/notes')
      .send({ text: 'Hello' })
      .expect(404);
  });

  it('AC-6 status changes in any direction, adds a history note and returns the detail', async () => {
    // Assigned, because a lead past new must have an assignee (M2-08).
    const lead = await createLead(prisma, {
      status: 'new',
      assignedToId: userIds.get('sales') as string,
    });

    const changed = await agent('sales')
      .patch(`/api/v1/admin/leads/${lead.id}`)
      .send({ status: 'in_discussion' })
      .expect(200);
    expect(changed.body).toMatchObject({
      id: lead.id,
      status: 'in_discussion',
      name: lead.name,
      notes: expect.any(Array),
    });
    expect(Object.keys(changed.body).sort()).toEqual(DETAIL_KEYS);

    expect(await noteTexts(lead.id)).toEqual(['Status changed from New to In discussion']);
    const note = await prisma.leadNote.findFirstOrThrow({ where: { leadId: lead.id } });
    expect(note.authorId).toBe(userIds.get('sales') as string);

    // Every status may follow every other, including backwards.
    const backwards = await agent('sales')
      .patch(`/api/v1/admin/leads/${lead.id}`)
      .send({ status: 'new' })
      .expect(200);
    expect(backwards.body.status).toBe('new');

    const unquoted = await agent('super_admin')
      .patch(`/api/v1/admin/leads/${lead.id}`)
      .send({ status: 'not_interested' })
      .expect(200);
    expect(unquoted.body.status).toBe('not_interested');

    expect(await noteTexts(lead.id)).toEqual([
      'Status changed from New to In discussion',
      'Status changed from In discussion to New',
      'Status changed from New to Not interested',
    ]);
  });

  it('AC-6 same status adds no note', async () => {
    const lead = await createLead(prisma, {
      status: 'in_discussion',
      assignedToId: userIds.get('sales') as string,
    });

    const response = await agent('sales')
      .patch(`/api/v1/admin/leads/${lead.id}`)
      .send({ status: 'in_discussion' })
      .expect(200);

    expect(response.body.status).toBe('in_discussion');
    expect(await noteTexts(lead.id)).toEqual([]);
  });

  it('AC-6 400 for empty body and unknown status', async () => {
    const lead = await createLead(prisma);

    const empty = await agent('sales').patch(`/api/v1/admin/leads/${lead.id}`).send({}).expect(400);
    expect(empty.body.errors.length).toBeGreaterThan(0);

    await agent('sales')
      .patch(`/api/v1/admin/leads/${lead.id}`)
      .send({ status: 'won' })
      .expect(400);

    expect((await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } })).status).toBe('new');
    expect(await noteTexts(lead.id)).toEqual([]);
  });

  it('AC-7 assign, reassign and unassign add history notes; ineligible users change nothing and add no note', async () => {
    const lead = await createLead(prisma);
    const assignAgent = agent('admin');
    const bilalId = await createMember({ name: 'Bilal Ahmed', role: 'sales' });
    const saraId = await createMember({ name: 'Sara Malik', role: 'super_admin' });

    const assigned = await assignAgent
      .patch(`/api/v1/admin/leads/${lead.id}`)
      .send({ assignedToId: bilalId })
      .expect(200);
    expect(assigned.body.assignedTo).toEqual({ id: bilalId, name: 'Bilal Ahmed', image: null });

    const reassigned = await assignAgent
      .patch(`/api/v1/admin/leads/${lead.id}`)
      .send({ assignedToId: saraId })
      .expect(200);
    expect(reassigned.body.assignedTo).toEqual({ id: saraId, name: 'Sara Malik', image: null });

    const unassigned = await assignAgent
      .patch(`/api/v1/admin/leads/${lead.id}`)
      .send({ assignedToId: null })
      .expect(200);
    expect(unassigned.body.assignedTo).toBeNull();

    expect(await noteTexts(lead.id)).toEqual([
      'Assigned to Bilal Ahmed',
      'Reassigned from Bilal Ahmed to Sara Malik',
      'Unassigned from Sara Malik',
    ]);

    const customerId = await createMember({ name: 'Customer Person', role: 'customer' });
    const operationsId = await createMember({ name: 'Operations Person', role: 'operations' });
    const accountsId = await createMember({ name: 'Accounts Person', role: 'accounts' });
    const inactiveId = await createMember({
      name: 'Inactive Sales',
      role: 'sales',
      isActive: false,
    });

    for (const assignedToId of [randomUUID(), customerId, operationsId, accountsId, inactiveId]) {
      const response = await assignAgent
        .patch(`/api/v1/admin/leads/${lead.id}`)
        .send({ assignedToId })
        .expect(400);
      expect(response.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: 'assignedToId',
            message: ASSIGNEE_INELIGIBLE_MESSAGE,
          }),
        ]),
      );
    }

    expect(
      (await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } })).assignedToId,
    ).toBeNull();
    expect(await noteTexts(lead.id)).toHaveLength(3);

    // A valid status with an ineligible assignee changes neither part.
    await assignAgent
      .patch(`/api/v1/admin/leads/${lead.id}`)
      .send({ status: 'quoted', assignedToId: customerId })
      .expect(400);
    const untouched = await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } });
    expect(untouched.status).toBe('new');
    expect(untouched.assignedToId).toBeNull();
    expect(await noteTexts(lead.id)).toHaveLength(3);
  });

  it('AC-7 a status and an assignee change together save both notes', async () => {
    const lead = await createLead(prisma);
    const bilalId = await createMember({ name: 'Bilal Ahmed', role: 'sales' });

    const response = await agent('admin')
      .patch(`/api/v1/admin/leads/${lead.id}`)
      .send({ status: 'in_discussion', assignedToId: bilalId })
      .expect(200);

    expect(response.body.status).toBe('in_discussion');
    expect(response.body.assignedTo).toEqual({ id: bilalId, name: 'Bilal Ahmed', image: null });
    expect(await noteTexts(lead.id)).toEqual([
      'Status changed from New to In discussion',
      'Assigned to Bilal Ahmed',
    ]);
  });

  it('AC-8 note is saved with the session user as author and shows last in the detail', async () => {
    const lead = await createLead(prisma);
    const otherId = await createMember({ name: 'Someone Else', role: 'sales' });

    const created = await agent('admin')
      .post(`/api/v1/admin/leads/${lead.id}/notes`)
      .send({ text: '  Called, will confirm dates tomorrow.  ', authorId: otherId })
      .expect(201);

    expect(created.body).toEqual({
      id: expect.any(String),
      text: 'Called, will confirm dates tomorrow.',
      kind: 'staff',
      author: { id: userIds.get('admin') as string, name: expect.any(String), image: null },
      createdAt: expect.any(String),
    });

    const body = (await detail(lead.id).expect(200)).body;
    expect(body.notes).toHaveLength(1);
    expect(body.notes[0].id).toBe(created.body.id);
    expect(body.notes[0].author.id).toBe(userIds.get('admin') as string);
  });

  it('M2-13 AC-4 rows and detail carry leadNumber; rows carry travelEndDate', async () => {
    const lead = await createLead(prisma, {
      leadNumber: 'TV 2611.58',
      travelStartDate: day('2026-12-04'),
      travelEndDate: day('2026-12-08'),
    });
    const open = await createLead(prisma, {
      leadNumber: 'TV 2611.59',
      travelStartDate: day('2026-12-10'),
    });

    const rows = (await list({ sort: 'received_on', order: 'asc' }).expect(200)).body.data;
    expect(rows).toEqual([
      expect.objectContaining({
        id: lead.id,
        leadNumber: 'TV 2611.58',
        travelStartDate: '2026-12-04',
        travelEndDate: '2026-12-08',
      }),
      expect.objectContaining({ id: open.id, leadNumber: 'TV 2611.59', travelEndDate: null }),
    ]);

    const body = (await detail(lead.id).expect(200)).body;
    expect(body.leadNumber).toBe('TV 2611.58');
  });

  it('M2-13 AC-11 typed notes are staff, status and assignee notes are history', async () => {
    const lead = await createLead(prisma);
    const salesId = await createMember({ name: 'Sara Sales', role: 'sales' });

    await agent('admin')
      .patch(`/api/v1/admin/leads/${lead.id}`)
      .send({ status: 'in_discussion', assignedToId: salesId })
      .expect(200);
    await agent('admin')
      .post(`/api/v1/admin/leads/${lead.id}/notes`)
      .send({ text: 'Called, wants five days in Hunza.' })
      .expect(201);

    const notes = (await detail(lead.id).expect(200)).body.notes as Array<{
      text: string;
      kind: string;
    }>;
    expect(notes.map((note) => [note.text, note.kind]).sort()).toEqual([
      ['Assigned to Sara Sales', 'history'],
      ['Called, wants five days in Hunza.', 'staff'],
      ['Status changed from New to In discussion', 'history'],
    ]);
    expect(Object.keys(notes[0]).sort()).toEqual(['author', 'createdAt', 'id', 'kind', 'text']);
  });

  it('AC-8 400 for empty or long text', async () => {
    const lead = await createLead(prisma);

    for (const text of ['', '    ', 'x'.repeat(2001)]) {
      const response = await agent('sales')
        .post(`/api/v1/admin/leads/${lead.id}/notes`)
        .send({ text })
        .expect(400);
      expect(response.body.errors.length).toBeGreaterThan(0);
    }

    const missing = await agent('sales')
      .post(`/api/v1/admin/leads/${lead.id}/notes`)
      .send({})
      .expect(400);
    expect(missing.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'text' })]),
    );

    expect(await noteTexts(lead.id)).toEqual([]);
  });

  it('AC-4 super admin and admin list, open, change, assign and note any lead', async () => {
    const marker = tag('ac4');
    const salesA = await createMember({ name: 'Sales A', role: 'sales' });
    const salesB = await createMember({ name: 'Sales B', role: 'sales' });
    const adminAssignee = await createMember({ name: 'Office Manager', role: 'admin' });
    const leadA = await createLead(prisma, { name: `Owned by A ${marker}`, assignedToId: salesA });
    const leadB = await createLead(prisma, { name: `Owned by B ${marker}`, assignedToId: salesB });
    const unassigned = await createLead(prisma, { name: `Unassigned ${marker}` });

    for (const role of ['super_admin', 'admin'] as Role[]) {
      const roleAgent = agent(role);

      const listed = await roleAgent.get('/api/v1/admin/leads').query({ q: marker }).expect(200);
      expect(listed.body.meta.total).toBe(3);
      expect((listed.body.data as Array<{ id: string }>).map((row) => row.id).sort()).toEqual(
        [leadA.id, leadB.id, unassigned.id].sort(),
      );

      const opened = await roleAgent.get(`/api/v1/admin/leads/${leadB.id}`).expect(200);
      expect(opened.body.id).toBe(leadB.id);

      const changed = await roleAgent
        .patch(`/api/v1/admin/leads/${leadB.id}`)
        .send({ status: 'in_discussion' })
        .expect(200);
      expect(changed.body.status).toBe('in_discussion');

      const assigned = await roleAgent
        .patch(`/api/v1/admin/leads/${unassigned.id}`)
        .send({ assignedToId: salesA })
        .expect(200);
      expect(assigned.body.assignedTo).toEqual({ id: salesA, name: 'Sales A', image: null });

      const noted = await roleAgent
        .post(`/api/v1/admin/leads/${unassigned.id}/notes`)
        .send({ text: `Note by ${role}` })
        .expect(201);
      expect(noted.body.author.id).toBe(userIds.get(role) as string);
    }

    const toAdmin = await agent('super_admin')
      .patch(`/api/v1/admin/leads/${leadA.id}`)
      .send({ assignedToId: adminAssignee })
      .expect(200);
    expect(toAdmin.body.assignedTo).toEqual({
      id: adminAssignee,
      name: 'Office Manager',
      image: null,
    });
  });

  it('AC-5 sales lists only their assigned leads, combined with filters and total', async () => {
    const marker = tag('ac5');
    const salesAId = userIds.get('sales') as string;
    const salesBId = await createMember({ name: 'Other Sales', role: 'sales' });

    const mineNew = await createLead(prisma, {
      name: `Mine new ${marker}`,
      status: 'new',
      source: 'website',
      assignedToId: salesAId,
    });
    const mineQuoted = await createLead(prisma, {
      name: `Mine quoted ${marker}`,
      status: 'quoted',
      source: 'whatsapp',
      assignedToId: salesAId,
    });
    await createLead(prisma, { name: `Theirs ${marker}`, status: 'new', assignedToId: salesBId });
    await createLead(prisma, { name: `Nobody ${marker}`, status: 'new' });

    const all = await list({ q: marker }, 'sales').expect(200);
    expect(all.body.meta.total).toBe(2);
    expect((all.body.data as Array<{ id: string }>).map((row) => row.id).sort()).toEqual(
      [mineNew.id, mineQuoted.id].sort(),
    );

    const filtered = await list({ q: marker, status: 'new' }, 'sales').expect(200);
    expect((filtered.body.data as Array<{ id: string }>).map((row) => row.id)).toEqual([
      mineNew.id,
    ]);
    expect(filtered.body.meta.total).toBe(1);

    const none = await list({ q: marker, assignee: 'none' }, 'sales').expect(200);
    expect(none.body.data).toEqual([]);
    expect(none.body.meta.total).toBe(0);

    const theirs = await list({ q: marker, assignee: salesBId }, 'sales').expect(200);
    expect(theirs.body.data).toEqual([]);
    expect(theirs.body.meta.total).toBe(0);

    const me = await list({ q: marker, assignee: 'me' }, 'sales').expect(200);
    expect(me.body.meta.total).toBe(2);
  });

  it('AC-6 sales gets 404 on detail, status change and note for a lead not assigned to them', async () => {
    const salesBId = await createMember({ name: 'Other Sales', role: 'sales' });
    const theirs = await createLead(prisma, {
      name: `Theirs ${tag('ac6')}`,
      assignedToId: salesBId,
    });
    const nobody = await createLead(prisma, { name: `Nobody ${tag('ac6b')}` });
    const salesAgent = agent('sales');

    for (const id of [theirs.id, nobody.id]) {
      const get = await salesAgent.get(`/api/v1/admin/leads/${id}`).expect(404);
      expect(get.body.message).toBe(LEAD_NOT_FOUND_MESSAGE);

      const patch = await salesAgent
        .patch(`/api/v1/admin/leads/${id}`)
        .send({ status: 'in_discussion' })
        .expect(404);
      expect(patch.body.message).toBe(LEAD_NOT_FOUND_MESSAGE);

      const note = await salesAgent
        .post(`/api/v1/admin/leads/${id}/notes`)
        .send({ text: 'Hello' })
        .expect(404);
      expect(note.body.message).toBe(LEAD_NOT_FOUND_MESSAGE);
    }

    expect((await prisma.lead.findUniqueOrThrow({ where: { id: theirs.id } })).status).toBe('new');
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: nobody.id } })).status).toBe('new');
    expect(await noteTexts(theirs.id)).toEqual([]);
    expect(await noteTexts(nobody.id)).toEqual([]);
  });

  it('AC-8 each of the six roles is allowed or forbidden on the four lead routes', async () => {
    const matrix: Record<Role, [number, number, number, number]> = {
      super_admin: [200, 200, 200, 201],
      admin: [200, 200, 200, 201],
      sales: [200, 200, 200, 201],
      operations: [403, 403, 403, 403],
      accounts: [403, 403, 403, 403],
      customer: [403, 403, 403, 403],
    };

    for (const role of Object.keys(matrix) as Role[]) {
      const [listStatus, detailStatus, patchStatus, noteStatus] = matrix[role];
      const lead = await createLead(prisma, {
        name: `Role ${role} ${tag('role')}`,
        assignedToId: userIds.get('sales') as string,
      });
      const roleAgent = agent(role);

      const responses = [
        await roleAgent.get('/api/v1/admin/leads').query({ q: lead.name }).expect(listStatus),
        await roleAgent.get(`/api/v1/admin/leads/${lead.id}`).expect(detailStatus),
        await roleAgent
          .patch(`/api/v1/admin/leads/${lead.id}`)
          .send({ status: 'in_discussion' })
          .expect(patchStatus),
        await roleAgent
          .post(`/api/v1/admin/leads/${lead.id}/notes`)
          .send({ text: 'Hello' })
          .expect(noteStatus),
      ];

      const forbidden = responses.filter((response) => response.status === 403);
      for (const response of forbidden) {
        expect(response.body).toEqual({
          statusCode: 403,
          message: FORBIDDEN_MESSAGE,
          errors: [],
        });
      }
    }
  });

  it('AC-9 an admin can be assigned; ineligible users get the new message', async () => {
    const lead = await createLead(prisma);
    const adminId = await createMember({ name: 'Office Manager', role: 'admin' });

    const assigned = await agent('admin')
      .patch(`/api/v1/admin/leads/${lead.id}`)
      .send({ assignedToId: adminId })
      .expect(200);
    expect(assigned.body.assignedTo).toEqual({ id: adminId, name: 'Office Manager', image: null });
    expect(await noteTexts(lead.id)).toEqual(['Assigned to Office Manager']);

    const ineligible = [
      { name: 'Customer Person', role: 'customer' },
      { name: 'Operations Person', role: 'operations' },
      { name: 'Accounts Person', role: 'accounts' },
      { name: 'Inactive Sales', role: 'sales', isActive: false },
    ] as const;

    for (const member of ineligible) {
      const id = await createMember(member);
      const response = await agent('admin')
        .patch(`/api/v1/admin/leads/${lead.id}`)
        .send({ assignedToId: id })
        .expect(400);
      expect(response.body.errors).toEqual([
        { field: 'assignedToId', message: ASSIGNEE_INELIGIBLE_MESSAGE },
      ]);
    }

    const stored = await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } });
    expect(stored.assignedToId).toBe(adminId);
  });

  it('AC-9 (M2-14) assignee and note author carry their photo', async () => {
    const photo = 'https://lh3.googleusercontent.com/a/bilal';
    const lead = await createLead(prisma);
    const bilalId = await createMember({ name: 'Bilal Photo', role: 'sales', image: photo });

    const assigned = await agent('admin')
      .patch(`/api/v1/admin/leads/${lead.id}`)
      .send({ assignedToId: bilalId })
      .expect(200);
    expect(assigned.body.assignedTo).toEqual({ id: bilalId, name: 'Bilal Photo', image: photo });

    const list = await agent('admin')
      .get('/api/v1/admin/leads')
      .query({ q: lead.name })
      .expect(200);
    const row = (list.body.data as Array<{ id: string; assignedTo: unknown }>).find(
      (item) => item.id === lead.id,
    );
    expect(row?.assignedTo).toEqual({ id: bilalId, name: 'Bilal Photo', image: photo });

    await prisma.user.update({
      where: { id: userIds.get('admin') as string },
      data: { image: photo },
    });
    try {
      const note = await agent('admin')
        .post(`/api/v1/admin/leads/${lead.id}/notes`)
        .send({ text: 'Photo check' })
        .expect(201);
      expect(note.body.author.image).toBe(photo);

      const body = (await detail(lead.id).expect(200)).body;
      const typed = (body.notes as Array<{ kind: string; author: { image: string | null } }>).find(
        (item) => item.kind === 'staff',
      );
      expect(typed?.author.image).toBe(photo);
    } finally {
      await prisma.user.update({
        where: { id: userIds.get('admin') as string },
        data: { image: null },
      });
    }
  });

  it('AC-9 signed out gets 401 on all four routes', async () => {
    const id = randomUUID();
    const responses = [
      await server().get('/api/v1/admin/leads'),
      await server().get(`/api/v1/admin/leads/${id}`),
      await server().patch(`/api/v1/admin/leads/${id}`).send({ status: 'in_discussion' }),
      await server().post(`/api/v1/admin/leads/${id}/notes`).send({ text: 'Hello' }),
    ];

    for (const response of responses) {
      expect(response.status).toBe(401);
      expect(response.body.message).toBe(SIGN_IN_MESSAGE);
    }
  });

  it('AC-10 write log lines carry ids only, never name, phone, email or note text', async () => {
    const marker = tag('aclog');
    const lead = await createLead(prisma, {
      name: `Secret Name ${marker}`,
      phone: '+923004445566',
      email: 'secret.person@example.com',
    });
    const bilalId = await createMember({ name: 'Log Bilal', role: 'sales' });
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    try {
      // Assign first: a lead past new must have an assignee (M2-08).
      await agent('admin')
        .patch(`/api/v1/admin/leads/${lead.id}`)
        .send({ assignedToId: bilalId })
        .expect(200);
      await agent('admin')
        .patch(`/api/v1/admin/leads/${lead.id}`)
        .send({ status: 'in_discussion' })
        .expect(200);
      const note = await agent('admin')
        .post(`/api/v1/admin/leads/${lead.id}/notes`)
        .send({ text: 'A private note about the customer.' })
        .expect(201);

      const lines = log.mock.calls.map((call) => String(call[0]));
      const writes = lines.filter(
        (line) => line.includes('Lead updated') || line.includes('Lead note added'),
      );
      expect(writes).toHaveLength(3);

      const joined = writes.join('\n');
      expect(joined).toContain(`leadId=${lead.id}`);
      expect(joined).toContain('status=new->in_discussion');
      expect(joined).toContain(`assignedTo=none->${bilalId}`);
      expect(joined).toContain(`noteId=${note.body.id}`);
      expect(joined).toContain(`by=${userIds.get('admin') as string}`);

      expect(joined).not.toContain(`Secret Name ${marker}`);
      expect(joined).not.toContain('+923004445566');
      expect(joined).not.toContain('secret.person@example.com');
      expect(joined).not.toContain('A private note about the customer.');
    } finally {
      log.mockRestore();
    }
  });

  it('AC-11 city, destination, created and travel date filters', async () => {
    const marker = tag('acdt');
    const naranDestination = await createDestination(prisma, { name: `Naran Valley ${marker}` });
    const tripDestination = await createDestination(prisma, { name: `Naran Kaghan ${marker}` });
    const hotelDestination = await createDestination(prisma, { name: `Naran Town ${marker}` });
    const otherDestination = await createDestination(prisma, { name: `Hunza ${marker}` });
    const trip = await createTrip(prisma, { title: `Trip ${marker}` });
    await linkTripDestination(prisma, trip.id, tripDestination.id);
    const hotel = await createHotel(prisma, hotelDestination.id);
    const inLahore = await createLead(prisma, { name: `Lahore ${marker}`, city: 'Lahore' });
    const inMurree = await createLead(prisma, { name: `Murree ${marker}`, city: 'Murree' });
    const byDestination = await createLead(prisma, {
      name: `By destination ${marker}`,
      destinationId: naranDestination.id,
    });
    const byTrip = await createLead(prisma, { name: `By trip ${marker}`, tripId: trip.id });
    const byHotel = await createLead(prisma, { name: `By hotel ${marker}` });
    await createLeadItem(prisma, byHotel.id, { kind: 'hotel', hotelId: hotel.id });
    const byText = await createLead(prisma, {
      name: `By text ${marker}`,
      destinationText: 'Naran and beyond',
    });
    const otherPlace = await createLead(prisma, {
      name: `Elsewhere ${marker}`,
      destinationId: otherDestination.id,
    });

    const city = await list({ q: marker, city: 'lahore' }).expect(200);
    expect(city.body.data.map((row: { id: string }) => row.id)).toEqual([inLahore.id]);

    const destination = await list({ q: marker, destination: 'naran' }).expect(200);
    expect(destination.body.data.map((row: { id: string }) => row.id).sort()).toEqual(
      [byDestination.id, byTrip.id, byHotel.id, byText.id].sort(),
    );
    expect(destination.body.meta.total).toBe(4);
    expect(destination.body.data.map((row: { id: string }) => row.id)).not.toContain(otherPlace.id);

    // Own markers, so a run on 2026-11-30 or in December cannot pick up other rows.
    const createdMarker = tag('accreated');
    const created = await createLead(prisma, {
      name: `Created late ${createdMarker}`,
      createdAt: new Date('2026-11-30T20:00:00.000Z'),
    });
    const createdEarlier = await createLead(prisma, {
      name: `Created early ${createdMarker}`,
      createdAt: new Date('2026-11-30T10:00:00.000Z'),
    });

    const createdRange = await list({
      q: createdMarker,
      createdFrom: '2026-11-30',
      createdTo: '2026-11-30',
    }).expect(200);
    expect(createdRange.body.data.map((row: { id: string }) => row.id)).toEqual([
      createdEarlier.id,
    ]);
    expect(createdRange.body.data.map((row: { id: string }) => row.id)).not.toContain(created.id);

    const travelMarker = tag('actravel');
    const travelling = await createLead(prisma, {
      name: `Travelling ${travelMarker}`,
      travelStartDate: day('2026-12-04'),
    });
    await createLead(prisma, { name: `No travel date ${travelMarker}` });
    await createLead(prisma, {
      name: `Travelling later ${travelMarker}`,
      travelStartDate: day('2027-01-15'),
    });

    const travelRange = await list({
      q: travelMarker,
      travelFrom: '2026-12-01',
      travelTo: '2026-12-31',
    }).expect(200);
    expect(travelRange.body.data.map((row: { id: string }) => row.id)).toEqual([travelling.id]);

    expect(inMurree.id).not.toBe(inLahore.id);
  });

  it('AC-11 400 for bad dates and from after to', async () => {
    await list({ createdFrom: '2026-13-01' }).expect(400);
    await list({ travelTo: '30-11-2026' }).expect(400);
    await list({ createdFrom: '2026-12-01', createdTo: '2026-11-30' }).expect(400);
    await list({ travelFrom: '2026-12-31', travelTo: '2026-12-01' }).expect(400);
  });
});
