import { DiscoveryModule, DiscoveryService } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { hasPermission, type Role } from '../src/auth/permissions.js';
import {
  createDestination,
  createLead,
  createTrip,
  createTripDay,
} from './factories/public-content.factory.js';
import { pakistanDayPlus } from './factories/quotation.factory.js';
import { createVendor } from './factories/vendor.factory.js';
import { startRoleApp } from './helpers/role-app.js';
import { collectRoutes } from './helpers/route-discovery.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

const API = '/api/v1';
const ADMIN = `${API}/admin`;
const PEOPLE = {
  owner: 'super_admin',
  admin: 'admin',
  sales: 'sales',
  otherSales: 'sales',
  operations: 'operations',
  accounts: 'accounts',
  ayesha: 'customer',
  bilal: 'customer',
} as const satisfies Record<string, Role>;

type Person = keyof typeof PEOPLE;
type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
type Item = {
  path: string;
  permission: Parameters<typeof hasPermission>[1];
  id: string;
  readable: string;
  /** A PATCH body and the response field it changes. */
  change: Record<string, unknown>;
  /** Routes below the item: method, path after the id, body, status. */
  below: Array<[Method, string, Record<string, unknown> | undefined, number]>;
  /** Archiving answers this status; left out when the item has no such route. */
  archived?: number;
};

