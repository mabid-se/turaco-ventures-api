import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import type { AuthEmailKind, AuthEmailMessage } from './../src/auth/auth-email.js';
import { clearAuthEmails, getAuthEmails } from './../src/auth/auth-email.js';
import { configureApp } from './../src/common/setup-app.js';
import type { PrismaClient } from './../src/generated/prisma/client.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 60_000 });

const PASSWORD = 'Password123!';
const NEW_PASSWORD = 'NewPassword123!';

type Server = ReturnType<INestApplication['getHttpServer']>;

function createApp(): Promise<INestApplication> {
  return Test.createTestingModule({ imports: [AppModule] })
    .compile()
    .then(async (moduleRef) => {
      const app = moduleRef.createNestApplication({ logger: false });
      configureApp(app);
      await app.init();
      return app;
    });
}

function emailFor(label: string): string {
  return `${label}-${randomUUID()}@example.com`;
}

async function waitForAuthEmail(kind: AuthEmailKind, to: string): Promise<AuthEmailMessage> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const found = getAuthEmails(kind).find((mail) => mail.to === to);
    if (found !== undefined) {
      return found;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`No ${kind} email was recorded for ${to}`);
}

async function signUp(server: Server, email: string, password = PASSWORD) {
  return request(server).post('/api/auth/sign-up/email').send({
    name: 'Test User',
    email,
    password,
  });
}

async function signIn(server: Server, email: string, password = PASSWORD) {
  return request(server).post('/api/auth/sign-in/email').send({ email, password });
}

async function verifyEmail(server: Server, email: string): Promise<void> {
  const mail = await waitForAuthEmail('verification', email);
  const response = await request(server).get('/api/auth/verify-email').query({ token: mail.token });
  expect(response.status).toBe(200);
}

function expectSuccess(response: request.Response): void {
  expect([200, 201]).toContain(response.status);
}

