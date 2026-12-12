import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/common/setup-app.js';
import { GeoIpService } from '../src/visits/geoip.service.js';
import type { VisitLocation } from '../src/visits/visits.logic.js';
import { signInAs } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';
import { TEST_WEB_PROXY_SECRET } from './setup/e2e.setup.js';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

const VISITS = '/api/v1/public/visits';
const BROWSER =
  'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const GOOGLEBOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

/** A known address the fake DB-IP lookup answers for (AC-3). */
const LAHORE_IP = '203.0.113.50';
const LAHORE: VisitLocation = {
  countryCode: 'PK',
  country: 'Pakistan',
  province: 'Punjab',
  city: 'Lahore',
  latitude: 31.5497,
  longitude: 74.3436,
};

let ipSerial = 0;
/** Each test gets its own address, so the 30-a-minute limit never spills over. */
function nextIp(): string {
  ipSerial += 1;
  return `198.51.100.${ipSerial}`;
}

/** What the website's proxy sends: the visitor's address with the shared secret (M2-12). */
function viaWebsite(ip: string, userAgent = BROWSER): Record<string, string> {
  return {
    'x-turaco-proxy-secret': TEST_WEB_PROXY_SECRET,
    'x-turaco-client-ip': ip,
    'user-agent': userAgent,
  };
}

function visitBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    visitId: randomUUID(),
    path: '/trips/hunza-valley',
    referrer: 'https://www.facebook.com',
    utmSource: 'facebook',
    utmMedium: 'paid',
    utmCampaign: 'winter-hunza',
    ...overrides,
  };
}

