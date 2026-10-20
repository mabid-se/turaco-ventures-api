import { Logger } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/common/setup-app.js';

async function createApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  return app;
}

describe('Swagger UI and OpenAPI JSON (e2e)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    app = await createApp();
  });

  afterEach(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  it('serves Swagger UI at /api/docs with the baseline security headers', async () => {
    const response = await request(app.getHttpServer()).get('/api/docs').expect(200);

    expect(response.headers['content-type']).toContain('text/html');
    expect(response.text).toContain('swagger-ui');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['content-security-policy']).toBeDefined();
  });

  it('serves the OpenAPI document at /api/docs-json with the /api/v1 prefix', async () => {
    const response = await request(app.getHttpServer()).get('/api/docs-json').expect(200);

    expect(response.body.openapi).toBe('3.0.0');
    expect(response.body.info.title).toBe('Turaco API');
    expect(Object.keys(response.body.paths)).toContain('/api/v1/health');
  });

  it('keeps the regular API routes on the /api/v1 prefix', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/health').expect(200);

    expect(response.body.status).toBe('ok');
    expect(response.headers['content-security-policy']).toBeDefined();
  });

  it('echoes a request id and logs docs requests', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    const response = await request(app.getHttpServer())
      .get('/api/docs-json')
      .set('x-request-id', 'docs-trace-1')
      .expect(200);

    expect(response.headers['x-request-id']).toBe('docs-trace-1');

    const line = log.mock.calls
      .map((call) => String(call[0]))
      .find((message) => message.includes('/api/docs-json'));
    expect(line).toBeDefined();
    expect(line).toContain('GET');
    expect(line).toContain('200');
    expect(line).toContain('requestId=docs-trace-1');
  });
});