describe('Better Auth setup (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  beforeAll(() => {
    prisma = createTestPrismaClient();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    clearAuthEmails();
    app = await createApp();
  });

  afterEach(async () => {
    if (app !== undefined) {
      await app.close();
    }
  });

  it('AC-1 mounts auth routes without changing the public M1 endpoints', async () => {
    const email = emailFor('ac1');
    const signup = await signUp(app.getHttpServer(), email);

    expectSuccess(signup);
    await request(app.getHttpServer()).get('/api/v1/public/destinations').expect(200);
  });

  it('AC-2 creates a customer user with active status on email signup', async () => {
    const email = emailFor('ac2');

    expectSuccess(await signUp(app.getHttpServer(), email));

    const user = await prisma.user.findUnique({ where: { email } });
    expect(user).not.toBeNull();
    expect(user?.role).toBe('customer');
    expect(user?.isActive).toBe(true);
    expect(user?.emailVerified).toBe(false);
  });

  it('AC-3 does not create a second user for a duplicate email', async () => {
    const email = emailFor('ac3');

    expectSuccess(await signUp(app.getHttpServer(), email));
    const duplicate = await signUp(app.getHttpServer(), email);

    expect(duplicate.status).toBeLessThan(500);
    expect(await prisma.user.count({ where: { email } })).toBe(1);
  });

  it('AC-4 blocks email/password sign-in before verification', async () => {
    const email = emailFor('ac4');
    expectSuccess(await signUp(app.getHttpServer(), email));

    const signin = await signIn(app.getHttpServer(), email);

    expect(signin.status).toBe(403);
    expect(JSON.stringify(signin.body).toLowerCase()).toContain('verif');
  });

  it('AC-5 enables Google and Facebook social sign-in', async () => {
    const google = await request(app.getHttpServer())
      .post('/api/auth/sign-in/social')
      .send({ provider: 'google', callbackURL: 'http://localhost:3000' });
    const facebook = await request(app.getHttpServer())
      .post('/api/auth/sign-in/social')
      .send({ provider: 'facebook', callbackURL: 'http://localhost:3000' });

    expect(google.status).toBe(200);
    expect(facebook.status).toBe(200);
    expect(google.body.url).toContain('accounts.google.com');
    expect(facebook.body.url).toContain('facebook.com');
  });

  it('AC-7 verifies the email and then allows email/password sign-in', async () => {
    const email = emailFor('ac7');
    expectSuccess(await signUp(app.getHttpServer(), email));

    await verifyEmail(app.getHttpServer(), email);
    const signin = await signIn(app.getHttpServer(), email);

    expect(signin.status).toBe(200);
    expect(signin.body.user.email).toBe(email);
    expect(signin.body.user.emailVerified).toBe(true);
  });

  it('AC-6 resets the password through the emailed token', async () => {
    const email = emailFor('ac6');
    expectSuccess(await signUp(app.getHttpServer(), email));
    await verifyEmail(app.getHttpServer(), email);

    const requested = await request(app.getHttpServer())
      .post('/api/auth/request-password-reset')
      .send({ email, redirectTo: 'http://localhost:3000/reset-password' });
    expect(requested.status).toBe(200);

    const mail = await waitForAuthEmail('reset', email);
    const reset = await request(app.getHttpServer())
      .post('/api/auth/reset-password')
      .send({ newPassword: NEW_PASSWORD, token: mail.token });
    expect(reset.status).toBe(200);

    expect((await signIn(app.getHttpServer(), email, NEW_PASSWORD)).status).toBe(200);
    expect((await signIn(app.getHttpServer(), email, PASSWORD)).status).not.toBe(200);
  });

  it('AC-8 rejects a deactivated user', async () => {
    const email = emailFor('ac8');
    expectSuccess(await signUp(app.getHttpServer(), email));
    await verifyEmail(app.getHttpServer(), email);
    await prisma.user.update({ where: { email }, data: { isActive: false } });

    const signin = await signIn(app.getHttpServer(), email);

    expect(signin.status).toBe(403);
  });

  it('AC-10 exposes the session user id and role to follow-up guards', async () => {
    const email = emailFor('ac10');
    const agent = request.agent(app.getHttpServer());

    expectSuccess(await signUp(app.getHttpServer(), email));
    await verifyEmail(app.getHttpServer(), email);
    const signedIn = await agent
      .post('/api/auth/sign-in/email')
      .send({ email, password: PASSWORD });
    expect(signedIn.status).toBe(200);

    const session = await agent.get('/api/auth/get-session');
    const user = await prisma.user.findUnique({ where: { email } });

    expect(session.status).toBe(200);
    expect(session.body.user.id).toBe(user?.id);
    expect(session.body.user.role).toBe('customer');
  });

  it('AC-10 (M2-05) Better Auth update-user and sign-up refuse a phone; name still works', async () => {
    const server = app.getHttpServer();
    const withPhone = emailFor('m2-05-signup-phone');

    const refusedSignup = await request(server).post('/api/auth/sign-up/email').send({
      name: 'Phone Signup',
      email: withPhone,
      password: PASSWORD,
      phone: '+923001234567',
    });
    expect(refusedSignup.status).toBe(400);
    expect(JSON.stringify(refusedSignup.body)).toContain('phone is not allowed to be set');
    expect(await prisma.user.count({ where: { email: withPhone } })).toBe(0);

    const email = emailFor('m2-05-update-user');
    expectSuccess(await signUp(server, email));
    await verifyEmail(server, email);

    const agent = request.agent(server);
    const signedIn = await agent
      .post('/api/auth/sign-in/email')
      .send({ email, password: PASSWORD });
    expect(signedIn.status).toBe(200);

    const refusedUpdate = await agent
      .post('/api/auth/update-user')
      .send({ phone: '+923001234567' });
    expect(refusedUpdate.status).toBe(400);
    expect(JSON.stringify(refusedUpdate.body)).toContain('phone is not allowed to be set');
    expect((await prisma.user.findUnique({ where: { email } }))?.phone).toBeNull();

    const nameUpdate = await agent.post('/api/auth/update-user').send({ name: 'Ayesha Khan' });
    expect(nameUpdate.status).toBe(200);
    expect((await prisma.user.findUnique({ where: { email } }))?.name).toBe('Ayesha Khan');
  });

  it("AC-11 exposes Better Auth's OpenAPI schema and links it from Swagger UI", async () => {
    const schema = await request(app.getHttpServer())
      .get('/api/auth/open-api/generate-schema')
      .expect(200);

    expect(schema.body.openapi).toMatch(/^3\.1/);
    expect(schema.body.servers[0]?.url).toMatch(/\/api\/auth$/);
    expect(schema.body.paths['/sign-up/email']).toBeDefined();
    expect(schema.body.paths['/sign-in/email']).toBeDefined();
    expect(schema.body.paths['/get-session']).toBeDefined();
    expect(schema.body.components.schemas.User).toBeDefined();

    const docs = await request(app.getHttpServer()).get('/api/docs').expect(200);
    expect(docs.text).not.toContain('.download-url-wrapper { display: none }');

    const initScript = await request(app.getHttpServer())
      .get('/api/docs/swagger-ui-init.js')
      .expect(200);
    expect(initScript.text).toContain('/api/auth/open-api/generate-schema');

    const businessDocument = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    expect(businessDocument.body.paths['/api/auth/sign-up/email']).toBeUndefined();
  });
});
