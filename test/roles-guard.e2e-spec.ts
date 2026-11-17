import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { readFileSync } from 'node:fs';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { ROLES, type Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { RbacProbeModule } from './fixtures/rbac-probe.module.js';
import { signInAs } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 60_000 });

const SIGN_IN_MESSAGE = 'Please sign in to continue';
const DEACTIVATED_MESSAGE = 'Your account is deactivated';
const FORBIDDEN_MESSAGE = 'You do not have permission to do this';

type Probe = {
  name: string;
  path: string;
  method: 'get' | 'patch';
  allowed: Role[];
};

/** The four probe routes from the spec, with the roles the matrix allows. */
const PROBES: Probe[] = [
  {
    name: 'admin/__probe/staff (staff:update)',
    path: '/api/v1/admin/__probe/staff',
    method: 'get',
    allowed: ['super_admin'],
  },
  {
    name: 'admin/__probe/leads (leads:read)',
    path: '/api/v1/admin/__probe/leads',
    method: 'get',
    allowed: ['super_admin', 'admin', 'sales'],
  },
  {
    name: 'admin/__probe/leads (leads:update)',
    path: '/api/v1/admin/__probe/leads',
    method: 'patch',
    allowed: ['super_admin', 'admin', 'sales'],
  },
  {
    name: 'me/__probe (profile:read:own)',
    path: '/api/v1/me/__probe',
    method: 'get',
    allowed: [...ROLES],
  },
];

async function createApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule, RbacProbeModule],
  }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  return app;
}

function forbiddenRoles(probe: Probe): Role[] {
  return ROLES.filter((role) => !probe.allowed.includes(role));
}

describe('Roles guard and permissions (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof createTestPrismaClient>;

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    app = await createApp();
  });

  afterAll(async () => {
    if (app !== undefined) {
      await app.close();
    }
    await prisma.$disconnect();
  });

  it('AC-2 returns 401 without a session cookie', async () => {
    for (const probe of PROBES) {
      const response = await request(app.getHttpServer())[probe.method](probe.path).expect(401);

      expect(response.body).toEqual({
        statusCode: 401,
        message: SIGN_IN_MESSAGE,
        errors: [],
      });
    }
  });

  it('AC-3 returns 401 for an invalid, expired or signed-out session', async () => {
    const invalid = await request(app.getHttpServer())
      .get(PROBES[0].path)
      .set('Cookie', 'better-auth.session_token=not-a-real-session')
      .expect(401);
    expect(invalid.body.message).toBe(SIGN_IN_MESSAGE);

    const agent = await signInAs(app, 'super_admin');
    const session = await agent.get('/api/auth/get-session').expect(200);
    const userId = session.body.user.id as string;

    await prisma.session.updateMany({
      where: { userId },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    const expired = await agent.get(PROBES[0].path).expect(401);
    expect(expired.body.message).toBe(SIGN_IN_MESSAGE);

    const signedOutAgent = await signInAs(app, 'super_admin');
    await signedOutAgent.post('/api/auth/sign-out').expect(200);
    const signedOut = await signedOutAgent.get(PROBES[0].path).expect(401);
    expect(signedOut.body.message).toBe(SIGN_IN_MESSAGE);
  });

  for (const probe of PROBES) {
    it(`AC-4 allows each permitted role on ${probe.name}`, async () => {
      for (const role of probe.allowed) {
        const agent = await signInAs(app, role);
        await agent[probe.method](probe.path).expect(200);
      }
    });

    it(`AC-5 forbids each other role on ${probe.name}`, async () => {
      for (const role of forbiddenRoles(probe)) {
        const agent = await signInAs(app, role);
        const response = await agent[probe.method](probe.path).expect(403);

        expect(response.body).toEqual({
          statusCode: 403,
          message: FORBIDDEN_MESSAGE,
          errors: [],
        });
      }
    });
  }

  it('AC-6 only super_admin passes staff:update', async () => {
    for (const role of ['admin', 'sales', 'operations', 'accounts'] as const) {
      const agent = await signInAs(app, role);
      await agent.get('/api/v1/admin/__probe/staff').expect(403);
    }

    const superAdmin = await signInAs(app, 'super_admin');
    await superAdmin.get('/api/v1/admin/__probe/staff').expect(200);
  });

  it('AC-7 rejects a deactivated user on every request with a live session', async () => {
    const agent = await signInAs(app, 'operations');
    const session = await agent.get('/api/auth/get-session').expect(200);

    await prisma.user.update({
      where: { id: session.body.user.id as string },
      data: { isActive: false },
    });

    for (const probe of PROBES) {
      const response = await agent[probe.method](probe.path).expect(401);
      expect(response.body).toEqual({
        statusCode: 401,
        message: DEACTIVATED_MESSAGE,
        errors: [],
      });
    }

    // The message repeats on a second request: nothing is cached.
    const again = await agent.get(PROBES[0].path).expect(401);
    expect(again.body.message).toBe(DEACTIVATED_MESSAGE);
  });

  it('AC-8 CurrentUser ignores a userId sent by the client', async () => {
    const agent = await signInAs(app, 'customer');
    const session = await agent.get('/api/auth/get-session').expect(200);
    const otherId = '00000000-0000-4000-8000-000000000000';

    const response = await agent
      .get('/api/v1/me/__probe')
      .query({ userId: otherId })
      .send({ userId: otherId })
      .expect(200);

    expect(response.body.id).toBe(session.body.user.id);
    expect(response.body.role).toBe('customer');
    expect(response.body.id).not.toBe(otherId);
  });

  it('AC-10 signInAs returns a session with the requested role', async () => {
    for (const role of ROLES) {
      const agent = await signInAs(app, role);
      const session = await agent.get('/api/auth/get-session').expect(200);

      expect(session.body.user.role).toBe(role);
      expect(session.body.session).toBeDefined();
    }
  });

  it('AC-11 documents cookie auth and 401/403 on guarded operations', async () => {
    const document = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const schemes = document.body.components.securitySchemes as Record<
      string,
      { type?: string; in?: string; name?: string }
    >;
    const sessionScheme = Object.entries(schemes).find(
      ([, scheme]) =>
        scheme.type === 'apiKey' &&
        scheme.in === 'cookie' &&
        scheme.name === 'better-auth.session_token',
    );
    expect(sessionScheme).toBeDefined();
    const schemeName = sessionScheme?.[0] as string;

    const operation = document.body.paths['/api/v1/admin/__probe/leads'].patch;
    expect(operation.security).toEqual([{ [schemeName]: [] }]);
    expect(operation.responses['401']).toBeDefined();
    expect(operation.responses['403']).toBeDefined();
    expect(operation.responses['401'].content['application/json'].schema).toMatchObject({
      type: 'object',
    });

    const exported = JSON.parse(readFileSync('openapi.json', 'utf8')) as {
      paths: Record<string, unknown>;
      components: { securitySchemes?: Record<string, unknown> };
    };
    expect(exported.components.securitySchemes?.[schemeName]).toBeDefined();
    expect(Object.keys(exported.paths).filter((path) => path.includes('__probe'))).toEqual([]);
  });
});
