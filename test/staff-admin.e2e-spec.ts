import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { STAFF_ROLES, type Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { SELF_CHANGE_MESSAGE, STAFF_NOT_FOUND_MESSAGE } from '../src/staff/staff.logic.js';
import { signInAs, TEST_PASSWORD } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 90_000 });

type Prisma = ReturnType<typeof createTestPrismaClient>;

const FORBIDDEN_MESSAGE = 'You do not have permission to do this';
const SIGN_IN_MESSAGE = 'Please sign in to continue';

function uniqueEmail(label: string): string {
  return `${label}-${randomUUID()}@example.com`;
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
      .query({ q: tag, isActive: 'false' })
      .expect(200);
    expect(inactive.body.data.map((member: { id: string }) => member.id)).toEqual([operations.id]);

    const page = await agent
      .get('/api/v1/admin/staff')
      .query({ q: tag, page: 2, pageSize: 1 })
      .expect(200);
    expect(page.body.meta).toEqual({ page: 2, pageSize: 1, total: 2 });
    expect(page.body.data.map((member: { name: string }) => member.name)).toEqual([`Zara ${tag}`]);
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

    const forbidden: Role[] = ['sales', 'operations', 'accounts', 'customer'];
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
