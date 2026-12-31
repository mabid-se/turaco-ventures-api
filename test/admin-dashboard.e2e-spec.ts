import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { createLead, testNumber } from './factories/public-content.factory.js';
import type { SignedInAgent } from './helpers/auth-session.js';
import { signInAs } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

type Prisma = ReturnType<typeof createTestPrismaClient>;

const PATH = '/api/v1/admin/dashboard';
const STAFF_ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts'];

describe('Admin dashboard counts (e2e)', () => {
  let app: INestApplication;
  let prisma: Prisma;
  const agents = new Map<Role, SignedInAgent>();
  const userIds = new Map<Role, string>();
  let deactivated: SignedInAgent;

  async function openAccount(role: Role): Promise<{ agent: SignedInAgent; id: string }> {
    const agent = await signInAs(app, role);
    const session = await agent.get('/api/auth/get-session').expect(200);
    return { agent, id: session.body.user.id as string };
  }

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();

    for (const role of [...STAFF_ROLES, 'customer'] as Role[]) {
      const account = await openAccount(role);
      agents.set(role, account.agent);
      userIds.set(role, account.id);
    }

    // A dedicated staff user whose cookie outlives its deactivation.
    const inactive = await openAccount('sales');
    deactivated = inactive.agent;
    await prisma.user.update({ where: { id: inactive.id }, data: { isActive: false } });
  });

  afterAll(async () => {
    if (app !== undefined) {
      await app.close();
    }
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    // Leads cascade to their items and notes, so each test counts from zero.
    // Trip runs block a quotation's delete and quotations a lead's, so they go first.
    await prisma.tripRun.deleteMany({});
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

  function dashboard(role: Role = 'super_admin') {
    return agent(role).get(PATH);
  }

  async function createLeads(count: number, overrides: Parameters<typeof createLead>[1] = {}) {
    const ids: string[] = [];
    for (let index = 0; index < count; index += 1) {
      ids.push((await createLead(prisma, overrides)).id);
    }
    return ids;
  }

  async function createSalesMember(): Promise<string> {
    const user = await prisma.user.create({
      data: {
        id: randomUUID(),
        name: 'Dashboard Sales',
        email: `dashboard-${randomUUID()}@example.com`,
        role: 'sales',
        isActive: true,
        emailVerified: true,
      },
      select: { id: true },
    });
    return user.id;
  }

  it('AC-1 counts only new, not deleted leads; quotations and trip runs are 0', async () => {
    const salesId = userIds.get('sales') as string;
    await createLeads(3, { status: 'new' });
    await createLeads(1, { status: 'in_discussion', assignedToId: salesId });
    await createLeads(1, { status: 'quoted', assignedToId: salesId });
    await createLeads(1, { status: 'confirmed', assignedToId: salesId });
    await createLeads(1, { status: 'new', deletedAt: new Date('2026-11-13T10:00:00.000Z') });

    const response = await dashboard().expect(200);

    expect(response.body).toEqual({ newLeads: 3, openQuotations: 0, upcomingTripRuns: 0 });
  });

  it('AC-2 all counts are 0 when there are no leads', async () => {
    const response = await dashboard().expect(200);

    expect(response.body).toEqual({ newLeads: 0, openQuotations: 0, upcomingTripRuns: 0 });
  });

  it('AC-10 newLeads per role: all for super admin and admin, own for sales, 0 for ops/accounts', async () => {
    const salesId = userIds.get('sales') as string;
    const otherSalesId = await createSalesMember();
    const adminId = userIds.get('admin') as string;

    await createLeads(2, { status: 'new', assignedToId: salesId });
    await createLeads(1, { status: 'new', assignedToId: otherSalesId });
    await createLeads(3, { status: 'new' });
    await createLeads(1, { status: 'new', assignedToId: adminId });
    await createLeads(1, { status: 'in_discussion', assignedToId: salesId });

    const expected: Record<Role, number> = {
      super_admin: 7,
      admin: 7,
      sales: 2,
      operations: 0,
      accounts: 0,
      customer: 0,
    };

    for (const role of STAFF_ROLES) {
      const response = await dashboard(role).expect(200);
      expect({ role, newLeads: response.body.newLeads }).toEqual({
        role,
        newLeads: expected[role],
      });
      expect(response.body.openQuotations).toBe(0);
      expect(response.body.upcomingTripRuns).toBe(0);
    }
  });

  /** A saved quotation row on the lead, valid until `days` from today (Pakistan date). */
  async function createQuotation(
    leadId: string,
    status: 'draft' | 'sent' | 'accepted',
    days: number,
  ): Promise<void> {
    const local = new Date(Date.now() + 5 * 60 * 60 * 1000);
    local.setUTCDate(local.getUTCDate() + days);
    await prisma.quotation.create({
      data: {
        number: `QT-TEST-${randomUUID()}`,
        leadId,
        createdById: userIds.get('admin') as string,
        type: 'trip',
        status,
        validUntil: new Date(`${local.toISOString().slice(0, 10)}T00:00:00.000Z`),
        subtotal: 10_000,
        total: 10_000,
      },
    });
  }

  it('M4-04 AC-10 openQuotations counts sent, not expired, scoped like the quotation list', async () => {
    const [mine] = await createLeads(1, { assignedToId: userIds.get('sales') });
    const [other] = await createLeads(1);
    await createQuotation(mine, 'sent', 0);
    await createQuotation(mine, 'sent', -1);
    await createQuotation(mine, 'draft', 7);
    await createQuotation(mine, 'accepted', 7);
    await createQuotation(other, 'sent', 3);

    const expected: Record<string, number> = {
      super_admin: 2,
      admin: 2,
      sales: 1,
      operations: 2,
      accounts: 2,
    };
    for (const role of STAFF_ROLES) {
      const response = await dashboard(role).expect(200);
      expect({ role, open: response.body.openQuotations }).toEqual({ role, open: expected[role] });
    }
  });

  it('AC-4 moving a lead out of new lowers the next count', async () => {
    const salesId = userIds.get('sales') as string;
    const [first] = await createLeads(2, { assignedToId: salesId });
    expect((await dashboard().expect(200)).body.newLeads).toBe(2);

    await agent('super_admin')
      .patch(`/api/v1/admin/leads/${first}`)
      .send({ status: 'in_discussion', assignedToId: salesId })
      .expect(200);

    expect((await dashboard().expect(200)).body.newLeads).toBe(1);
    expect((await dashboard('sales').expect(200)).body.newLeads).toBe(1);
    expect((await dashboard('admin').expect(200)).body.newLeads).toBe(1);
  });

  it('AC-5 every staff role gets 200 with its own count', async () => {
    const salesId = userIds.get('sales') as string;
    await createLeads(2, { status: 'new', assignedToId: salesId });

    const expected: Record<string, number> = {
      super_admin: 2,
      admin: 2,
      sales: 2,
      operations: 0,
      accounts: 0,
    };

    for (const role of STAFF_ROLES) {
      const response = await dashboard(role).expect(200);
      expect(response.body).toEqual({
        newLeads: expected[role],
        openQuotations: 0,
        upcomingTripRuns: 0,
      });
    }
  });

  it('M6-01 AC-9 counts upcoming planned trip runs', async () => {
    const createdById = userIds.get('operations') as string;
    const run = (startDays: number, status: 'planned' | 'cancelled', archived = false) => {
      const local = new Date(Date.now() + 5 * 60 * 60 * 1000);
      local.setUTCDate(local.getUTCDate() + startDays);
      const day = new Date(`${local.toISOString().slice(0, 10)}T00:00:00.000Z`);
      return prisma.tripRun.create({
        data: {
          number: testNumber('TR'),
          title: 'Dashboard run',
          startDate: day,
          endDate: day,
          customerName: 'Group',
          peopleCount: 2,
          status,
          createdById,
          deletedAt: archived ? new Date() : null,
        },
      });
    };
    await run(0, 'planned');
    await run(5, 'planned');
    await run(-1, 'planned');
    await run(3, 'cancelled');
    await run(4, 'planned', true);

    for (const role of STAFF_ROLES) {
      const response = await dashboard(role).expect(200);
      expect({ role, upcoming: response.body.upcomingTripRuns }).toEqual({ role, upcoming: 2 });
    }
  });

  it('AC-5 customer is 403', async () => {
    const response = await dashboard('customer').expect(403);

    expect(response.body).toEqual({
      statusCode: 403,
      message: 'You do not have permission to do this',
      errors: [],
    });
  });

  it('AC-5 signed out is 401', async () => {
    const response = await request(app.getHttpServer()).get(PATH).expect(401);

    expect(response.body.message).toBe('Please sign in to continue');
  });

  it('AC-5 deactivated is 401', async () => {
    const response = await deactivated.get(PATH).expect(401);

    expect(response.body.message).toBe('Your account is deactivated');
  });

  it('AC-6 the body has exactly the three whole-number counts and no lead data', async () => {
    const lead = await createLead(prisma, {
      name: 'Private Person',
      phone: '+923009998877',
      email: 'private.person@example.com',
    });

    const response = await dashboard().expect(200);

    expect(Object.keys(response.body).sort()).toEqual([
      'newLeads',
      'openQuotations',
      'upcomingTripRuns',
    ]);
    for (const value of Object.values(response.body)) {
      expect(Number.isInteger(value)).toBe(true);
      expect(value as number).toBeGreaterThanOrEqual(0);
    }
    const text = JSON.stringify(response.body);
    for (const secret of [
      lead.id,
      'Private Person',
      '+923009998877',
      'private.person@example.com',
    ]) {
      expect(text).not.toContain(secret);
    }
  });
});
