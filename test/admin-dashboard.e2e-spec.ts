import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { createLead } from './factories/public-content.factory.js';
import type { SignedInAgent } from './helpers/auth-session.js';
import { signInAs } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

type Prisma = ReturnType<typeof createTestPrismaClient>;

const PATH = '/api/v1/admin/dashboard';
const STAFF_ROLES: Role[] = ['super_admin', 'sales', 'operations', 'accounts'];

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
    await prisma.lead.deleteMany({});
  });

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) {
      throw new Error(`No signed-in agent for ${role}`);
    }
    return found;
  }

  function dashboard(role: Role = 'sales') {
    return agent(role).get(PATH);
  }

  async function createLeads(count: number, overrides: Parameters<typeof createLead>[1] = {}) {
    const ids: string[] = [];
    for (let index = 0; index < count; index += 1) {
      ids.push((await createLead(prisma, overrides)).id);
    }
    return ids;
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

  it('AC-3 new leads from every source, request type and assignee are counted, the same for every caller', async () => {
    await createLead(prisma, { source: 'website', requestType: 'trip' });
    await createLead(prisma, { source: 'whatsapp', requestType: 'general' });
    await createLead(prisma, { assignedToId: userIds.get('sales') as string });
    await createLead(prisma, { assignedToId: userIds.get('super_admin') as string });

    for (const role of STAFF_ROLES) {
      const response = await dashboard(role).expect(200);
      expect(response.body.newLeads).toBe(4);
    }
  });

  it('AC-4 moving a lead out of new lowers the next count', async () => {
    const [first] = await createLeads(2);
    expect((await dashboard().expect(200)).body.newLeads).toBe(2);

    await agent('sales')
      .patch(`/api/v1/admin/leads/${first}`)
      .send({ status: 'in_discussion', assignedToId: userIds.get('sales') as string })
      .expect(200);

    expect((await dashboard().expect(200)).body.newLeads).toBe(1);
  });

  it('AC-5 every staff role gets 200', async () => {
    await createLeads(1);

    for (const role of STAFF_ROLES) {
      const response = await dashboard(role).expect(200);
      expect(response.body).toEqual({ newLeads: 1, openQuotations: 0, upcomingTripRuns: 0 });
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