describe('M7-08 POST /public/visits (e2e)', () => {
  let app: INestApplication;
  const prisma = createTestPrismaClient();

  beforeAll(async () => {
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GeoIpService)
      .useValue({ lookup: (ip: string) => (ip === LAHORE_IP ? LAHORE : null) })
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

  it('AC-1 saves a guest visit with the IP the API reads itself', async () => {
    const ip = nextIp();
    const body = visitBody();
    const before = Date.now();

    await request(server()).post(VISITS).set(viaWebsite(ip)).send(body).expect(204);

    const saved = await prisma.visit.findUniqueOrThrow({
      where: { visitId: body.visitId as string },
    });
    expect(saved).toMatchObject({
      ip,
      path: '/trips/hunza-valley',
      referrer: 'https://www.facebook.com',
      utmSource: 'facebook',
      utmMedium: 'paid',
      utmCampaign: 'winter-hunza',
      userAgent: BROWSER,
      isBot: false,
      userId: null,
    });
    expect(saved.startedAt.getTime()).toBeGreaterThanOrEqual(before - 1000);
  });

  it('AC-1 takes a visit with only the visit id and the first page', async () => {
    const body = { visitId: randomUUID(), path: '/' };

    await request(server()).post(VISITS).set(viaWebsite(nextIp())).send(body).expect(204);

    const saved = await prisma.visit.findUniqueOrThrow({ where: { visitId: body.visitId } });
    expect(saved).toMatchObject({ path: '/', referrer: null, utmSource: null, utmCampaign: null });
  });

  it('AC-2 links the visit to the signed-in user from the session cookie', async () => {
    const customer = await signInAs(app, 'customer');
    const session = await customer.get('/api/auth/get-session').expect(200);
    const body = visitBody();

    await customer.post(VISITS).set(viaWebsite(nextIp())).send(body).expect(204);

    const saved = await prisma.visit.findUniqueOrThrow({
      where: { visitId: body.visitId as string },
    });
    expect(saved.userId).toBe(session.body.user.id);
  });

  it('AC-2 links a signed-in staff member too', async () => {
    const sales = await signInAs(app, 'sales');
    const session = await sales.get('/api/auth/get-session').expect(200);
    const body = visitBody();

    await sales.post(VISITS).set(viaWebsite(nextIp())).send(body).expect(204);

    const saved = await prisma.visit.findUniqueOrThrow({
      where: { visitId: body.visitId as string },
    });
    expect(saved.userId).toBe(session.body.user.id);
  });

  it('AC-2 refuses a userId in the body and saves nothing', async () => {
    const body = visitBody({ userId: randomUUID() });

    const response = await request(server())
      .post(VISITS)
      .set(viaWebsite(nextIp()))
      .send(body)
      .expect(400);

    expect(response.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'userId' })]),
    );
    expect(await prisma.visit.count({ where: { visitId: body.visitId as string } })).toBe(0);
  });

  it('AC-3 stores the location DB-IP gives for the address', async () => {
    const body = visitBody();

    await request(server()).post(VISITS).set(viaWebsite(LAHORE_IP)).send(body).expect(204);

    const saved = await prisma.visit.findUniqueOrThrow({
      where: { visitId: body.visitId as string },
    });
    expect(saved).toMatchObject({
      countryCode: 'PK',
      country: 'Pakistan',
      province: 'Punjab',
      city: 'Lahore',
      latitude: 31.5497,
      longitude: 74.3436,
    });
  });

  it('AC-3 saves the visit with an empty location for an unknown address', async () => {
    const body = visitBody();

    await request(server()).post(VISITS).set(viaWebsite(nextIp())).send(body).expect(204);

    const saved = await prisma.visit.findUniqueOrThrow({
      where: { visitId: body.visitId as string },
    });
    expect(saved).toMatchObject({
      countryCode: null,
      country: null,
      province: null,
      city: null,
      latitude: null,
      longitude: null,
    });
  });

  it('AC-4 saves a repeated visit id once and still answers 204', async () => {
    const ip = nextIp();
    const body = visitBody();

    await request(server()).post(VISITS).set(viaWebsite(ip)).send(body).expect(204);
    await request(server())
      .post(VISITS)
      .set(viaWebsite(ip))
      .send({ ...body, path: '/about' })
      .expect(204);

    const rows = await prisma.visit.findMany({ where: { visitId: body.visitId as string } });
    expect(rows).toHaveLength(1);
    expect(rows[0].path).toBe('/trips/hunza-valley');
  });

  it('AC-4 saves one row when the same visit id arrives twice at once', async () => {
    const ip = nextIp();
    const body = visitBody();

    const answers = await Promise.all(
      [1, 2, 3].map(() => request(server()).post(VISITS).set(viaWebsite(ip)).send(body)),
    );

    expect(answers.map((answer) => answer.status)).toEqual([204, 204, 204]);
    expect(await prisma.visit.count({ where: { visitId: body.visitId as string } })).toBe(1);
  });

  it('AC-5 saves a crawler visit marked as a bot', async () => {
    const body = visitBody();

    await request(server())
      .post(VISITS)
      .set(viaWebsite(nextIp(), GOOGLEBOT))
      .send(body)
      .expect(204);

    const saved = await prisma.visit.findUniqueOrThrow({
      where: { visitId: body.visitId as string },
    });
    expect(saved).toMatchObject({ isBot: true, userAgent: GOOGLEBOT });
  });

  it.each([
    ['a visit id that is not a UUID', { visitId: 'visit-1' }, 'visitId'],
    ['a missing first page', { path: undefined }, 'path'],
    ['a first page longer than 500 characters', { path: `/${'a'.repeat(500)}` }, 'path'],
    ['a campaign longer than 200 characters', { utmCampaign: 'c'.repeat(201) }, 'utmCampaign'],
    [
      'a referrer longer than 200 characters',
      { referrer: `https://${'r'.repeat(200)}` },
      'referrer',
    ],
  ])('400 for %s', async (_name, overrides, field) => {
    const response = await request(server())
      .post(VISITS)
      .set(viaWebsite(nextIp()))
      .send(visitBody(overrides))
      .expect(400);

    expect(response.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ field })]),
    );
  });

  it('AC-8 answers 429 to the 31st report in a minute from one address and saves no more', async () => {
    const ip = nextIp();
    for (let index = 0; index < 30; index += 1) {
      await request(server()).post(VISITS).set(viaWebsite(ip)).send(visitBody()).expect(204);
    }

    await request(server()).post(VISITS).set(viaWebsite(ip)).send(visitBody()).expect(429);

    expect(await prisma.visit.count({ where: { ip } })).toBe(30);
    await request(server()).post(VISITS).set(viaWebsite(nextIp())).send(visitBody()).expect(204);
  });
});
