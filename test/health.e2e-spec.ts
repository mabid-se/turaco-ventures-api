import { Logger } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { PrismaClient } from './../src/generated/prisma/client.js';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/common/setup-app.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

/**
 * The shared test database cannot be taken offline inside a run, so the down
 * case replaces only the Prisma provider with one whose probe always rejects.
 * The error text deliberately looks like a leaked connection string.
 */
function createDownDatabase(): PrismaService {
  return {
    $queryRaw: () =>
      Promise.reject(new Error('postgresql://app:secret@db-host/turaco_dev connection refused')),
  } as unknown as PrismaService;
}

async function createApp(prismaService?: PrismaService): Promise<INestApplication> {
  const builder = Test.createTestingModule({ imports: [AppModule] });

  if (prismaService !== undefined) {
    builder.overrideProvider(PrismaService).useValue(prismaService);
  }

  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  return app;
}

async function withApp<T>(
  prismaService: PrismaService,
  run: (app: INestApplication) => Promise<T>,
): Promise<T> {
  const app = await createApp(prismaService);
  try {
    return await run(app);
  } finally {
    await app.close();
  }
}

describe('Health endpoint (e2e)', () => {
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
    app = await createApp();
  });

  afterEach(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  it('is public and returns 200 when the database probe succeeds', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/health').expect(200);

    expect(response.body.status).toBe('ok');
    expect(response.body.database).toBe('up');
  });

  it('returns only status, database and a UTC ISO timestamp', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/health').expect(200);

    expect(Object.keys(response.body).sort()).toEqual(['database', 'status', 'timestamp']);
    expect(new Date(response.body.timestamp).toISOString()).toBe(response.body.timestamp);
  });

  it('leaves the database unchanged (read-only probe)', async () => {
    await prisma.systemSetting.create({ data: { key: 'health.probe', value: 'unchanged' } });
    const before = await prisma.systemSetting.findMany({ orderBy: { key: 'asc' } });

    await request(app.getHttpServer()).get('/api/v1/health').expect(200);

    const after = await prisma.systemSetting.findMany({ orderBy: { key: 'asc' } });
    expect(after).toEqual(before);
  });

  it('returns the standard 503 shape when the database probe fails', async () => {
    await withApp(createDownDatabase(), async (downApp) => {
      const response = await request(downApp.getHttpServer()).get('/api/v1/health').expect(503);

      expect(response.body).toEqual({
        statusCode: 503,
        message: 'Service unavailable',
        errors: [],
      });
    });
  });

  it('never leaks connection details in the 503 body', async () => {
    await withApp(createDownDatabase(), async (downApp) => {
      const response = await request(downApp.getHttpServer()).get('/api/v1/health').expect(503);
      const body = JSON.stringify(response.body);

      expect(body).not.toContain('postgresql');
      expect(body).not.toContain('secret');
      expect(body).not.toContain('ECONNREFUSED');
    });
  });

  it('documents the health endpoint with 200 and 503 in the OpenAPI document', async () => {
    const response = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const operation = response.body.paths['/api/v1/health'].get;

    expect(operation.summary).toBeDefined();
    expect(operation.responses['200']).toBeDefined();
    expect(operation.responses['503']).toBeDefined();
  });

  it('keeps request id, helmet headers, throttling headers and one log line', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    const response = await request(app.getHttpServer())
      .get('/api/v1/health')
      .set('x-request-id', 'trace-health-1')
      .expect(200);

    expect(response.headers['x-request-id']).toBe('trace-health-1');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['content-security-policy']).toBeDefined();
    expect(response.headers['x-ratelimit-limit']).toBeDefined();

    const line = log.mock.calls
      .map((call) => String(call[0]))
      .find((message) => message.includes('/api/v1/health'));

    expect(line).toBeDefined();
    expect(line).toContain('GET');
    expect(line).toContain('200');
    expect(line).toContain('requestId=trace-health-1');
  });

  describe('GET /api/v1/health/live (liveness, M0-07 revision 1)', () => {
    it('R1-AC-1 returns 200 with exactly { status: "ok" }', async () => {
      const response = await request(app.getHttpServer()).get('/api/v1/health/live').expect(200);

      expect(response.body).toEqual({ status: 'ok' });
    });

    it('R1-AC-2 still returns 200 when the database is unreachable', async () => {
      await withApp(createDownDatabase(), async (downApp) => {
        const response = await request(downApp.getHttpServer())
          .get('/api/v1/health/live')
          .expect(200);

        expect(response.body).toEqual({ status: 'ok' });
      });
    });

    it('R1-AC-3 is never throttled', async () => {
      const server = app.getHttpServer();

      for (let call = 0; call < 70; call += 1) {
        const response = await request(server).get('/api/v1/health/live').expect(200);
        expect(response.headers['x-ratelimit-limit']).toBeUndefined();
      }
    });

    it('R1-AC-4 is documented with a 200 response in the OpenAPI document', async () => {
      const response = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
      const operation = response.body.paths['/api/v1/health/live'].get;

      expect(operation.summary).toBeDefined();
      expect(operation.responses['200']).toBeDefined();
    });
  });

  it('no longer serves the scaffold root route', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1').expect(404);

    expect(response.body.statusCode).toBe(404);
    expect(JSON.stringify(response.body)).not.toContain('Hello World!');
  });
});
