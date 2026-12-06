import type { INestApplication } from '@nestjs/common';
import { DiscoveryModule, DiscoveryService } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { hasPermission, ROLES, type Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { RbacProbeModule } from './fixtures/rbac-probe.module.js';
import { signInAs } from './helpers/auth-session.js';
import { collectRoutes, type DiscoveredRoute, needsPermission } from './helpers/route-discovery.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

/**
 * M7-03 role matrix (AC-5, AC-6, Q2 A, Q3 A): every guarded route, called by
 * every role and by a guest. A role without the route's permission gets `403`,
 * a guest gets `401`, and a role with it is let through (any answer except
 * `401` or `403`; each feature's own tests check the real success). Routes are
 * read from the running app, so a new route joins the matrix by itself.
 */

vi.setConfig({ testTimeout: 300_000 });

/** Any id: the matrix checks who gets past the guard, not what is found. */
const SAMPLE_ID = '00000000-0000-4000-8000-000000000000';
const WRITES = new Set(['post', 'put', 'patch']);

type Caller = Role | 'guest';
type Agent = ReturnType<typeof request.agent> | ReturnType<typeof request>;

async function createApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule, RbacProbeModule, DiscoveryModule],
  })
    // About 600 calls from one address would hit the rate limit (60 a minute)
    // before the permission guard runs; throttling has its own tests.
    .overrideGuard(ThrottlerGuard)
    .useValue({ canActivate: () => true })
    .compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  return app;
}

function expectedAnswer(caller: Caller, route: DiscoveredRoute): string {
  if (caller === 'guest') {
    return '401';
  }
  return hasPermission(caller, route.permission ?? '') ? 'let through' : '403';
}

function actualAnswer(status: number): string {
  return status === 401 || status === 403 ? String(status) : 'let through';
}

async function call(agent: Agent, route: DiscoveredRoute): Promise<number> {
  const url = route.path.replace(/:[A-Za-z]+/g, SAMPLE_ID);
  const pending = agent[route.method](url);
  const response = await (WRITES.has(route.method) ? pending.send({}) : pending);
  return response.status;
}

/** One line per route where the caller got a different answer than expected. */
async function mismatches(caller: Caller, agent: Agent, routes: DiscoveredRoute[]) {
  const wrong: string[] = [];
  for (const route of routes) {
    const status = await call(agent, route);
    const expected = expectedAnswer(caller, route);
    if (actualAnswer(status) !== expected) {
      wrong.push(
        `${route.method.toUpperCase()} ${route.path}: expected ${expected}, got ${status}`,
      );
    }
  }
  return wrong;
}

describe('Role matrix (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof createTestPrismaClient>;
  let guarded: DiscoveredRoute[];

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    app = await createApp();
    guarded = collectRoutes(app.get(DiscoveryService)).filter((route) =>
      needsPermission(route.path),
    );
  });

  afterAll(async () => {
    if (app !== undefined) {
      await app.close();
    }
    await prisma.$disconnect();
  });

  it('AC-6 reads the routes from the app, including ones listed nowhere in this file', () => {
    expect(guarded.length).toBeGreaterThan(80);
    expect(guarded).toContainEqual({
      method: 'get',
      path: '/api/v1/admin/__probe/staff',
      permission: 'staff:update',
    });
    expect(guarded).toContainEqual({
      method: 'patch',
      path: '/api/v1/admin/__probe/leads',
      permission: 'leads:update',
    });
  });

  it('AC-5 a guest gets 401 on every guarded route', async () => {
    expect(await mismatches('guest', request(app.getHttpServer()), guarded)).toEqual([]);
  });

  it.each(ROLES)(
    'AC-5 %s gets 403 or is let through exactly as permissions.ts says',
    async (role) => {
      const agent = await signInAs(app, role);

      expect(await mismatches(role, agent, guarded)).toEqual([]);
    },
  );
});
