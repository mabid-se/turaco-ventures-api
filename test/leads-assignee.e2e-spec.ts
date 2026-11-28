import type { INestApplication } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { ASSIGN_NOT_ALLOWED_MESSAGE } from '../src/leads/leads.logic.js';
import { createLead } from './factories/public-content.factory.js';
import type { SignedInAgent } from './helpers/auth-session.js';
import { signInAs } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

type Prisma = ReturnType<typeof createTestPrismaClient>;

const UNASSIGN_MESSAGE = 'Only a lead in New can be unassigned';

const AFTER_NEW: Array<[string, string]> = [
  ['in_discussion', 'In discussion'],
  ['quoted', 'Quoted'],
  ['postponed', 'Postponed'],
  ['confirmed', 'Confirmed'],
  ['no_response', 'No response'],
  ['not_interested', 'Not interested'],
  ['cancelled', 'Cancelled'],
  ['invalid', 'Invalid'],
];

function requiredMessage(label: string): string {
  return `Assign this lead before moving it to ${label}`;
}

describe('M2-08 lead assignee required after new (e2e)', () => {
  let app: INestApplication;
  let prisma: Prisma;
  let salesId: string;
  const agents = new Map<Role, SignedInAgent>();

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();

    for (const role of ['super_admin', 'sales'] as Role[]) {
      agents.set(role, await signInAs(app, role));
    }

    const session = await agent('sales').get('/api/auth/get-session').expect(200);
    salesId = session.body.user.id as string;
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

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) {
      throw new Error(`No signed-in agent for ${role}`);
    }
    return found;
  }

  function patch(id: string, body: Record<string, unknown>, role: Role = 'super_admin') {
    return agent(role).patch(`/api/v1/admin/leads/${id}`).send(body);
  }

  async function createSalesUser(name: string): Promise<string> {
    const user = await prisma.user.create({
      data: {
        id: randomUUID(),
        name,
        email: `assignee-${randomUUID()}@example.com`,
        role: 'sales',
        isActive: true,
        emailVerified: true,
      },
      select: { id: true },
    });
    return user.id;
  }

  async function stored(id: string) {
    return prisma.lead.findUniqueOrThrow({
      where: { id },
      select: { status: true, assignedToId: true },
    });
  }

  async function noteCount(leadId: string): Promise<number> {
    return prisma.leadNote.count({ where: { leadId } });
  }

  function expectAssigneeError(body: { errors: unknown }, message: string): void {
    expect(body.errors).toEqual([{ field: 'assignedToId', message }]);
  }

  it('M2-08 AC-1 moving an unassigned new lead to any later status is 400 and changes nothing', async () => {
    const lead = await createLead(prisma);

    for (const [status, label] of AFTER_NEW) {
      const response = await patch(lead.id, { status }, 'super_admin').expect(400);
      expect(response.body.message).toBe('Validation failed');
      expectAssigneeError(response.body, requiredMessage(label));
    }

    expect(await stored(lead.id)).toEqual({ status: 'new', assignedToId: null });
    expect(await noteCount(lead.id)).toBe(0);
  });

  it('M2-08 AC-2 a later status with an assignee in the same PATCH, or on an assigned lead, is 200', async () => {
    const bilalId = await createSalesUser('Bilal Ahmed');
    const together = await createLead(prisma);

    const response = await patch(together.id, {
      status: 'in_discussion',
      assignedToId: bilalId,
    }).expect(200);
    expect(response.body.status).toBe('in_discussion');
    expect(response.body.assignedTo).toEqual({ id: bilalId, name: 'Bilal Ahmed', image: null });
    expect(await noteCount(together.id)).toBe(2);

    const assigned = await createLead(prisma, { assignedToId: bilalId });
    const quoted = await patch(assigned.id, { status: 'quoted' }).expect(200);
    expect(quoted.body.status).toBe('quoted');
    expect(quoted.body.assignedTo).toEqual({ id: bilalId, name: 'Bilal Ahmed', image: null });
  });

  it('M2-08 AC-3 unassigning a lead past new is 400; unassigning while moving it back to new is 200', async () => {
    const bilalId = await createSalesUser('Bilal Ahmed');
    const lead = await createLead(prisma, { status: 'in_discussion', assignedToId: bilalId });

    const refused = await patch(lead.id, { assignedToId: null }).expect(400);
    expectAssigneeError(refused.body, UNASSIGN_MESSAGE);

    const refusedWithStatus = await patch(lead.id, {
      status: 'postponed',
      assignedToId: null,
    }).expect(400);
    expectAssigneeError(refusedWithStatus.body, UNASSIGN_MESSAGE);

    expect(await stored(lead.id)).toEqual({ status: 'in_discussion', assignedToId: bilalId });
    expect(await noteCount(lead.id)).toBe(0);

    const backToNew = await patch(lead.id, { status: 'new', assignedToId: null }).expect(200);
    expect(backToNew.body.status).toBe('new');
    expect(backToNew.body.assignedTo).toBeNull();
  });

  it('M2-08 AC-4 a new lead can still be assigned and unassigned; moving back to new keeps the assignee', async () => {
    const bilalId = await createSalesUser('Bilal Ahmed');
    const saraId = await createSalesUser('Sara Malik');
    const lead = await createLead(prisma);

    await patch(lead.id, { assignedToId: bilalId }).expect(200);
    await patch(lead.id, { assignedToId: saraId }).expect(200);
    const unassigned = await patch(lead.id, { assignedToId: null }).expect(200);
    expect(unassigned.body.assignedTo).toBeNull();

    const assigned = await createLead(prisma, { status: 'confirmed', assignedToId: bilalId });
    const backToNew = await patch(assigned.id, { status: 'new' }).expect(200);
    expect(backToNew.body.status).toBe('new');
    expect(backToNew.body.assignedTo).toEqual({ id: bilalId, name: 'Bilal Ahmed', image: null });
  });

  it('M2-08 AC-5 an old unassigned lead past new must get an assignee or go back to new', async () => {
    const bilalId = await createSalesUser('Bilal Ahmed');
    const lead = await createLead(prisma, { status: 'in_discussion' });

    const detail = await agent('super_admin').get(`/api/v1/admin/leads/${lead.id}`).expect(200);
    expect(detail.body).toMatchObject({ status: 'in_discussion', assignedTo: null });

    const same = await patch(lead.id, { status: 'in_discussion' }).expect(400);
    expectAssigneeError(same.body, requiredMessage('In discussion'));
    const confirmed = await patch(lead.id, { status: 'confirmed' }).expect(400);
    expectAssigneeError(confirmed.body, requiredMessage('Confirmed'));
    expect(await stored(lead.id)).toEqual({ status: 'in_discussion', assignedToId: null });

    await patch(lead.id, { assignedToId: bilalId }).expect(200);
    expect(await stored(lead.id)).toEqual({ status: 'in_discussion', assignedToId: bilalId });

    const other = await createLead(prisma, { status: 'quoted' });
    await patch(other.id, { status: 'new' }).expect(200);
    expect(await stored(other.id)).toEqual({ status: 'new', assignedToId: null });
  });

  it('M2-08 AC-6 a refused PATCH writes no Lead updated log line', async () => {
    const lead = await createLead(prisma);
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    try {
      await patch(lead.id, { status: 'invalid' }).expect(400);
      const lines = log.mock.calls.map((call) => String(call[0]));
      expect(lines.filter((line) => line.includes('Lead updated'))).toEqual([]);
    } finally {
      log.mockRestore();
    }
  });

  it('AC-7 sales gets 403 for any assignedToId and nothing changes; status-only still works', async () => {
    const otherSalesId = await createSalesUser('Sara Malik');
    const lead = await createLead(prisma, { assignedToId: salesId });
    const salesAgent = agent('sales');
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    try {
      // Any assignedToId is refused, even the caller's own id or `null`, and
      // even with a status alongside it. The refusal reads no lead, so a
      // random id answers the same.
      const attempts: Array<[string, Record<string, unknown>]> = [
        [lead.id, { assignedToId: otherSalesId }],
        [lead.id, { assignedToId: salesId }],
        [lead.id, { assignedToId: null }],
        [lead.id, { status: 'in_discussion', assignedToId: otherSalesId }],
        [randomUUID(), { assignedToId: otherSalesId }],
      ];

      for (const [id, body] of attempts) {
        const response = await salesAgent.patch(`/api/v1/admin/leads/${id}`).send(body).expect(403);
        expect(response.body.message).toBe(ASSIGN_NOT_ALLOWED_MESSAGE);
      }

      expect(await stored(lead.id)).toEqual({ status: 'new', assignedToId: salesId });
      expect(await noteCount(lead.id)).toBe(0);

      const warnLines = warn.mock.calls.map((call) => String(call[0]));
      const refusals = warnLines.filter((line) => line.includes('Lead assign refused'));
      expect(refusals.length).toBeGreaterThan(0);
      expect(refusals.join('\n')).toContain(`by=${salesId}`);
      expect(refusals.join('\n')).not.toContain('Sara Malik');
    } finally {
      warn.mockRestore();
    }

    // A status-only change on the lead assigned to them still works.
    const changed = await salesAgent
      .patch(`/api/v1/admin/leads/${lead.id}`)
      .send({ status: 'in_discussion' })
      .expect(200);
    expect(changed.body.status).toBe('in_discussion');
    expect(await stored(lead.id)).toEqual({ status: 'in_discussion', assignedToId: salesId });
  });
});
