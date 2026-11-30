import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomInt, randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { STAFF_ROLES, type Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { SELF_CHANGE_MESSAGE, STAFF_NOT_FOUND_MESSAGE } from '../src/staff/staff.logic.js';
import { createLead } from './factories/public-content.factory.js';
import { signInAs, TEST_PASSWORD } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 90_000 });

type Prisma = ReturnType<typeof createTestPrismaClient>;

const FORBIDDEN_MESSAGE = 'You do not have permission to do this';
const SIGN_IN_MESSAGE = 'Please sign in to continue';

function uniqueEmail(label: string): string {
  return `${label}-${randomUUID()}@example.com`;
}

/** Seven random digits, so each test's phone numbers match only its own rows. */
function sevenDigits(): string {
  return String(randomInt(1_000_000, 10_000_000));
}

describe('Admin staff (e2e)', () => {
  let app: INestApplication;
  let prisma: Prisma;

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    if (app !== undefined) {
      await app.close();
    }
    await prisma.$disconnect();
  });

  function server(): ReturnType<typeof request> {
    return request(app.getHttpServer());
  }

  async function createMember(input: {
    name: string;
    role: Role;
    email?: string;
    isActive?: boolean;
    phone?: string | null;
    secondPhone?: string | null;
    image?: string | null;
  }): Promise<{ id: string; email: string }> {
    return prisma.user.create({
      data: {
        id: randomUUID(),
        name: input.name,
        email: input.email ?? uniqueEmail(`staff-${input.role}`),
        role: input.role,
        isActive: input.isActive ?? true,
        emailVerified: true,
        phone: input.phone ?? null,
        secondPhone: input.secondPhone ?? null,
        image: input.image ?? null,
      },
      select: { id: true, email: true },
    });
  }

  it('AC-6 lists staff only, paginated, filtered and searched', async () => {
    const agent = await signInAs(app, 'super_admin');
    const tag = `ac6-${randomUUID().slice(0, 8)}`;
    const sales = await createMember({
      name: `Zara ${tag}`,
      role: 'sales',
      phone: '+923001234567',
    });
    const operations = await createMember({
      name: `Bilal ${tag}`,
      role: 'operations',
      isActive: false,
    });
    await createMember({ name: `Customer ${tag}`, role: 'customer' });

    const staffInDb = await prisma.user.count({ where: { role: { in: [...STAFF_ROLES] } } });
    const all = await agent.get('/api/v1/admin/staff').expect(200);
    expect(all.body.meta.total).toBe(staffInDb);
    expect(
      (all.body.data as Array<{ role: string }>).every((member) => member.role !== 'customer'),
    ).toBe(true);

    const searched = await agent
      .get('/api/v1/admin/staff')
      .query({ q: tag.toUpperCase() })
      .expect(200);
    expect(searched.body.meta).toEqual({ page: 1, pageSize: 20, total: 2 });
    expect(searched.body.data.map((member: { name: string }) => member.name)).toEqual([
      `Bilal ${tag}`,
      `Zara ${tag}`,
    ]);

    const byEmail = await agent.get('/api/v1/admin/staff').query({ q: sales.email }).expect(200);
    expect(byEmail.body.data).toHaveLength(1);
    expect(byEmail.body.data[0]).toMatchObject({
      id: sales.id,
      name: `Zara ${tag}`,
      email: sales.email,
      phone: '+923001234567',
      role: 'sales',
      isActive: true,
      createdAt: expect.any(String),
    });

    const byRole = await agent
      .get('/api/v1/admin/staff')
      .query({ q: tag, role: 'operations' })
      .expect(200);
    expect(byRole.body.data.map((member: { id: string }) => member.id)).toEqual([operations.id]);
    expect(byRole.body.data[0].phone).toBeNull();

    const inactive = await agent
      .get('/api/v1/admin/staff')
      .query({ q: tag, status: 'deactivated' })
      .expect(200);
    expect(inactive.body.data.map((member: { id: string }) => member.id)).toEqual([operations.id]);

    const page = await agent
      .get('/api/v1/admin/staff')
      .query({ q: tag, page: 2, pageSize: 1 })
      .expect(200);
    expect(page.body.meta).toEqual({ page: 2, pageSize: 1, total: 2 });
    expect(page.body.data.map((member: { name: string }) => member.name)).toEqual([`Zara ${tag}`]);
  });

  it('AC-9 (M2-14) staff rows carry image', async () => {
    const agent = await signInAs(app, 'super_admin');
    const tag = `m214-ac9-${randomUUID().slice(0, 8)}`;
    const withPhoto = await createMember({
      name: `Amna ${tag}`,
      role: 'sales',
      image: 'https://lh3.googleusercontent.com/a/amna',
    });
    const noPhoto = await createMember({ name: `Basit ${tag}`, role: 'sales' });

    const response = await agent.get('/api/v1/admin/staff').query({ q: tag }).expect(200);

    expect(response.body.data).toEqual([
      expect.objectContaining({
        id: withPhoto.id,
        image: 'https://lh3.googleusercontent.com/a/amna',
      }),
      expect.objectContaining({ id: noPhoto.id, image: null }),
    ]);
  });

  it('AC-10 (M2-14) role and status filters take several values and an exclude form', async () => {
    const agent = await signInAs(app, 'super_admin');
    const tag = `m214-ac10-${randomUUID().slice(0, 8)}`;
    await createMember({ name: `Sales ${tag}`, role: 'sales' });
    await createMember({ name: `Admin ${tag}`, role: 'admin' });
    await createMember({ name: `Operations ${tag}`, role: 'operations', isActive: false });
    await createMember({ name: `Accounts ${tag}`, role: 'accounts' });

    async function names(query: Record<string, unknown>): Promise<string[]> {
      const response = await agent
        .get('/api/v1/admin/staff')
        .query({ q: tag, ...query })
        .expect(200);
      return (response.body.data as Array<{ name: string }>).map(
        (row) => row.name.split(' ')[0] ?? '',
      );
    }

    expect(await names({ role: ['sales', 'admin'] })).toEqual(['Admin', 'Sales']);
    expect(await names({ role: ['sales', 'admin'], roleMode: 'exclude' })).toEqual([
      'Accounts',
      'Operations',
    ]);
    expect(await names({ status: 'deactivated' })).toEqual(['Operations']);
    expect(await names({ status: 'active', statusMode: 'exclude' })).toEqual(['Operations']);
    expect(await names({ status: ['active', 'deactivated'] })).toHaveLength(4);
    expect(await names({ status: ['active', 'deactivated'], statusMode: 'exclude' })).toEqual([]);
    expect(await names({ role: 'sales', roleMode: 'exclude', status: 'active' })).toEqual([
      'Accounts',
      'Admin',
    ]);

    for (const query of [
      { role: 'customer' },
      { status: 'gone' },
      { roleMode: 'none' },
      { statusMode: 'all' },
    ]) {
      const response = await agent.get('/api/v1/admin/staff').query(query).expect(400);
      expect(response.body.message).toBe('Validation failed');
      expect(response.body.errors[0].field).toBe(Object.keys(query)[0]);
    }
  });

  async function searchIds(
    agent: Awaited<ReturnType<typeof signInAs>>,
    query: Record<string, unknown>,
  ): Promise<string[]> {
    const response = await agent.get('/api/v1/admin/staff').query(query).expect(200);
    return (response.body.data as Array<{ id: string }>).map((row) => row.id);
  }

  it('M2-15 AC-1 local form finds the staff member', async () => {
    const agent = await signInAs(app, 'super_admin');
    const digits = sevenDigits();
    const bilal = await createMember({
      name: 'Bilal Ahmed',
      role: 'sales',
      phone: `+92300${digits}`,
    });

    expect(await searchIds(agent, { q: `0300 ${digits}` })).toEqual([bilal.id]);
  });

  it('M2-15 AC-2 international, bare and dashed forms match', async () => {
    const agent = await signInAs(app, 'super_admin');
    const digits = sevenDigits();
    const bilal = await createMember({
      name: 'Bilal Ahmed',
      role: 'sales',
      phone: `+92300${digits}`,
    });

    for (const q of [`+92 300 ${digits}`, `92300${digits}`, `300${digits}`, `0300-${digits}`]) {
      expect(await searchIds(agent, { q })).toContain(bilal.id);
    }
  });

  it('M2-15 AC-3 last digits match', async () => {
    const agent = await signInAs(app, 'super_admin');
    const digits = sevenDigits();
    const bilal = await createMember({
      name: 'Bilal Ahmed',
      role: 'sales',
      phone: `+92300${digits}`,
    });

    expect(await searchIds(agent, { q: digits })).toContain(bilal.id);
  });

  it('M2-15 AC-4 other phones and unknown numbers do not match', async () => {
    const agent = await signInAs(app, 'super_admin');
    const digits = sevenDigits();
    const bilal = await createMember({
      name: 'Bilal Ahmed',
      role: 'sales',
      phone: `+92300${digits}`,
    });
    const ayesha = await createMember({
      name: 'Ayesha Khan',
      role: 'sales',
      phone: `+92321${sevenDigits()}`,
    });

    const ids = await searchIds(agent, { q: `0300 ${digits}` });
    expect(ids).toEqual([bilal.id]);
    expect(ids).not.toContain(ayesha.id);

    const nobody = await agent
      .get('/api/v1/admin/staff')
      .query({ q: `0399 ${sevenDigits()}` })
      .expect(200);
    expect(nobody.body.data).toEqual([]);
    expect(nobody.body.meta.total).toBe(0);
  });

  it('M2-15 AC-5 fewer than 4 digits is not a phone search', async () => {
    const agent = await signInAs(app, 'super_admin');
    const digits = sevenDigits();
    // No digits in the name or email, so only the phone could match.
    const bilal = await createMember({
      name: 'Bilal Shortsearch',
      role: 'sales',
      email: 'bilal-shortsearch@example.com',
      phone: `+92300${digits}`,
    });

    expect(await searchIds(agent, { q: digits.slice(0, 3) })).not.toContain(bilal.id);
    expect(await searchIds(agent, { q: digits.slice(0, 4) })).toContain(bilal.id);
  });

  it('M2-15 AC-6 second phone does not match', async () => {
    const agent = await signInAs(app, 'super_admin');
    const second = sevenDigits();
    const bilal = await createMember({
      name: 'Bilal Ahmed',
      role: 'sales',
      phone: `+92300${sevenDigits()}`,
      secondPhone: `+92333${second}`,
    });

    expect(await searchIds(agent, { q: `0333 ${second}` })).not.toContain(bilal.id);
  });

  it('M2-15 AC-8 phone search combines with the role filter', async () => {
    const agent = await signInAs(app, 'super_admin');
    const digits = sevenDigits();
    const bilal = await createMember({
      name: 'Bilal Ahmed',
      role: 'sales',
      phone: `+92300${digits}`,
    });
    const q = `0300 ${digits}`;

    expect(await searchIds(agent, { q, role: 'operations' })).toEqual([]);
    expect(await searchIds(agent, { q, role: 'sales', status: 'active' })).toEqual([bilal.id]);
  });

  it('AC-7 role change applies on the next request', async () => {
    const superAdmin = await signInAs(app, 'super_admin');
    const salesAgent = await signInAs(app, 'sales');
    const session = await salesAgent.get('/api/auth/get-session').expect(200);
    const userId = session.body.user.id as string;

    await salesAgent.get('/api/v1/admin/staff').expect(403);

    const response = await superAdmin
      .patch(`/api/v1/admin/staff/${userId}`)
      .send({ role: 'super_admin' })
      .expect(200);
    expect(response.body).toMatchObject({ id: userId, role: 'super_admin', isActive: true });

    await salesAgent.get('/api/v1/admin/staff').expect(200);
  });

  it('AC-1 super admin changes a role to admin; the staff list filters by admin; /me shows admin', async () => {
    const superAdmin = await signInAs(app, 'super_admin');
    const target = await createMember({ name: 'Office Manager', role: 'sales' });

    const changed = await superAdmin
      .patch(`/api/v1/admin/staff/${target.id}`)
      .send({ role: 'admin' })
      .expect(200);
    expect(changed.body).toMatchObject({ id: target.id, role: 'admin' });

    const listed = await superAdmin
      .get('/api/v1/admin/staff')
      .query({ q: target.email, role: 'admin' })
      .expect(200);
    expect(listed.body.data.map((member: { id: string }) => member.id)).toEqual([target.id]);

    const adminAgent = await signInAs(app, 'admin');
    const me = await adminAgent.get('/api/v1/me').expect(200);
    expect(me.body.role).toBe('admin');
  });

  it('AC-2 an admin gets 403 on every staff and invite route', async () => {
    const adminAgent = await signInAs(app, 'admin');
    const target = await createMember({ name: 'Admin target', role: 'sales' });

    const responses = await Promise.all([
      adminAgent.get('/api/v1/admin/staff'),
      adminAgent.patch(`/api/v1/admin/staff/${target.id}`).send({ role: 'operations' }),
      adminAgent.get('/api/v1/admin/staff/invites'),
      adminAgent
        .post('/api/v1/admin/staff/invites')
        .send({ email: uniqueEmail('ac2-admin'), role: 'sales' }),
      adminAgent.delete(`/api/v1/admin/staff/invites/${randomUUID()}`),
    ]);

    for (const response of responses) {
      expect(response.status).toBe(403);
      expect(response.body).toEqual({
        statusCode: 403,
        message: FORBIDDEN_MESSAGE,
        errors: [],
      });
    }

    const stored = await prisma.user.findUniqueOrThrow({ where: { id: target.id } });
    expect(stored.role).toBe('sales');
  });

  it('AC-11 deactivating or re-roling a sales user unassigns their leads with a history note', async () => {
    const superAdmin = await signInAs(app, 'super_admin');
    const superSession = await superAdmin.get('/api/auth/get-session').expect(200);
    const superAdminId = superSession.body.user.id as string;

    // Deactivation: every open lead is unassigned, closed leads keep the person.
    const salesAgent = await signInAs(app, 'sales', { name: 'Ayesha Khan' });
    const salesSession = await salesAgent.get('/api/auth/get-session').expect(200);
    const salesId = salesSession.body.user.id as string;

    const openIds: string[] = [];
    for (const status of ['new', 'in_discussion', 'quoted', 'postponed', 'no_response'] as const) {
      openIds.push((await createLead(prisma, { status, assignedToId: salesId })).id);
    }
    const closed = await createLead(prisma, {
      status: 'confirmed',
      assignedToId: salesId,
    });
    // An archived lead is not touched, even though its status is open.
    const archived = await createLead(prisma, {
      status: 'quoted',
      assignedToId: salesId,
      deletedAt: new Date('2026-11-01T00:00:00.000Z'),
    });

    await superAdmin.patch(`/api/v1/admin/staff/${salesId}`).send({ isActive: false }).expect(200);

    for (const id of openIds) {
      const lead = await prisma.lead.findUniqueOrThrow({
        where: { id },
        select: { assignedToId: true },
      });
      expect(lead.assignedToId).toBeNull();
      const notes = await prisma.leadNote.findMany({
        where: { leadId: id },
        select: { text: true, authorId: true, kind: true },
      });
      // M2-13 AC-11: the unassign note is a history note.
      expect(notes).toEqual([
        {
          text: 'Unassigned from Ayesha Khan (deactivated)',
          authorId: superAdminId,
          kind: 'history',
        },
      ]);
    }

    const closedRow = await prisma.lead.findUniqueOrThrow({
      where: { id: closed.id },
      select: { assignedToId: true },
    });
    expect(closedRow.assignedToId).toBe(salesId);
    expect(await prisma.leadNote.count({ where: { leadId: closed.id } })).toBe(0);

    const archivedRow = await prisma.lead.findUniqueOrThrow({
      where: { id: archived.id },
      select: { assignedToId: true },
    });
    expect(archivedRow.assignedToId).toBe(salesId);
    expect(await prisma.leadNote.count({ where: { leadId: archived.id } })).toBe(0);

    // Role change to a role that cannot hold leads.
    const secondAgent = await signInAs(app, 'sales', { name: 'Bilal Ahmed' });
    const secondSession = await secondAgent.get('/api/auth/get-session').expect(200);
    const secondId = secondSession.body.user.id as string;
    const roleLead = await createLead(prisma, { status: 'new', assignedToId: secondId });

    await superAdmin
      .patch(`/api/v1/admin/staff/${secondId}`)
      .send({ role: 'accounts' })
      .expect(200);

    expect(
      (await prisma.lead.findUniqueOrThrow({ where: { id: roleLead.id } })).assignedToId,
    ).toBeNull();
    expect(
      await prisma.leadNote.findMany({
        where: { leadId: roleLead.id },
        select: { text: true, authorId: true },
      }),
    ).toEqual([
      { text: 'Unassigned from Bilal Ahmed (role changed to Accounts)', authorId: superAdminId },
    ]);

    // sales -> admin keeps the leads (both roles can hold them).
    const thirdAgent = await signInAs(app, 'sales', { name: 'Sara Malik' });
    const thirdSession = await thirdAgent.get('/api/auth/get-session').expect(200);
    const thirdId = thirdSession.body.user.id as string;
    const keptLead = await createLead(prisma, { status: 'new', assignedToId: thirdId });

    await superAdmin.patch(`/api/v1/admin/staff/${thirdId}`).send({ role: 'admin' }).expect(200);
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: keptLead.id } })).assignedToId).toBe(
      thirdId,
    );
    expect(await prisma.leadNote.count({ where: { leadId: keptLead.id } })).toBe(0);

    // A refused staff change writes nothing.
    const ownLead = await createLead(prisma, { status: 'new', assignedToId: superAdminId });
    const refused = await superAdmin
      .patch(`/api/v1/admin/staff/${superAdminId}`)
      .send({ isActive: false })
      .expect(409);
    expect(refused.body.message).toBe(SELF_CHANGE_MESSAGE);
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: ownLead.id } })).assignedToId).toBe(
      superAdminId,
    );
  });

  it('AC-8 deactivate revokes sessions and blocks sign-in; reactivate allows it', async () => {
    const superAdmin = await signInAs(app, 'super_admin');
    const operationsAgent = await signInAs(app, 'operations');
    const session = await operationsAgent.get('/api/auth/get-session').expect(200);
    const userId = session.body.user.id as string;
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });

    expect(await prisma.session.count({ where: { userId } })).toBeGreaterThan(0);

    const response = await superAdmin
      .patch(`/api/v1/admin/staff/${userId}`)
      .send({ isActive: false })
      .expect(200);
    expect(response.body.isActive).toBe(false);

    expect(await prisma.session.count({ where: { userId } })).toBe(0);
    const oldSession = await operationsAgent.get('/api/v1/admin/staff').expect(401);
    expect(oldSession.body.message).toBe(SIGN_IN_MESSAGE);

    const refused = await server()
      .post('/api/auth/sign-in/email')
      .send({ email: user.email, password: TEST_PASSWORD });
    expect(refused.status).toBe(403);

    await superAdmin.patch(`/api/v1/admin/staff/${userId}`).send({ isActive: true }).expect(200);

    await server()
      .post('/api/auth/sign-in/email')
      .send({ email: user.email, password: TEST_PASSWORD })
      .expect(200);
  });

  it('AC-9 PATCH returns 409, 404 and 400 for the guarded cases', async () => {
    const agent = await signInAs(app, 'super_admin');
    const session = await agent.get('/api/auth/get-session').expect(200);
    const ownId = session.body.user.id as string;
    const target = await createMember({ name: 'PATCH target', role: 'sales' });
    const customer = await createMember({ name: 'Customer target', role: 'customer' });

    const selfRole = await agent
      .patch(`/api/v1/admin/staff/${ownId}`)
      .send({ role: 'sales' })
      .expect(409);
    expect(selfRole.body.message).toBe(SELF_CHANGE_MESSAGE);

    const selfOff = await agent
      .patch(`/api/v1/admin/staff/${ownId}`)
      .send({ isActive: false })
      .expect(409);
    expect(selfOff.body.message).toBe(SELF_CHANGE_MESSAGE);

    const unknown = await agent
      .patch(`/api/v1/admin/staff/${randomUUID()}`)
      .send({ role: 'sales' })
      .expect(404);
    expect(unknown.body.message).toBe(STAFF_NOT_FOUND_MESSAGE);

    const customerResponse = await agent
      .patch(`/api/v1/admin/staff/${customer.id}`)
      .send({ role: 'sales' })
      .expect(404);
    expect(customerResponse.body.message).toBe(STAFF_NOT_FOUND_MESSAGE);

    const customerRole = await agent
      .patch(`/api/v1/admin/staff/${target.id}`)
      .send({ role: 'customer' })
      .expect(400);
    expect(customerRole.body.errors.length).toBeGreaterThan(0);

    const empty = await agent.patch(`/api/v1/admin/staff/${target.id}`).send({}).expect(400);
    expect(empty.body.errors.length).toBeGreaterThan(0);

    await agent.patch('/api/v1/admin/staff/not-a-uuid').send({ role: 'sales' }).expect(400);
  });

  it('AC-10 super_admin is allowed and every other role is forbidden on all five routes', async () => {
    const superAdmin = await signInAs(app, 'super_admin');
    const target = await createMember({ name: 'Role target', role: 'sales' });
    const inviteEmail = uniqueEmail('ac10');

    await superAdmin.get('/api/v1/admin/staff').expect(200);
    await superAdmin.patch(`/api/v1/admin/staff/${target.id}`).send({ isActive: true }).expect(200);
    await superAdmin.get('/api/v1/admin/staff/invites').expect(200);
    const created = await superAdmin
      .post('/api/v1/admin/staff/invites')
      .send({ email: inviteEmail, role: 'sales' })
      .expect(201);
    await superAdmin.delete(`/api/v1/admin/staff/invites/${created.body.id}`).expect(204);

    const forbidden: Role[] = ['admin', 'sales', 'operations', 'accounts', 'customer'];
    for (const role of forbidden) {
      const agent = await signInAs(app, role);
      const responses = await Promise.all([
        agent.get('/api/v1/admin/staff'),
        agent.patch(`/api/v1/admin/staff/${target.id}`).send({ role: 'operations' }),
        agent.get('/api/v1/admin/staff/invites'),
        agent
          .post('/api/v1/admin/staff/invites')
          .send({ email: uniqueEmail('ac10-forbidden'), role: 'sales' }),
        agent.delete(`/api/v1/admin/staff/invites/${randomUUID()}`),
      ]);

      for (const response of responses) {
        expect(response.status).toBe(403);
        expect(response.body).toEqual({
          statusCode: 403,
          message: FORBIDDEN_MESSAGE,
          errors: [],
        });
      }
    }
  });

  it('AC-10 signed out gets 401 on all five admin staff routes', async () => {
    const targetId = randomUUID();
    const responses = await Promise.all([
      server().get('/api/v1/admin/staff'),
      server().patch(`/api/v1/admin/staff/${targetId}`).send({ role: 'sales' }),
      server().get('/api/v1/admin/staff/invites'),
      server()
        .post('/api/v1/admin/staff/invites')
        .send({ email: uniqueEmail('signed-out'), role: 'sales' }),
      server().delete(`/api/v1/admin/staff/invites/${targetId}`),
    ]);

    for (const response of responses) {
      expect(response.status).toBe(401);
      expect(response.body.message).toBe(SIGN_IN_MESSAGE);
    }
  });
});
