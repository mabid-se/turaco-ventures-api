import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as Sentry from '@sentry/node';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/common/setup-app.js';
import { AppConfigService } from './../src/config/app-config.service.js';
import { HealthService } from './../src/health/health.service.js';
import { startErrorReporting, stopErrorReporting } from './../src/monitoring/error-reporting.js';

// Sentry is an outside service: no test may send a real report (spec M7-04).
vi.mock('@sentry/node', () => ({
  init: vi.fn(),
  captureException: vi.fn(),
}));

const DSN = 'https://public-key@o123.ingest.sentry.io/456';

/** A health check that fails the way an unexpected bug would. */
const brokenHealth = {
  check: () => Promise.reject(new Error('boom at postgresql://app:secret@db/turaco')),
  live: () => ({ status: 'ok' }),
};

async function createApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(HealthService)
    .useValue(brokenHealth)
    .compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  return app;
}

describe('Monitoring and error tracking (e2e, M7-04)', () => {
  let app: INestApplication;
  const captureException = vi.mocked(Sentry.captureException);

  beforeAll(async () => {
    app = await createApp();
    startErrorReporting({ dsn: DSN, environment: 'test' });
  });

  afterAll(async () => {
    stopErrorReporting();
    await app.close();
  });

  beforeEach(() => {
    captureException.mockReset();
  });

  it('starts Sentry with the scrubbing options when a DSN is set', () => {
    expect(Sentry.init).toHaveBeenCalledWith(
      expect.objectContaining({ dsn: DSN, environment: 'test', sendDefaultPii: false }),
    );
  });

  it('reports a 500 once, tagged, and still answers with the safe error shape (AC-2, AC-4)', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/health').expect(500);

    expect(response.body).toEqual({
      statusCode: 500,
      message: 'Internal server error',
      errors: [],
    });
    expect(captureException).toHaveBeenCalledTimes(1);
    const [error, hint] = captureException.mock.calls[0] ?? [];
    expect(error).toBeInstanceOf(Error);
    expect(hint).toEqual({
      tags: {
        method: 'GET',
        route: '/api/v1/health',
        status: '500',
        request_id: response.headers['x-request-id'],
      },
    });
  });

  it('reports nothing for a 4xx answer (AC-3)', async () => {
    await request(app.getHttpServer()).get('/api/v1/no-such-route').expect(404);
    await request(app.getHttpServer()).get('/api/v1/me').expect(401);

    expect(captureException).not.toHaveBeenCalled();
  });

  it('still answers normally when Sentry itself fails (Error behavior)', async () => {
    captureException.mockImplementation(() => {
      throw new Error('sentry is down');
    });

    const response = await request(app.getHttpServer()).get('/api/v1/health').expect(500);

    expect(response.body.message).toBe('Internal server error');
  });

  it('lets an allowed origin read the x-request-id header (AC-6)', async () => {
    const origin = app.get(AppConfigService).corsOrigins[0];
    expect(origin).toBeDefined();

    const response = await request(app.getHttpServer())
      .get('/api/v1/health/live')
      .set('Origin', origin ?? '')
      .expect(200);

    expect(response.headers['access-control-expose-headers']).toBe('x-request-id');
  });
});
