import type { INestApplication } from '@nestjs/common';
import { Controller, Get, Ip, Logger, Req } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Request } from 'express';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/common/setup-app.js';
import type { PrismaClient } from './../src/generated/prisma/client.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';
import { TEST_WEB_PROXY_SECRET } from './setup/e2e.setup.js';

vi.setConfig({ testTimeout: 60_000 });

const PASSWORD = 'Password123!';
const VISITOR_A = '203.0.113.10';
const VISITOR_B = '203.0.113.11';
/** The last `x-forwarded-for` hop Render adds for a website request: Vercel. */
const VERCEL = '198.51.100.7';

/** Shows what a handler sees: `@Ip()` is what Turnstile and the throttler use. */
@Controller('probe')
class ClientIpProbeController {
  @Get('ip')
  ip(@Ip() ip: string, @Req() req: Request): Record<string, unknown> {
    return {
      ip,
      clientIpHeader: req.headers['x-turaco-client-ip'] ?? null,
      secretHeader: req.headers['x-turaco-proxy-secret'] ?? null,
    };
  }
}

async function createApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
    controllers: [ClientIpProbeController],
  }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  return app;
}

/** Headers of a request that came through the website's `/api` rewrite. */
function viaWebsite(visitor: string): Record<string, string> {
  return {
    'x-forwarded-for': `${visitor}, ${VERCEL}`,
    'x-turaco-proxy-secret': TEST_WEB_PROXY_SECRET,
    'x-turaco-client-ip': visitor,
  };
}

describe('Client IP behind the website proxy (M2-12, e2e)', () => {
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

  async function signInAndReadSessionIp(headers: Record<string, string>): Promise<string | null> {
    const server = app.getHttpServer();
    const email = `visitor-${randomUUID()}@example.com`;
    await request(server)
      .post('/api/auth/sign-up/email')
      .set(headers)
      .send({ name: 'Visitor', email, password: PASSWORD })
      .expect(200);
    await prisma.user.update({ where: { email }, data: { emailVerified: true } });
    await request(server)
      .post('/api/auth/sign-in/email')
      .set(headers)
      .send({ email, password: PASSWORD })
      .expect(200);

    const session = await prisma.session.findFirstOrThrow({
      where: { user: { email } },
      orderBy: { createdAt: 'desc' },
    });
    return session.ipAddress;
  }

  it('handlers see the visitor address and never the secret (AC-1)', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/probe/ip')
      .set(viaWebsite(VISITOR_A))
      .expect(200);

    expect(response.body).toEqual({ ip: VISITOR_A, clientIpHeader: VISITOR_A, secretHeader: null });
  });

  it('a forged header straight to Render is counted by the last address (AC-2)', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/probe/ip')
      .set('x-forwarded-for', `1.2.3.4, ${VERCEL}`)
      .set('x-turaco-client-ip', '1.2.3.4')
      .expect(200);

    expect(response.body).toEqual({ ip: VERCEL, clientIpHeader: VERCEL, secretHeader: null });
  });

  it('a wrong secret is ignored and logged once without values (AC-2)', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    const response = await request(app.getHttpServer())
      .get('/api/v1/probe/ip')
      .set({ ...viaWebsite('1.2.3.4'), 'x-turaco-proxy-secret': 'wrong-secret' })
      .expect(200);

    expect(response.body).toEqual({ ip: VERCEL, clientIpHeader: VERCEL, secretHeader: null });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toBe('Client IP header rejected: wrong proxy secret');
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/wrong-secret|1\.2\.3\.4|198\.51/);
  });

  it('a sign-in through the website stores the visitor address (AC-4)', async () => {
    expect(await signInAndReadSessionIp(viaWebsite(VISITOR_A))).toBe(VISITOR_A);
  });

  it('a sign-in with a forged header stores the real caller address (AC-2, AC-4)', async () => {
    const forged = { 'x-forwarded-for': `1.2.3.4, ${VERCEL}`, 'x-turaco-client-ip': '1.2.3.4' };

    expect(await signInAndReadSessionIp(forged)).toBe(VERCEL);
  });

  it('visitor B is not blocked after visitor A used up the limit (AC-5)', async () => {
    const server = app.getHttpServer();
    for (let attempt = 1; attempt <= 60; attempt += 1) {
      await request(server).get('/api/v1/probe/ip').set(viaWebsite(VISITOR_A)).expect(200);
    }

    await request(server).get('/api/v1/probe/ip').set(viaWebsite(VISITOR_A)).expect(429);
    await request(server).get('/api/v1/probe/ip').set(viaWebsite(VISITOR_B)).expect(200);
  });
});