describe('M9-02 readable ids in addresses (e2e)', () => {
  let started: Awaited<ReturnType<typeof startRoleApp<Person>>>;
  const items = new Map<string, Item>();
  /** Ayesha's quotation as she reads it: sent, not a draft. */
  let sentQuote: { id: string; number: string };
  let bookingNumber: string;
  let bookingId: string;

  const agent = (who: Person) => started.people[who].agent;
  const idOf = (who: Person) => started.people[who].id;

  async function quotation(leadId: string, number: string, status: 'draft' | 'sent') {
    return started.prisma.quotation.create({
      data: {
        number,
        leadId,
        userId: idOf('ayesha'),
        createdById: idOf('admin'),
        type: 'trip',
        status,
        validUntil: new Date('2027-12-01T00:00:00.000Z'),
        subtotal: 90_000,
        total: 90_000,
      },
      select: { id: true, number: true },
    });
  }

  async function post(path: string, body: Record<string, unknown>) {
    const response = await agent('owner').post(`${ADMIN}${path}`).send(body);
    expect(response.status, `${path} ${response.text}`).toBe(201);
    return response.body as { id: string; slug: string; number: string };
  }

  async function makeContent(): Promise<void> {
    const { prisma } = started;
    const destination = await createDestination(prisma, { slug: 'hunza' });
    const trip = await createTrip(prisma, { slug: 'hunza-explorer' });
    await createTripDay(prisma, trip.id);
    const hotel = await post('/hotels', {
      destinationId: destination.id,
      name: 'Pine Park Shogran',
      address: 'Shogran',
      isPublished: true,
    });
    const vehicle = await post('/vehicles', {
      name: 'Toyota Coaster',
      type: 'coaster',
      capacity: 22,
      description: 'Seats 22',
    });
    const vendor = await createVendor(prisma);
    items.set('destination', {
      path: '/destinations',
      permission: 'content:read',
      id: destination.id,
      readable: 'hunza',
      change: { name: 'Hunza Valley' },
      below: [
        ['put', '/images', { images: [] }, 200],
        ['put', '/attractions', { attractions: [] }, 200],
      ],
      archived: 200,
    });
    items.set('trip', {
      path: '/trips',
      permission: 'content:read',
      id: trip.id,
      readable: 'hunza-explorer',
      change: { title: 'Hunza Explorer Plus' },
      below: [
        ['get', '/quotation-plan', undefined, 200],
        ['get', '/costs', undefined, 200],
        ['put', '/images', { images: [] }, 200],
        ['put', '/company-prices', { companies: [] }, 200],
      ],
      archived: 200,
    });
    items.set('hotel', {
      path: '/hotels',
      permission: 'content:read',
      id: hotel.id,
      readable: 'pine-park-shogran',
      change: { address: 'Shogran, Kaghan' },
      below: [
        ['post', '/room-types', { name: 'Deluxe', capacity: 3 }, 201],
        ['put', '/images', { images: [] }, 200],
      ],
      archived: 200,
    });
    items.set('vehicle', {
      path: '/vehicles',
      permission: 'content:read',
      id: vehicle.id,
      readable: 'toyota-coaster',
      change: { capacity: 24 },
      below: [
        ['post', '/rates', { pricePerDay: 30_000 }, 201],
        ['put', '/images', { images: [] }, 200],
      ],
      archived: 200,
    });
    items.set('vendor', {
      path: '/vendors',
      permission: 'vendors:read',
      id: vendor.id,
      readable: `TVN-${String(vendor.codeNumber).padStart(3, '0')}`,
      change: { city: 'Gilgit' },
      below: [['get', '/bank-accounts', undefined, 200]],
      archived: 200,
    });
  }

  async function makeSales(): Promise<void> {
    const lead = await createLead(started.prisma, {
      leadNumber: 'TV 2611.58',
      name: 'Ayesha Khan',
      assignedToId: idOf('sales'),
    });
    const draft = await quotation(lead.id, 'QT-2026-0901', 'draft');
    sentQuote = await quotation(lead.id, 'QT-2026-0902', 'sent');
    items.set('lead', {
      path: '/leads',
      permission: 'leads:read',
      id: lead.id,
      readable: 'TV-2611-58',
      change: { city: 'Lahore' },
      below: [
        ['post', '/notes', { text: 'Called back' }, 201],
        ['get', '/account-matches', undefined, 200],
      ],
      archived: 200,
    });
    items.set('quotation', {
      path: '/quotations',
      permission: 'quotations:read',
      id: draft.id,
      readable: draft.number,
      change: { notes: 'Two rooms' },
      below: [
        ['get', '/whatsapp-text', undefined, 200],
        ['get', '/pdf', undefined, 200],
        ['post', '/share-link', undefined, 201],
        ['post', '/duplicate', undefined, 201],
        ['patch', '/status', { status: 'sent' }, 200],
      ],
    });
  }

  async function makeOperations(): Promise<void> {
    const category = await started.prisma.expenseCategory.create({ data: { name: 'Fuel' } });
    const run = await post('/trip-runs', {
      title: 'Hunza family trip',
      startDate: '2027-01-10',
      endDate: '2027-01-14',
      customerName: 'Ayesha Khan',
      peopleCount: 4,
    });
    const expense = await post(`/trip-runs/${run.id}/expenses`, {
      amount: 4500,
      categoryId: category.id,
      paymentMethod: 'cash',
    });
    const booking = await agent('ayesha')
      .post(`${API}/me/booking-requests`)
      .send({
        hotelId: items.get('hotel')?.id,
        travelStartDate: pakistanDayPlus(30),
        people: 2,
      })
      .expect(201);
    bookingNumber = booking.body.number as string;
    bookingId = booking.body.id as string;
    items.set('trip run', {
      path: '/trip-runs',
      permission: 'trip-runs:read',
      id: run.id,
      readable: run.number,
      change: { notes: 'Jeep booked' },
      below: [
        ['get', '/expenses', undefined, 200],
        ['get', '/payments', undefined, 200],
        ['post', '/payments', { amount: 1000, method: 'cash' }, 201],
        ['get', '/summary', undefined, 200],
        ['put', '/staff', { userIds: [] }, 200],
      ],
      archived: 204,
    });
    items.set('expense', {
      path: '/expenses',
      permission: 'expenses:read',
      id: expense.id,
      readable: expense.number,
      change: { amount: 5000 },
      below: [],
      archived: 204,
    });
    items.set('booking request', {
      path: '/booking-requests',
      permission: 'booking-requests:read',
      id: bookingId,
      readable: bookingNumber,
      change: { quotationId: sentQuote.id },
      below: [],
    });
  }

  beforeAll(async () => {
    started = await startRoleApp<Person>(PEOPLE);
    await makeContent();
    await makeSales();
    await makeOperations();
  });

  afterAll(async () => {
    await started?.stop();
  });

  it('AC-1 and AC-3 every item answers the same for its readable id, any case, and its long id', async () => {
    expect(items.size).toBe(10);
    for (const [name, item] of items) {
      const byId = await agent('owner').get(`${ADMIN}${item.path}/${item.id}`);
      expect(byId.status, `${name}`).toBe(200);
      const written = [
        item.readable,
        item.readable.toUpperCase(),
        item.readable.toLowerCase(),
        item.id.toUpperCase(),
      ];
      for (const address of written) {
        const found = await agent('owner').get(`${ADMIN}${item.path}/${address}`);
        expect(found.status, `${name} ${address}`).toBe(200);
        expect(found.body).toEqual(byId.body);
      }
    }
  });

  it('AC-1 a customer opens their own quotation, its PDF and their booking request', async () => {
    const quotes = `${API}/me/quotes`;
    const byId = await agent('ayesha').get(`${quotes}/${sentQuote.id}`).expect(200);
    const found = await agent('ayesha').get(`${quotes}/qt-2026-0902`).expect(200);
    expect(found.body).toEqual(byId.body);
    await agent('ayesha').get(`${quotes}/QT-2026-0902/pdf`).expect(200);

    const bookings = `${API}/me/booking-requests`;
    const booking = await agent('ayesha').get(`${bookings}/${bookingNumber}`).expect(200);
    expect(booking.body).toMatchObject({ id: bookingId, number: bookingNumber });
  });

  it('AC-8 another customer gets the same 404 as for a number that does not exist', async () => {
    const routes: Array<[string, string, string]> = [
      ['quotes', sentQuote.number, 'QT-2026-9999'],
      ['booking-requests', bookingNumber, 'BR-2026-9999'],
    ];
    for (const [route, theirs, missing] of routes) {
      const other = await agent('bilal').get(`${API}/me/${route}/${theirs}`).expect(404);
      const none = await agent('bilal').get(`${API}/me/${route}/${missing}`).expect(404);
      expect(other.body.message).toBe(none.body.message);
    }
    const cancel = `${API}/me/booking-requests`;
    await agent('bilal').patch(`${cancel}/${bookingNumber}/cancel`).expect(404);
    await agent('bilal').patch(`${cancel}/BR-2026-9999/cancel`).expect(404);
    await agent('ayesha').get(`${API}/me/quotes/QT-2026-0901`).expect(404);
  });

  it("AC-8 a sales user gets the same answer for another's lead or quotation as for a missing one", async () => {
    const routes: Array<[string, string, string]> = [
      ['leads', 'TV-2611-58', 'TV-2611-99'],
      ['quotations', 'QT-2026-0901', 'QT-2026-9999'],
    ];
    for (const [route, theirs, missing] of routes) {
      await agent('sales').get(`${ADMIN}/${route}/${theirs}`).expect(200);
      // An empty change too: a check that runs before the read must not tell them apart.
      for (const method of ['get', 'patch'] as const) {
        const other = await agent('otherSales')[method](`${ADMIN}/${route}/${theirs}`).send({});
        const none = await agent('otherSales')[method](`${ADMIN}/${route}/${missing}`).send({});
        expect(other.status, `${method} ${route}`).toBe(none.status);
        expect(other.body.message).toEqual(none.body.message);
      }
      await agent('otherSales').get(`${ADMIN}/${route}/${theirs}`).expect(404);
    }
  });

  it('AC-8 the role check comes first: 401 for a guest, 403 without the permission', async () => {
    const roles = Object.entries(PEOPLE) as Array<[Person, Role]>;
    for (const [name, item] of items) {
      for (const address of [item.readable, item.id, 'nothing-here']) {
        const url = `${ADMIN}${item.path}/${address}`;
        await request(started.app.getHttpServer()).get(url).expect(401);
        for (const [who, role] of roles) {
          if (hasPermission(role, item.permission)) continue;
          const refused = await agent(who).get(url);
          expect(refused.status, `${name} ${role} ${address}`).toBe(403);
        }
      }
    }
    // A role that may read opens it by its readable id.
    for (const who of ['admin', 'sales', 'operations', 'accounts'] as const) {
      await agent(who).get(`${ADMIN}/hotels/pine-park-shogran`).expect(200);
      await agent(who).get(`${ADMIN}/booking-requests/${bookingNumber}`).expect(200);
    }
  });

  it('AC-2 no route with an item in its address asks for a long id any more', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule, DiscoveryModule],
    }).compile();
    const paths = [...items.values()].map((item) => `${ADMIN}${item.path}/:id`);
    paths.push(`${API}/me/quotes/:id`, `${API}/me/booking-requests/:id`);
    const routes = collectRoutes(moduleRef.get(DiscoveryService)).filter(({ path }) =>
      paths.some((item) => path === item || path.startsWith(`${item}/`)),
    );
    await moduleRef.close();
    expect(routes.length).toBeGreaterThan(50);

    for (const { method, path } of routes) {
      const who = path.startsWith(`${API}/me/`) ? 'bilal' : 'owner';
      const response = await agent(who)[method](path.replace(':id', 'nothing-here')).send({});
      expect(response.text, `${method} ${path}`).not.toContain('uuid is expected');
      expect([400, 404], `${method} ${path}`).toContain(response.status);
    }
  });

  it('AC-2 change, every route below and archive work with the readable id', async () => {
    // Expenses before their trip run, which hides them once it is archived.
    const inOrder = [...items].toSorted(
      ([a], [b]) => Number(b === 'expense') - Number(a === 'expense'),
    );
    for (const [name, item] of inOrder) {
      const url = `${ADMIN}${item.path}/${item.readable}`;
      const changed = await agent('owner').patch(url).send(item.change);
      expect(changed.status, `${name} ${JSON.stringify(changed.body)}`).toBe(200);
      expect(changed.body.id).toBe(item.id);
      for (const [method, below, body, status] of item.below) {
        const response = await agent('owner')[method](`${url}${below}`).send(body);
        expect(response.status, `${name} ${method} ${below} ${response.text}`).toBe(status);
      }
    }
    await agent('ayesha').patch(`${API}/me/booking-requests/${bookingNumber}/cancel`).expect(200);

    for (const [name, item] of inOrder) {
      if (item.archived === undefined) continue;
      const url = `${ADMIN}${item.path}/${item.readable}`;
      const archived = await agent('owner').delete(url);
      expect(archived.status, `${name}`).toBe(item.archived);
      const gone = await agent('owner').get(url).expect(404);
      const missing = await agent('owner').get(`${ADMIN}${item.path}/nothing-here`).expect(404);
      expect(gone.body.message).toBe(missing.body.message);
    }
  });
});
