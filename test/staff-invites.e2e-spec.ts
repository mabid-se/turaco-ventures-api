import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { clearAuthEmails, getAuthEmails } from '../src/auth/auth-email.js';
import { formatDate } from '../src/common/format/format-date.logic.js';
import { configureApp } from '../src/common/setup-app.js';
import {
  ACCOUNT_EXISTS_MESSAGE,
  INVITE_ACCEPTED_MESSAGE,
  INVITE_EXPIRED_MESSAGE,
  INVITE_INVALID_MESSAGE,
  INVITE_NOT_FOUND_MESSAGE,
} from '../src/staff/staff.logic.js';
import { signInAs, TEST_PASSWORD, type SignedInAgent } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 90_000 });

type Prisma = ReturnType<typeof createTestPrismaClient>;
type Invite = { id: string; token: string };

const ACCEPT_BODY = { name: 'Ayesha Khan', password: TEST_PASSWORD };

function uniqueEmail(label: string): string {
  return `${label}-${randomUUID()}@example.com`;
}

describe('Staff invites (e2e)', () => {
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

  /** A unique forwarded IP keeps the per-route throttle out of unrelated tests. */
  function accept(token: string, body: object, ip: string): request.Test {
    return server()
      .post(`/api/v1/public/staff-invites/${token}/accept`)
      .set('X-Forwarded-For', ip)
      .send(body);
  }

  async function createInvite(
    agent: SignedInAgent,
    email: string,
    role = 'sales',
  ): Promise<Invite> {
    const response = await agent.post('/api/v1/admin/staff/invites').send({ email, role });
    expect(response.status).toBe(201);
    const inviteUrl = response.body.inviteUrl as string;
    return {
      id: response.body.id as string,
      token: new URL(inviteUrl).searchParams.get('token') ?? '',
    };
  }

  async function expireInvite(id: string): Promise<void> {
    await prisma.staffInvite.update({
      where: { id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
  }

  it('AC-1 super admin invites a sales user; row hashed, email sent with link', async () => {
    clearAuthEmails();
    const agent = await signInAs(app, 'super_admin');
    const email = `Ayesha-${randomUUID()}@Example.com`;
    const normalized = email.toLowerCase();

    const response = await agent
      .post('/api/v1/admin/staff/invites')
      .send({ email, role: 'sales' })
      .expect(201);

    expect(response.body).toMatchObject({
      email: normalized,
      role: 'sales',
      status: 'pending',
      invitedBy: { name: 'super_admin test user' },
    });
    expect(typeof response.body.id).toBe('string');
    expect(typeof response.body.createdAt).toBe('string');
    expect(String(response.body.inviteUrl)).toMatch(
      /^http:\/\/localhost:3000\/accept-invite\?token=.+$/,
    );

    const token = new URL(response.body.inviteUrl as string).searchParams.get('token') ?? '';
    const row = await prisma.staffInvite.findUniqueOrThrow({ where: { id: response.body.id } });
    expect(row.email).toBe(normalized);
    expect(row.role).toBe('sales');
    expect(row.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(row.tokenHash).not.toBe(token);
    expect(row.invitedById).toBe(response.body.invitedBy.id);
    expect(Math.round((row.expiresAt.getTime() - row.createdAt.getTime()) / 86_400_000)).toBe(7);

    const mail = getAuthEmails('staff-invite').find((entry) => entry.to === normalized);
    expect(mail?.url).toBe(response.body.inviteUrl);
    expect(mail?.text).toContain(response.body.inviteUrl as string);
    expect(mail?.text).toContain(formatDate(row.expiresAt));
  });

  it('AC-1 super admin invites an admin and the accepted invite creates an admin user', async () => {
    const agent = await signInAs(app, 'super_admin');
    const email = uniqueEmail('ac1-admin');

    const created = await agent
      .post('/api/v1/admin/staff/invites')
      .send({ email, role: 'admin' })
      .expect(201);
    expect(created.body).toMatchObject({ email, role: 'admin', status: 'pending' });

    const token = new URL(created.body.inviteUrl as string).searchParams.get('token') ?? '';
    const check = await server().get(`/api/v1/public/staff-invites/${token}`).expect(200);
    expect(check.body.role).toBe('admin');

    const accepted = await accept(token, ACCEPT_BODY, '203.0.113.10').expect(201);
    expect(accepted.body).toEqual({ email, role: 'admin' });

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(user.role).toBe('admin');

    const signedIn = request.agent(app.getHttpServer());
    await signedIn
      .post('/api/auth/sign-in/email')
      .send({ email, password: TEST_PASSWORD })
      .expect(200);
    const me = await signedIn.get('/api/v1/me').expect(200);
    expect(me.body.role).toBe('admin');
  });

  it('AC-2 re-invite revokes the old link', async () => {
    const agent = await signInAs(app, 'super_admin');
    const email = uniqueEmail('ac2-reinvite');

    const first = await createInvite(agent, email);
    const second = await createInvite(agent, email);
    expect(second.token).not.toBe(first.token);

    const firstRow = await prisma.staffInvite.findUniqueOrThrow({ where: { id: first.id } });
    expect(firstRow.revokedAt).not.toBeNull();

    await server().get(`/api/v1/public/staff-invites/${first.token}`).expect(404);
    const check = await server().get(`/api/v1/public/staff-invites/${second.token}`).expect(200);
    expect(check.body.expired).toBe(false);
  });

  it('AC-2 409 when the email has an account', async () => {
    const agent = await signInAs(app, 'super_admin');
    const email = uniqueEmail('ac2-existing');
    await prisma.user.create({
      data: {
        id: randomUUID(),
        name: 'Existing Customer',
        email,
        role: 'customer',
        emailVerified: true,
      },
    });
    clearAuthEmails();

    const response = await agent
      .post('/api/v1/admin/staff/invites')
      .send({ email, role: 'sales' })
      .expect(409);

    expect(response.body).toEqual({
      statusCode: 409,
      message: ACCOUNT_EXISTS_MESSAGE,
      errors: [],
    });
    expect(await prisma.staffInvite.count({ where: { email } })).toBe(0);
    expect(getAuthEmails('staff-invite').filter((entry) => entry.to === email)).toEqual([]);
  });

  it('AC-2 400 for customer role', async () => {
    const agent = await signInAs(app, 'super_admin');

    for (const role of ['customer', 'wizard']) {
      const response = await agent
        .post('/api/v1/admin/staff/invites')
        .send({ email: uniqueEmail('ac2-bad-role'), role })
        .expect(400);

      expect(response.body.message).toBe('Validation failed');
      expect(response.body.errors.length).toBeGreaterThan(0);
    }
  });

  it('AC-3 check returns the invite, expired flag and 404 for unusable tokens', async () => {
    const agent = await signInAs(app, 'super_admin');
    const email = uniqueEmail('ac3');
    const invite = await createInvite(agent, email);

    const check = await server().get(`/api/v1/public/staff-invites/${invite.token}`).expect(200);
    expect(check.body).toEqual({
      email,
      role: 'sales',
      expiresAt: expect.any(String),
      expired: false,
    });

    await expireInvite(invite.id);
    const expired = await server().get(`/api/v1/public/staff-invites/${invite.token}`).expect(200);
    expect(expired.body.expired).toBe(true);

    const unknown = await server().get(`/api/v1/public/staff-invites/${randomUUID()}`).expect(404);
    expect(unknown.body.message).toBe(INVITE_INVALID_MESSAGE);

    const revoked = await createInvite(agent, uniqueEmail('ac3-revoked'));
    await agent.delete(`/api/v1/admin/staff/invites/${revoked.id}`).expect(204);
    await server().get(`/api/v1/public/staff-invites/${revoked.token}`).expect(404);

    const accepted = await createInvite(agent, uniqueEmail('ac3-accepted'));
    await accept(accepted.token, ACCEPT_BODY, '203.0.113.11').expect(201);
    await server().get(`/api/v1/public/staff-invites/${accepted.token}`).expect(404);
  });

  it('AC-4 accept creates a verified staff user who can sign in', async () => {
    const agent = await signInAs(app, 'super_admin');
    const email = uniqueEmail('ac4');
    const invite = await createInvite(agent, email);
    clearAuthEmails();

    const response = await accept(invite.token, ACCEPT_BODY, '203.0.113.12').expect(201);
    expect(response.body).toEqual({ email, role: 'sales' });

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(user.name).toBe('Ayesha Khan');
    expect(user.role).toBe('sales');
    expect(user.isActive).toBe(true);
    expect(user.emailVerified).toBe(true);

    const account = await prisma.account.findFirstOrThrow({ where: { userId: user.id } });
    expect(account.providerId).toBe('credential');
    expect(account.accountId).toBe(user.id);
    expect(account.password).toBeDefined();
    expect(account.password).not.toBe(TEST_PASSWORD);

    const row = await prisma.staffInvite.findUniqueOrThrow({ where: { id: invite.id } });
    expect(row.acceptedAt).not.toBeNull();
    expect(row.acceptedUserId).toBe(user.id);

    expect(getAuthEmails('verification').filter((entry) => entry.to === email)).toEqual([]);

    const signedIn = request.agent(app.getHttpServer());
    await signedIn
      .post('/api/auth/sign-in/email')
      .send({ email, password: TEST_PASSWORD })
      .expect(200);
    const session = await signedIn.get('/api/auth/get-session').expect(200);
    expect(session.body.user.role).toBe('sales');
    expect(session.body.user.emailVerified).toBe(true);
  });

  it('AC-5 409 when expired', async () => {
    const agent = await signInAs(app, 'super_admin');
    const email = uniqueEmail('ac5-expired');
    const invite = await createInvite(agent, email);
    await expireInvite(invite.id);

    const response = await accept(invite.token, ACCEPT_BODY, '203.0.113.13').expect(409);
    expect(response.body.message).toBe(INVITE_EXPIRED_MESSAGE);
    expect(await prisma.user.count({ where: { email } })).toBe(0);
  });

  it('AC-5 404 on second accept', async () => {
    const agent = await signInAs(app, 'super_admin');

    const invite = await createInvite(agent, uniqueEmail('ac5-second'));
    await accept(invite.token, ACCEPT_BODY, '203.0.113.14').expect(201);
    const second = await accept(invite.token, ACCEPT_BODY, '203.0.113.14').expect(404);
    expect(second.body.message).toBe(INVITE_INVALID_MESSAGE);

    const revoked = await createInvite(agent, uniqueEmail('ac5-revoked'));
    await agent.delete(`/api/v1/admin/staff/invites/${revoked.id}`).expect(204);
    await accept(revoked.token, ACCEPT_BODY, '203.0.113.15').expect(404);

    await accept(randomUUID(), ACCEPT_BODY, '203.0.113.16').expect(404);
  });

  it('AC-5 400 for bad input', async () => {
    const agent = await signInAs(app, 'super_admin');
    const invite = await createInvite(agent, uniqueEmail('ac5-input'));

    const bodies = [
      { name: 'Ayesha Khan', password: 'short' },
      { name: 'Ayesha Khan', password: 'a'.repeat(129) },
      { name: '   ', password: TEST_PASSWORD },
    ];

    for (const body of bodies) {
      const response = await accept(invite.token, body, '203.0.113.17').expect(400);
      expect(response.body.message).toBe('Validation failed');
      expect(response.body.errors.length).toBeGreaterThan(0);
    }
  });

  it('AC-5 two parallel accepts create one user', async () => {
    const agent = await signInAs(app, 'super_admin');
    const email = uniqueEmail('ac5-parallel');
    const invite = await createInvite(agent, email);

    const [first, second] = await Promise.all([
      accept(invite.token, ACCEPT_BODY, '203.0.113.18'),
      accept(invite.token, ACCEPT_BODY, '203.0.113.18'),
    ]);

    expect([first.status, second.status].sort((a, b) => a - b)).toEqual([201, 404]);
    expect(await prisma.user.count({ where: { email } })).toBe(1);
  });

  it('AC-10 public invite routes answer without a cookie and return 429 when throttled', async () => {
    const ip = '203.0.113.200';

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await accept(randomUUID(), ACCEPT_BODY, ip);
      expect(response.status).toBe(404);
    }

    const throttled = await accept(randomUUID(), ACCEPT_BODY, ip);
    expect(throttled.status).toBe(429);
    expect(throttled.body.message).toBe('Too many requests');

    await server().get(`/api/v1/public/staff-invites/${randomUUID()}`).expect(404);
  });

  it('AC-12 lists only pending and expired invites, newest first, without token or link', async () => {
    const agent = await signInAs(app, 'super_admin');
    const prefix = `ac12-${randomUUID().slice(0, 8)}`;
    const pendingEmail = `${prefix}-pending@example.com`;
    const expiredEmail = `${prefix}-expired@example.com`;

    await createInvite(agent, pendingEmail);
    const expired = await createInvite(agent, expiredEmail);
    await expireInvite(expired.id);

    const accepted = await createInvite(agent, `${prefix}-accepted@example.com`);
    await accept(accepted.token, ACCEPT_BODY, '203.0.113.20').expect(201);
    const cancelled = await createInvite(agent, `${prefix}-cancelled@example.com`);
    await agent.delete(`/api/v1/admin/staff/invites/${cancelled.id}`).expect(204);

    const list = await agent.get('/api/v1/admin/staff/invites').query({ q: prefix }).expect(200);

    expect(list.body.meta).toEqual({ page: 1, pageSize: 20, total: 2 });
    expect(list.body.data.map((item: { email: string }) => item.email).sort()).toEqual(
      [pendingEmail, expiredEmail].sort(),
    );
    for (const item of list.body.data as Array<Record<string, unknown>>) {
      expect(item).toMatchObject({
        id: expect.any(String),
        email: expect.any(String),
        role: 'sales',
        status: expect.any(String),
        expiresAt: expect.any(String),
        createdAt: expect.any(String),
        invitedBy: { id: expect.any(String), name: expect.any(String) },
      });
      expect(item.token).toBeUndefined();
      expect(item.inviteUrl).toBeUndefined();
    }

    const dates = (list.body.data as Array<{ createdAt: string }>).map((item) =>
      new Date(item.createdAt).getTime(),
    );
    expect(dates).toEqual([...dates].sort((a, b) => b - a));

    const pendingOnly = await agent
      .get('/api/v1/admin/staff/invites')
      .query({ q: prefix, status: 'pending' })
      .expect(200);
    expect(pendingOnly.body.data.map((item: { email: string }) => item.email)).toEqual([
      pendingEmail,
    ]);
    expect(pendingOnly.body.data[0].status).toBe('pending');

    const expiredOnly = await agent
      .get('/api/v1/admin/staff/invites')
      .query({ q: prefix, status: 'expired' })
      .expect(200);
    expect(expiredOnly.body.data.map((item: { email: string }) => item.email)).toEqual([
      expiredEmail,
    ]);
    expect(expiredOnly.body.data[0].status).toBe('expired');

    const miss = await agent
      .get('/api/v1/admin/staff/invites')
      .query({ q: `${prefix}-nothing` })
      .expect(200);
    expect(miss.body.data).toEqual([]);
    expect(miss.body.meta.total).toBe(0);
  });

  it('AC-13 cancel hides the invite and kills its link', async () => {
    const agent = await signInAs(app, 'super_admin');
    const email = uniqueEmail('ac13-cancel');
    const invite = await createInvite(agent, email);

    const response = await agent.delete(`/api/v1/admin/staff/invites/${invite.id}`).expect(204);
    expect(response.text).toBe('');

    const row = await prisma.staffInvite.findUniqueOrThrow({ where: { id: invite.id } });
    expect(row.revokedAt).not.toBeNull();

    const list = await agent.get('/api/v1/admin/staff/invites').query({ q: email }).expect(200);
    expect(list.body.data).toEqual([]);

    await server().get(`/api/v1/public/staff-invites/${invite.token}`).expect(404);
    await accept(invite.token, ACCEPT_BODY, '203.0.113.21').expect(404);
  });

  it('AC-13 cancel twice is 204', async () => {
    const agent = await signInAs(app, 'super_admin');
    const invite = await createInvite(agent, uniqueEmail('ac13-twice'));

    await agent.delete(`/api/v1/admin/staff/invites/${invite.id}`).expect(204);
    await agent.delete(`/api/v1/admin/staff/invites/${invite.id}`).expect(204);
  });

  it('AC-13 409 for accepted, 404 for unknown', async () => {
    const agent = await signInAs(app, 'super_admin');
    const accepted = await createInvite(agent, uniqueEmail('ac13-accepted'));
    await accept(accepted.token, ACCEPT_BODY, '203.0.113.22').expect(201);

    const acceptedResponse = await agent
      .delete(`/api/v1/admin/staff/invites/${accepted.id}`)
      .expect(409);
    expect(acceptedResponse.body.message).toBe(INVITE_ACCEPTED_MESSAGE);

    const unknown = await agent.delete(`/api/v1/admin/staff/invites/${randomUUID()}`).expect(404);
    expect(unknown.body.message).toBe(INVITE_NOT_FOUND_MESSAGE);

    await agent.delete('/api/v1/admin/staff/invites/not-a-uuid').expect(400);
  });

  it('AC-13 a racing cancel and accept leave exactly one winner', async () => {
    const agent = await signInAs(app, 'super_admin');
    const invite = await createInvite(agent, uniqueEmail('ac13-race'));

    const [cancel, accepted] = await Promise.all([
      agent.delete(`/api/v1/admin/staff/invites/${invite.id}`),
      accept(invite.token, ACCEPT_BODY, '203.0.113.23'),
    ]);

    const statuses = [cancel.status, accepted.status].sort((a, b) => a - b);
    expect([
      [204, 404],
      [201, 409],
    ]).toContainEqual(statuses);

    const row = await prisma.staffInvite.findUniqueOrThrow({ where: { id: invite.id } });
    const winners = [row.acceptedAt !== null, row.revokedAt !== null].filter(Boolean);
    expect(winners).toHaveLength(1);
  });
});
