import type { INestApplication } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import type { AppConfigService } from '../src/config/app-config.service.js';
import { PrivateStorageService } from '../src/uploads/private-storage.service.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { FakeBucket, MADE_UP_STAMP } from './helpers/fake-bucket.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

const PATH = '/api/v1/admin/receipt-stamp';

describe('M9-11 AC-12 link to the signed stamp (e2e)', () => {
  const bucket = new FakeBucket();
  const agents = new Map<Role, SignedInAgent>();
  let app: INestApplication;
  let storage: PrivateStorageService;

  beforeAll(async () => {
    const prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    await prisma.$disconnect();
    await bucket.start();
    bucket.body = MADE_UP_STAMP;
    storage = new PrivateStorageService({ privateStorage: bucket.settings } as AppConfigService);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrivateStorageService)
      .useValue(storage)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    const roles: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];
    for (const role of roles) agents.set(role, await signInAs(app, role));
  });

  afterAll(async () => {
    await app?.close();
    await bucket.stop();
  });

  beforeEach(() => {
    bucket.mode = 'file';
  });

  const ask = (role: Role) => (agents.get(role) as SignedInAgent).get(PATH);

  it('super admin and admin get a link that opens the file for 5 minutes', async () => {
    for (const role of ['super_admin', 'admin'] as Role[]) {
      const before = Date.now();
      const { body } = await ask(role).expect(200);
      expect(Object.keys(body).sort()).toEqual(['expiresAt', 'url']);
      const url = new URL(body.url as string);
      expect(url.pathname).toBe('/turaco-private/stamp-b-signed.svg');
      expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
      const expiresAt = Date.parse(body.expiresAt as string);
      expect(expiresAt).toBeGreaterThanOrEqual(before + 299_000);
      expect(expiresAt).toBeLessThanOrEqual(Date.now() + 300_000);
      const file = await fetch(url);
      expect(Buffer.from(await file.arrayBuffer())).toEqual(MADE_UP_STAMP);
    }
  });

  it('every other role is refused, before storage is asked', async () => {
    const asked = bucket.requests.length;
    for (const role of ['sales', 'operations', 'accounts', 'customer'] as Role[]) {
      await ask(role).expect(403);
    }
    await request(app.getHttpServer()).get(PATH).expect(401);
    expect(bucket.requests).toHaveLength(asked);
  });

  it('404 without the file or without the settings; 503 when storage fails', async () => {
    bucket.mode = 'missing';
    expect((await ask('admin').expect(404)).body.message).toBe('Signed stamp not found');
    bucket.mode = 'refused';
    await ask('admin').expect(503);

    bucket.mode = 'file';
    const unset = vi.spyOn(storage, 'isConfigured').mockReturnValue(false);
    expect((await ask('admin').expect(404)).body.message).toBe('Signed stamp not found');
    unset.mockRestore();
  });

  it('logs who asked, never the link', async () => {
    const lines: string[] = [];
    const spy = vi.spyOn(Logger.prototype, 'log').mockImplementation((message: unknown) => {
      lines.push(String(message));
    });
    try {
      await ask('admin').expect(200);
    } finally {
      spy.mockRestore();
    }
    const session = await (agents.get('admin') as SignedInAgent).get('/api/auth/get-session');
    expect(lines).toContain(`Signed stamp link given by=${session.body.user.id}`);
    expect(lines.join('\n')).not.toContain('X-Amz');
  });
});
