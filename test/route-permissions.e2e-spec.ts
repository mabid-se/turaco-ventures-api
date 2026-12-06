import type { INestApplication } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { DiscoveryModule, DiscoveryService, MetadataScanner } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PERMISSION_METADATA_KEY } from '../src/auth/permissions.js';
import { API_PREFIX, configureApp } from '../src/common/setup-app.js';
import { RbacProbeModule } from './fixtures/rbac-probe.module.js';

vi.setConfig({ testTimeout: 60_000 });

type AuditedRoute = {
  path: string;
  permission: string | undefined;
};

function toPaths(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((entry): entry is string => typeof entry === 'string');
  }
  if (typeof value === 'string' && value.length > 0) {
    return [value];
  }
  return [''];
}

function joinRoute(controllerPath: string, methodPath: string): string {
  const segments = [API_PREFIX, controllerPath, methodPath]
    .flatMap((segment) => segment.split('/'))
    .filter((segment) => segment.length > 0);
  return `/${segments.join('/')}`;
}

function readPermission(metatype: Function | null, handler: Function): string | undefined {
  const fromHandler: unknown = Reflect.getMetadata(PERMISSION_METADATA_KEY, handler);
  if (typeof fromHandler === 'string') {
    return fromHandler;
  }
  const fromClass: unknown =
    metatype === null ? undefined : Reflect.getMetadata(PERMISSION_METADATA_KEY, metatype);
  return typeof fromClass === 'string' ? fromClass : undefined;
}

/** Lists every controller route with the permission its decorator set, if any. */
function collectRoutes(discovery: DiscoveryService): AuditedRoute[] {
  const scanner = new MetadataScanner();
  const routes: AuditedRoute[] = [];

  for (const wrapper of discovery.getControllers()) {
    const metatype = wrapper.metatype;
    const instance = wrapper.instance as object | null;
    if (metatype === null || instance === null) {
      continue;
    }

    const prototype = Object.getPrototypeOf(instance) as object;
    const controllerPaths = toPaths(Reflect.getMetadata(PATH_METADATA, metatype));

    for (const methodName of scanner.getAllMethodNames(prototype)) {
      const handler = (instance as Record<string, unknown>)[methodName];
      if (typeof handler !== 'function') {
        continue;
      }
      if (Reflect.getMetadata(METHOD_METADATA, handler) === undefined) {
        continue;
      }

      const methodPaths = toPaths(Reflect.getMetadata(PATH_METADATA, handler));
      for (const controllerPath of controllerPaths) {
        for (const methodPath of methodPaths) {
          routes.push({
            path: joinRoute(controllerPath, methodPath),
            permission: readPermission(metatype, handler),
          });
        }
      }
    }
  }

  return routes;
}

function needsPermission(path: string): boolean {
  const mePath = `/${API_PREFIX}/me`;
  return (
    path.startsWith(`/${API_PREFIX}/admin/`) || path === mePath || path.startsWith(`${mePath}/`)
  );
}

function staysPublic(path: string): boolean {
  return path.startsWith(`/${API_PREFIX}/public/`) || path.startsWith(`/${API_PREFIX}/health`);
}

async function createApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule, RbacProbeModule, DiscoveryModule],
  }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  return app;
}

