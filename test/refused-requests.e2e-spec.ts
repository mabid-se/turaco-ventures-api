import type { INestApplication } from '@nestjs/common';
import { Controller, Get } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Throttle } from '@nestjs/throttler';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/common/setup-app.js';
import { TurnstileVerifier } from '../src/common/turnstile/turnstile.service.js';
import { GeoIpService } from '../src/visits/geoip.service.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';
import { TEST_WEB_PROXY_SECRET } from './setup/e2e.setup.js';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

const VALID_TOKEN = 'valid-turnstile-token';
const LAHORE_IP = '203.0.113.50';
const BLOCKED_MESSAGE = 'Access from this address is blocked for now. Try again later.';

/** One request a minute per address, so every later request is a `429`. */
@Controller('probe')
class RefusalProbeController {
  @Get('limited')
  @Throttle({ default: { limit: 1, ttl: 60_000 } })
  limited(): { ok: true } {
    return { ok: true };
  }

  @Get('open')
  open(): { ok: true } {
    return { ok: true };
  }
}

let ipSerial = 0;
function nextIp(): string {
  ipSerial += 1;
  return `198.51.100.${ipSerial}`;
}

/** What the website's proxy sends: the visitor's address with the shared secret (M2-12). */
function viaWebsite(ip: string): Record<string, string> {
  return { 'x-turaco-proxy-secret': TEST_WEB_PROXY_SECRET, 'x-turaco-client-ip': ip };
}

