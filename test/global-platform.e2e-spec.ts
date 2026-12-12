import {
  Body,
  ConflictException,
  Controller,
  Get,
  Logger,
  NotFoundException,
  Post,
} from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/common/setup-app.js';
import { AppConfigService } from './../src/config/app-config.service.js';

class EchoDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  name!: string;
}

@Controller('probe')
class ProbeController {
  @Post('echo')
  echo(@Body() dto: EchoDto): EchoDto {
    return dto;
  }

  @Get('ping')
  ping(): { ok: boolean } {
    return { ok: true };
  }

  @Get('not-found')
  notFound(): never {
    throw new NotFoundException('Trip not found');
  }

  @Get('conflict')
  conflict(): never {
    throw new ConflictException('Departure is full');
  }

  @Get('boom')
  boom(): never {
    // A message that looks like a leaked secret: it must never reach the client.
    throw new Error('postgresql://app:secret@host/turaco_dev connection refused');
  }
}

async function createApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
    controllers: [ProbeController],
  }).compile();

  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  return app;
}

describe('Global platform behavior (e2e)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    app = await createApp();
  });

  afterEach(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  it('strips unknown body fields with the global ValidationPipe whitelist', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/probe/echo')
      .send({ name: 'Hunza', sneaky: 'should be dropped' })
      .expect(201);

    expect(response.body).toEqual({ name: 'Hunza' });
  });

  it('returns the standard error shape for a DTO validation failure', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/probe/echo')
      .send({ name: '' })
      .expect(400);

    expect(response.body.statusCode).toBe(400);
    expect(response.body.message).toBe('Validation failed');
    expect(response.body.errors).toHaveLength(1);
    expect(response.body.errors[0].field).toBe('name');
    expect(typeof response.body.errors[0].message).toBe('string');
    expect(response.body.errors[0].message.length).toBeGreaterThan(0);
  });

  it('normalizes a 404 HttpException to the same shape and keeps the message', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/probe/not-found').expect(404);

    expect(response.body).toEqual({
      statusCode: 404,
      message: 'Trip not found',
      errors: [],
    });
  });

  it('normalizes a 409 HttpException to the same shape', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/probe/conflict').expect(409);

    expect(response.body).toEqual({
      statusCode: 409,
      message: 'Departure is full',
      errors: [],
    });
  });

  it('returns a safe 500 shape for an unhandled error without internals', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/probe/boom').expect(500);

    expect(response.body).toEqual({
      statusCode: 500,
      message: 'Internal server error',
      errors: [],
    });
    expect(JSON.stringify(response.body)).not.toContain('secret');
    expect(JSON.stringify(response.body)).not.toContain('postgresql');
    expect(response.body.stack).toBeUndefined();
  });

  it('logs method, path, status code, request id and latency for each request', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    await request(app.getHttpServer())
      .get('/api/v1/probe/ping')
      .set('x-request-id', 'trace-log-1')
      .expect(200);

    const line = log.mock.calls
      .map((call) => String(call[0]))
      .find((message) => message.includes('/api/v1/probe/ping'));

    expect(line).toBeDefined();
    expect(line).toContain('GET');
    expect(line).toContain('200');
    expect(line).toContain('requestId=trace-log-1');
    expect(line).toMatch(/\d+ms/);
  });

  it('M7-05 AC-1 logs a password reset link without its token or query', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    await request(app.getHttpServer()).get(
      '/api/auth/reset-password/reset-secret-value?callbackURL=http://localhost:3000/reset',
    );

    const lines = log.mock.calls.map((call) => String(call[0]));
    expect(lines.some((line) => line.includes('/api/auth/reset-password/[token] '))).toBe(true);
    expect(lines.join('\n')).not.toMatch(/reset-secret-value|callbackURL/);
  });

  it('applies helmet security headers', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/health').expect(200);

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(response.headers['content-security-policy']).toBeDefined();
  });

  it('allows an origin from config and blocks an origin that is not listed', async () => {
    const allowedOrigin = app.get(AppConfigService).corsOrigins[0];
    expect(allowedOrigin).toBeDefined();

    const allowed = await request(app.getHttpServer())
      .get('/api/v1/health')
      .set('Origin', allowedOrigin)
      .expect(200);
    expect(allowed.headers['access-control-allow-origin']).toBe(allowedOrigin);

    const blocked = await request(app.getHttpServer())
      .get('/api/v1/health')
      .set('Origin', 'https://not-our-site.example')
      .expect(200);
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('returns 429 in the standard error shape when 60 requests per minute per IP is exceeded', async () => {
    for (let attempt = 1; attempt <= 60; attempt += 1) {
      await request(app.getHttpServer()).get('/api/v1/probe/ping').expect(200);
    }

    const response = await request(app.getHttpServer()).get('/api/v1/probe/ping').expect(429);

    expect(response.body).toEqual({
      statusCode: 429,
      message: 'Too many requests',
      errors: [],
    });
  });

  it('echoes a client request id and generates one when it is missing', async () => {
    const echoed = await request(app.getHttpServer())
      .get('/api/v1/health')
      .set('x-request-id', 'trace-abc-123')
      .expect(200);
    expect(echoed.headers['x-request-id']).toBe('trace-abc-123');

    const generated = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(generated.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('no longer serves the scaffold root route once the health endpoint exists', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1').expect(404);

    expect(response.body.statusCode).toBe(404);
    expect(response.body.errors).toEqual([]);
  });
});