describe('Route permissions audit (e2e)', () => {
  let app: INestApplication;
  let routes: AuditedRoute[];

  beforeAll(async () => {
    app = await createApp();
    routes = collectRoutes(app.get(DiscoveryService));
  });

  afterAll(async () => {
    if (app !== undefined) {
      await app.close();
    }
  });

  it('AC-9 every admin and me route has a permission; public routes have none', async () => {
    expect(routes.length).toBeGreaterThan(0);

    const guarded = routes.filter((route) => needsPermission(route.path));
    // The probe routes prove the audit can see guarded admin and /me routes.
    expect(guarded.map((route) => route.path).sort()).toEqual([
      '/api/v1/admin/__probe/leads',
      '/api/v1/admin/__probe/leads',
      '/api/v1/admin/__probe/staff',
      '/api/v1/admin/audit-log',
      '/api/v1/admin/booking-requests',
      '/api/v1/admin/booking-requests/:id',
      '/api/v1/admin/booking-requests/:id',
      '/api/v1/admin/dashboard',
      '/api/v1/admin/dashboard/insights',
      '/api/v1/admin/departures/:id',
      '/api/v1/admin/destinations',
      '/api/v1/admin/destinations',
      '/api/v1/admin/destinations/:id',
      '/api/v1/admin/destinations/:id',
      '/api/v1/admin/destinations/:id',
      '/api/v1/admin/destinations/:id/attractions',
      '/api/v1/admin/destinations/:id/images',
      '/api/v1/admin/expense-categories',
      '/api/v1/admin/expense-categories',
      '/api/v1/admin/expense-categories/:id',
      '/api/v1/admin/expenses/:id',
      '/api/v1/admin/expenses/:id',
      '/api/v1/admin/expenses/:id',
      '/api/v1/admin/expenses/receipt-upload',
      '/api/v1/admin/hotel-rates/:id',
      '/api/v1/admin/hotel-rates/:id',
      '/api/v1/admin/hotels',
      '/api/v1/admin/hotels',
      '/api/v1/admin/hotels/:id',
      '/api/v1/admin/hotels/:id',
      '/api/v1/admin/hotels/:id',
      '/api/v1/admin/hotels/:id/images',
      '/api/v1/admin/hotels/:id/room-types',
      '/api/v1/admin/leads',
      '/api/v1/admin/leads',
      '/api/v1/admin/leads/:id',
      '/api/v1/admin/leads/:id',
      '/api/v1/admin/leads/:id',
      '/api/v1/admin/leads/:id/account-matches',
      '/api/v1/admin/leads/:id/link-user',
      '/api/v1/admin/leads/:id/notes',
      '/api/v1/admin/payments/:id',
      '/api/v1/admin/payments/:id',
      '/api/v1/admin/payments/:id',
      '/api/v1/admin/payments/:id/receipt',
      '/api/v1/admin/payments/:id/whatsapp-text',
      '/api/v1/admin/quotations',
      '/api/v1/admin/quotations',
      '/api/v1/admin/quotations/:id',
      '/api/v1/admin/quotations/:id',
      '/api/v1/admin/quotations/:id/duplicate',
      '/api/v1/admin/quotations/:id/pdf',
      '/api/v1/admin/quotations/:id/share-link',
      '/api/v1/admin/quotations/:id/status',
      '/api/v1/admin/quotations/:id/whatsapp-text',
      '/api/v1/admin/quotations/preview',
      '/api/v1/admin/reports/trip-runs',
      '/api/v1/admin/reports/trip-runs.csv',
      '/api/v1/admin/reviews',
      '/api/v1/admin/reviews/:id',
      '/api/v1/admin/room-types/:id',
      '/api/v1/admin/room-types/:id',
      '/api/v1/admin/room-types/:id/rates',
      '/api/v1/admin/staff',
      '/api/v1/admin/staff/:id',
      '/api/v1/admin/staff/invites',
      '/api/v1/admin/staff/invites',
      '/api/v1/admin/staff/invites/:id',
      '/api/v1/admin/staff/options',
      '/api/v1/admin/trip-runs',
      '/api/v1/admin/trip-runs',
      '/api/v1/admin/trip-runs/:id',
      '/api/v1/admin/trip-runs/:id',
      '/api/v1/admin/trip-runs/:id',
      '/api/v1/admin/trip-runs/:id/expenses',
      '/api/v1/admin/trip-runs/:id/expenses',
      '/api/v1/admin/trip-runs/:id/payments',
      '/api/v1/admin/trip-runs/:id/payments',
      '/api/v1/admin/trip-runs/:id/summary',
      '/api/v1/admin/trips',
      '/api/v1/admin/trips',
      '/api/v1/admin/trips/:id',
      '/api/v1/admin/trips/:id',
      '/api/v1/admin/trips/:id',
      '/api/v1/admin/trips/:id/days',
      '/api/v1/admin/trips/:id/departures',
      '/api/v1/admin/trips/:id/images',
      '/api/v1/admin/trips/:id/inclusions',
      '/api/v1/admin/uploads/presign',
      '/api/v1/admin/vehicle-rates/:id',
      '/api/v1/admin/vehicle-rates/:id',
      '/api/v1/admin/vehicles',
      '/api/v1/admin/vehicles',
      '/api/v1/admin/vehicles/:id',
      '/api/v1/admin/vehicles/:id',
      '/api/v1/admin/vehicles/:id',
      '/api/v1/admin/vehicles/:id/images',
      '/api/v1/admin/vehicles/:id/rates',
      '/api/v1/admin/vendors',
      '/api/v1/admin/vendors',
      '/api/v1/admin/vendors/:id',
      '/api/v1/admin/vendors/:id',
      '/api/v1/admin/vendors/:id',
      '/api/v1/admin/vendors/:id/bank-accounts',
      '/api/v1/admin/vendors/:id/bank-accounts',
      '/api/v1/me',
      '/api/v1/me',
      '/api/v1/me/__probe',
      '/api/v1/me/booking-requests',
      '/api/v1/me/booking-requests',
      '/api/v1/me/booking-requests/:id',
      '/api/v1/me/booking-requests/:id/cancel',
      '/api/v1/me/itineraries',
      '/api/v1/me/quotes',
      '/api/v1/me/quotes/:id',
      '/api/v1/me/quotes/:id/pdf',
      '/api/v1/me/reviews',
      '/api/v1/me/reviews',
      '/api/v1/me/reviews/:id',
      '/api/v1/me/reviews/:id',
    ]);
    for (const route of guarded) {
      expect(route.permission, `${route.path} must carry @RequirePermission`).toBeDefined();
    }

    const publicRoutes = routes.filter((route) => staysPublic(route.path));
    expect(publicRoutes.length).toBeGreaterThan(0);
    for (const route of publicRoutes) {
      expect(route.permission, `${route.path} must stay public`).toBeUndefined();
    }

    // Public and health routes still answer without a cookie.
    await request(app.getHttpServer()).get('/api/v1/public/destinations').expect(200);
    await request(app.getHttpServer()).get('/api/v1/health').expect(200);
  });
});