/** Refusals are saved after the answer is sent, so tests wait for them. */
async function waitFor(check: () => Promise<boolean>, what: string): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (await check()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

describe('M7-09 refused requests and automatic blocks (e2e)', () => {
  let app: INestApplication;
  const prisma = createTestPrismaClient();

  beforeAll(async () => {
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [RefusalProbeController],
    })
      .overrideProvider(TurnstileVerifier)
      .useValue({
        verify: (token: string) =>
          Promise.resolve({ success: token === VALID_TOKEN, errorCodes: [] }),
      })
      .overrideProvider(GeoIpService)
      .useValue({
        lookup: (ip: string) =>
          ip === LAHORE_IP
            ? {
                countryCode: 'PK',
                country: 'Pakistan',
                province: 'Punjab',
                city: 'Lahore',
                latitude: 31.5497,
                longitude: 74.3436,
              }
            : null,
      })
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    await prisma.$disconnect();
  });

  const server = () => app.getHttpServer();
  const refusalsFrom = (ip: string) => prisma.refusedRequest.count({ where: { ip } });
  const blocksOf = (ip: string) => prisma.ipBlock.findMany({ where: { ip } });

  async function refuse(ip: string, times: number): Promise<void> {
    await request(server()).get('/api/v1/probe/limited').set(viaWebsite(ip)).expect(200);
    for (let index = 0; index < times; index += 1) {
      await request(server()).get('/api/v1/probe/limited').set(viaWebsite(ip)).expect(429);
    }
  }

  describe('AC-1 every refusal is recorded', () => {
    it('records a 429 with the time, IP, location, method, path without query and reason', async () => {
      const before = Date.now();
      await request(server()).get('/api/v1/probe/limited').set(viaWebsite(LAHORE_IP)).expect(200);
      await request(server())
        .get('/api/v1/probe/limited?search=hunza')
        .set(viaWebsite(LAHORE_IP))
        .expect(429);

      await waitFor(async () => (await refusalsFrom(LAHORE_IP)) === 1, 'the refusal');
      const row = await prisma.refusedRequest.findFirstOrThrow({ where: { ip: LAHORE_IP } });
      expect(row).toMatchObject({
        ip: LAHORE_IP,
        countryCode: 'PK',
        country: 'Pakistan',
        province: 'Punjab',
        city: 'Lahore',
        latitude: 31.5497,
        longitude: 74.3436,
        method: 'GET',
        path: '/api/v1/probe/limited',
        reason: 'rate_limit',
      });
      expect(row.createdAt.getTime()).toBeGreaterThanOrEqual(before - 1000);
    });

    it('records a failed Turnstile check on a public form', async () => {
      const ip = nextIp();
      await request(server())
        .post('/api/v1/public/contact')
        .set(viaWebsite(ip))
        .send({
          turnstileToken: 'invalid-turnstile-token',
          name: 'Ayesha Khan',
          countryCode: '+92',
          phoneNumber: '0300 1234567',
          message: 'Please call me back.',
        })
        .expect(400);

      await waitFor(async () => (await refusalsFrom(ip)) === 1, 'the Turnstile refusal');
      const row = await prisma.refusedRequest.findFirstOrThrow({ where: { ip } });
      expect(row).toMatchObject({
        method: 'POST',
        path: '/api/v1/public/contact',
        reason: 'turnstile',
        countryCode: null,
      });
    });

    it('does not record an ordinary validation error or a success', async () => {
      const ip = nextIp();
      await request(server())
        .post('/api/v1/public/contact')
        .set(viaWebsite(ip))
        .send({ turnstileToken: VALID_TOKEN, name: '' })
        .expect(400);
      await request(server()).get('/api/v1/probe/open').set(viaWebsite(ip)).expect(200);

      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(await refusalsFrom(ip)).toBe(0);
    });
  });

  describe('AC-2 and AC-3 automatic blocks', () => {
    it('does not block at 19 refusals in 10 minutes', async () => {
      const ip = nextIp();
      await refuse(ip, 19);

      await waitFor(async () => (await refusalsFrom(ip)) === 19, '19 refusals');
      await new Promise((resolve) => setTimeout(resolve, 200));
      expect(await blocksOf(ip)).toEqual([]);
      await request(server()).get('/api/v1/probe/open').set(viaWebsite(ip)).expect(200);
    });

    it('blocks the address for 1 hour at the 20th refusal, then answers 403 to everything', async () => {
      const ip = nextIp();
      const other = nextIp();
      await refuse(ip, 20);

      await waitFor(async () => (await blocksOf(ip)).length === 1, 'the automatic block');
      const [block] = await blocksOf(ip);
      expect(block).toMatchObject({
        kind: 'automatic',
        reason: '20 refused requests in 10 minutes',
        endedAt: null,
        createdById: null,
      });
      const hour = (block.endsAt as Date).getTime() - block.startsAt.getTime();
      expect(hour).toBe(60 * 60 * 1000);

      const open = await request(server())
        .get('/api/v1/probe/open')
        .set(viaWebsite(ip))
        .expect(403);
      expect(open.body).toEqual({ statusCode: 403, message: BLOCKED_MESSAGE, errors: [] });
      await request(server()).get('/api/auth/get-session').set(viaWebsite(ip)).expect(403);
      await request(server()).get('/api/v1/probe/open').set(viaWebsite(other)).expect(200);

      await waitFor(
        async () => (await blocksOf(ip))[0].stoppedCount === 2,
        'the stopped-request count',
      );
      expect(await refusalsFrom(ip)).toBe(20);
    });

    it('creates one block when many refusals arrive at once', async () => {
      const ip = nextIp();
      await request(server()).get('/api/v1/probe/limited').set(viaWebsite(ip)).expect(200);

      await Promise.all(
        Array.from({ length: 25 }, () =>
          request(server()).get('/api/v1/probe/limited').set(viaWebsite(ip)),
        ),
      );

      await waitFor(async () => (await refusalsFrom(ip)) >= 20, 'the refusals');
      await waitFor(async () => (await blocksOf(ip)).length > 0, 'the block');
      await new Promise((resolve) => setTimeout(resolve, 500));
      expect(await blocksOf(ip)).toHaveLength(1);
    });
  });

  describe('AC-4 private and internal addresses', () => {
    it('records refusals from a Render-internal address but never blocks it', async () => {
      const ip = '10.27.173.133';
      await refuse(ip, 21);

      await waitFor(async () => (await refusalsFrom(ip)) === 21, '21 refusals');
      await new Promise((resolve) => setTimeout(resolve, 200));
      expect(await blocksOf(ip)).toEqual([]);
      await request(server()).get('/api/v1/probe/limited').set(viaWebsite(ip)).expect(429);
      await request(server()).get('/api/v1/probe/open').set(viaWebsite(ip)).expect(200);
    });
  });
});
