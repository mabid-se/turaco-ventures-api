import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { AuditService } from '../src/audit/audit.service.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { createLead, testNumber } from './factories/public-content.factory.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

const ADMIN = '/api/v1/admin';
const LOG = `${ADMIN}/audit-log`;
const ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];

type Entity = 'user' | 'payment' | 'expense' | 'quotation';

describe('M7-01 audit log (e2e)', () => {
  let app: INestApplication;
  const prisma = createTestPrismaClient();
  const agents = new Map<Role, SignedInAgent>();
  const ids = new Map<Role, string>();
  let serial = 0;

  beforeAll(async () => {
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    for (const role of ROLES) {
      const signed = await signInAs(app, role, { name: `${role} person` });
      agents.set(role, signed);
      const session = await signed.get('/api/auth/get-session').expect(200);
      ids.set(role, session.body.user.id as string);
    }
  });

  afterAll(async () => {
    await app?.close();
    await prisma.$disconnect();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) {
      throw new Error(`No signed-in agent for ${role}`);
    }
    return found;
  }

  function idOf(role: Role): string {
    return ids.get(role) as string;
  }

  function entries(entityId: string) {
    return prisma.auditLog.findMany({
      where: { entityId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  }

  async function createStaff(role: Role): Promise<string> {
    const row = await prisma.user.create({
      data: {
        id: randomUUID(),
        name: 'Sana Khan',
        email: `sana-${randomUUID()}@example.com`,
        emailVerified: true,
        role,
      },
    });
    return row.id;
  }

  async function createRun(): Promise<string> {
    const row = await prisma.tripRun.create({
      data: {
        number: testNumber('TR'),
        title: 'Hunza Valley',
        startDate: new Date('2026-10-28T00:00:00.000Z'),
        endDate: new Date('2026-11-01T00:00:00.000Z'),
        status: 'ongoing',
        customerName: 'Ayesha Khan',
        peopleCount: 4,
        createdById: idOf('super_admin'),
      },
    });
    return row.id;
  }

  async function createCategory(name: string): Promise<string> {
    serial += 1;
    const row = await prisma.expenseCategory.create({ data: { name: `${name} ${serial}` } });
    return row.id;
  }

  async function recordPayment(runId: string): Promise<{ id: string; receiptNumber: string }> {
    const response = await agent('accounts')
      .post(`${ADMIN}/trip-runs/${runId}/payments`)
      .send({ amount: 50_000, method: 'bank_transfer', reference: 'TRX-88213' })
      .expect(201);
    return { id: response.body.id as string, receiptNumber: response.body.receiptNumber as string };
  }

  /** An entry saved straight to the database, for the read tests. */
  async function seedEntry(data: {
    entity: Entity;
    entityId?: string;
    actor: Role;
    createdAt: string;
  }): Promise<string> {
    const row = await prisma.auditLog.create({
      data: {
        entity: data.entity,
        entityId: data.entityId ?? randomUUID(),
        actorId: idOf(data.actor),
        action: 'updated',
        summary: 'Seeded entry',
        before: { amount: 1 },
        after: { amount: 2 },
        createdAt: new Date(data.createdAt),
      },
    });
    return row.id;
  }

  it('AC-1 role change, deactivation and reactivation are audited', async () => {
    const sanaId = await createStaff('sales');
    const path = `${ADMIN}/staff/${sanaId}`;

    await agent('super_admin').patch(path).send({ role: 'admin' }).expect(200);
    await agent('super_admin').patch(path).send({ isActive: false }).expect(200);
    await agent('super_admin').patch(path).send({ isActive: true }).expect(200);

    const rows = await entries(sanaId);
    expect(rows.map((row) => row.action)).toEqual(['role_changed', 'deactivated', 'reactivated']);
    expect(rows[0]).toMatchObject({
      entity: 'user',
      actorId: idOf('super_admin'),
      summary: 'Sana Khan role changed: sales to admin',
      before: { role: 'sales' },
      after: { role: 'admin' },
    });
    expect(rows[1]).toMatchObject({ before: { isActive: true }, after: { isActive: false } });
  });

  it('AC-2 payment record, edit and archive are audited', async () => {
    const runId = await createRun();
    const { id, receiptNumber } = await recordPayment(runId);
    await agent('accounts')
      .patch(`${ADMIN}/payments/${id}`)
      .send({ amount: 60_000, note: 'Paid by Ali, 0300 1234567' })
      .expect(200);
    await agent('accounts').delete(`${ADMIN}/payments/${id}`).expect(204);

    const rows = await entries(id);
    expect(rows.map((row) => [row.entity, row.action, row.actorId])).toEqual([
      ['payment', 'created', idOf('accounts')],
      ['payment', 'updated', idOf('accounts')],
      ['payment', 'archived', idOf('accounts')],
    ]);
    expect(rows[0].summary).toBe(`Payment ${receiptNumber} created`);
    expect(rows[0]).toMatchObject({
      before: null,
      after: { amount: 50_000, method: 'bank_transfer', reference: 'changed' },
    });
    // AC-5: only the changed fields; the note's words are never stored.
    expect(rows[1]).toMatchObject({
      summary: `Payment ${receiptNumber} updated: amount, note`,
      before: { amount: 50_000, note: 'changed' },
      after: { amount: 60_000, note: 'changed' },
    });
    expect(JSON.stringify(rows)).not.toContain('Ali');
    expect(rows[2]).toMatchObject({ summary: `Payment ${receiptNumber} archived`, after: null });
  });

  it('AC-2 an edit that changes nothing writes no entry', async () => {
    const runId = await createRun();
    const { id } = await recordPayment(runId);
    await agent('accounts').patch(`${ADMIN}/payments/${id}`).send({ amount: 50_000 }).expect(200);

    expect((await entries(id)).map((row) => row.action)).toEqual(['created']);
  });

  it('AC-3 expense add, edit and archive are audited', async () => {
    const runId = await createRun();
    const fuel = await createCategory('Fuel');
    const created = await agent('accounts')
      .post(`${ADMIN}/trip-runs/${runId}/expenses`)
      .send({ categoryId: fuel, amount: 5_000, paymentMethod: 'cash', note: 'Jeep diesel' })
      .expect(201);
    const id = created.body.id as string;
    await agent('accounts').patch(`${ADMIN}/expenses/${id}`).send({ amount: 6_000 }).expect(200);
    await agent('accounts').delete(`${ADMIN}/expenses/${id}`).expect(204);

    const rows = await entries(id);
    expect(rows.map((row) => [row.entity, row.action, row.actorId])).toEqual([
      ['expense', 'created', idOf('accounts')],
      ['expense', 'updated', idOf('accounts')],
      ['expense', 'archived', idOf('accounts')],
    ]);
    expect(rows[0].after).toMatchObject({ amount: 5_000, paymentMethod: 'cash', note: 'changed' });
    expect(rows[1]).toMatchObject({ before: { amount: 5_000 }, after: { amount: 6_000 } });
    expect(rows[1].summary).toMatch(/^Fuel \d+ expense updated: amount$/);
    expect(JSON.stringify(rows)).not.toContain('diesel');
  });

  it('AC-4 quotation status change is audited', async () => {
    const lead = await createLead(prisma, { assignedToId: idOf('sales') });
    const quotation = await prisma.quotation.create({
      data: {
        number: 'QT-2026-0012',
        leadId: lead.id,
        createdById: idOf('sales'),
        type: 'trip',
        status: 'sent',
        sentAt: new Date(),
        validUntil: new Date('2099-01-01T00:00:00.000Z'),
        subtotal: 100_000,
        total: 100_000,
      },
    });

    await agent('sales')
      .patch(`${ADMIN}/quotations/${quotation.id}/status`)
      .send({ status: 'accepted' })
      .expect(200);

    const rows = await entries(quotation.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      entity: 'quotation',
      action: 'status_changed',
      actorId: idOf('sales'),
      summary: 'Quotation QT-2026-0012 status changed: sent to accepted',
      before: { status: 'sent' },
      after: { status: 'accepted' },
    });
  });

  it('AC-6 a failed entry rolls back the change', async () => {
    const runId = await createRun();
    const { id } = await recordPayment(runId);
    vi.spyOn(app.get(AuditService), 'record').mockRejectedValueOnce(new Error('disk full'));

    await agent('accounts').patch(`${ADMIN}/payments/${id}`).send({ amount: 70_000 }).expect(500);

    const payment = await prisma.payment.findUniqueOrThrow({ where: { id } });
    expect(payment.amount).toBe(50_000);
    expect((await entries(id)).map((row) => row.action)).toEqual(['created']);
  });

  it('AC-7 newest first, paged, actor shown', async () => {
    const entityId = randomUUID();
    const oldest = await seedEntry({
      entity: 'payment',
      entityId,
      actor: 'accounts',
      createdAt: '2025-01-01T05:00:00Z',
    });
    const middle = await seedEntry({
      entity: 'payment',
      entityId,
      actor: 'accounts',
      createdAt: '2025-01-02T05:00:00Z',
    });
    const newest = await seedEntry({
      entity: 'payment',
      entityId,
      actor: 'admin',
      createdAt: '2025-01-03T05:00:00Z',
    });

    const first = await agent('admin').get(LOG).query({ entityId, pageSize: 2 }).expect(200);
    expect(first.body.meta).toEqual({ page: 1, pageSize: 2, total: 3 });
    expect(first.body.data.map((row: { id: string }) => row.id)).toEqual([newest, middle]);
    expect(first.body.data[0]).toEqual({
      id: newest,
      createdAt: '2025-01-03T05:00:00.000Z',
      actor: { id: idOf('admin'), name: 'admin person', role: 'admin' },
      entity: 'payment',
      entityId,
      action: 'updated',
      summary: 'Seeded entry',
      before: { amount: 1 },
      after: { amount: 2 },
    });

    const second = await agent('admin').get(LOG).query({ entityId, pageSize: 2, page: 2 });
    expect(second.body.data.map((row: { id: string }) => row.id)).toEqual([oldest]);
  });

  it('AC-8 filters combine', async () => {
    // Pakistan days: 2024-03-10 runs from 2024-03-09T19:00Z to 2024-03-10T19:00Z.
    const match = await seedEntry({
      entity: 'payment',
      actor: 'accounts',
      createdAt: '2024-03-09T20:00:00Z',
    });
    await seedEntry({ entity: 'payment', actor: 'accounts', createdAt: '2024-03-09T18:00:00Z' });
    await seedEntry({ entity: 'quotation', actor: 'accounts', createdAt: '2024-03-10T10:00:00Z' });
    await seedEntry({ entity: 'payment', actor: 'admin', createdAt: '2024-03-10T10:00:00Z' });
    const late = await seedEntry({
      entity: 'payment',
      actor: 'accounts',
      createdAt: '2024-03-17T10:00:00Z',
    });

    const response = await agent('super_admin')
      .get(LOG)
      .query({ entity: 'payment', actorId: idOf('accounts'), from: '2024-03-10', to: '2024-03-16' })
      .expect(200);
    expect(response.body.data.map((row: { id: string }) => row.id)).toEqual([match]);

    const lateOnly = await agent('super_admin')
      .get(LOG)
      .query({ from: '2024-03-17', to: '2024-03-17' })
      .expect(200);
    expect(lateOnly.body.data.map((row: { id: string }) => row.id)).toEqual([late]);
  });

  it('AC-8 bad filters answer 400', async () => {
    const bad = [
      { entity: 'lead' },
      { entityId: 'not-a-uuid' },
      { actorId: '123' },
      { from: '2026-02-30' },
      { to: '12-05-2026' },
      { pageSize: 51 },
    ];
    for (const query of bad) {
      await agent('admin').get(LOG).query(query).expect(400);
    }
    const order = await agent('admin')
      .get(LOG)
      .query({ from: '2026-12-05', to: '2026-12-01' })
      .expect(400);
    expect(order.body.errors).toEqual([{ field: 'to', message: 'to must be on or after from' }]);
  });

  it('AC-9 each role allowed or forbidden', async () => {
    for (const role of ['super_admin', 'admin'] as const) {
      await agent(role).get(LOG).expect(200);
    }
    for (const role of ['sales', 'operations', 'accounts', 'customer'] as const) {
      await agent(role).get(LOG).expect(403);
    }
    await request(app.getHttpServer()).get(LOG).expect(401);
  });
});
