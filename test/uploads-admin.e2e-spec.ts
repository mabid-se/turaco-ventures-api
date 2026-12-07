import type { INestApplication } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import type { AppConfigService } from '../src/config/app-config.service.js';
import { StorageService, type StorageSettings } from '../src/uploads/storage.service.js';
import type { SignedInAgent } from './helpers/auth-session.js';
import { signInAs } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

/**
 * Fake storage settings. The real StorageService signs links with them, which
 * is offline maths: no request ever reaches Cloudflare. AC-8 uses a second app
 * whose StorageService has no settings at all, whatever the local .env holds.
 */
const FAKE_STORAGE: StorageSettings = {
  endpoint: 'https://account-id.r2.cloudflarestorage.com',
  region: 'auto',
  bucket: 'turaco-images',
  accessKeyId: 'test-access-key-id',
  secretAccessKey: 'test-secret-access-key',
  publicUrl: 'https://images.example.com',
};

const VALID = { purpose: 'trip', contentType: 'image/jpeg', sizeBytes: 812_000 };
const PATH = '/api/v1/admin/uploads/presign';
const ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];
const KEY_PATTERN = /^trip\/\d{4}\/[0-9a-f-]{36}\.jpg$/;

function storageWith(settings: StorageSettings | undefined): StorageService {
  return new StorageService({ storage: settings } as AppConfigService);
}

async function createApp(storage: StorageService): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(StorageService)
    .useValue(storage)
    .compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  return app;
}

function fieldNames(body: { errors?: Array<{ field: string }> }): string[] {
  return (body.errors ?? []).map((error) => error.field);
}

describe('Admin uploads presign (e2e)', () => {
  let app: INestApplication;
  let unsetApp: INestApplication;
  const agents = new Map<Role, SignedInAgent>();
  let unsetAgent: SignedInAgent;
  let operationsId = '';

  beforeAll(async () => {
    const prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    await prisma.$disconnect();

    app = await createApp(storageWith(FAKE_STORAGE));
    unsetApp = await createApp(storageWith(undefined));
    for (const role of ROLES) {
      agents.set(role, await signInAs(app, role));
    }
    const session = await agent('operations').get('/api/auth/get-session').expect(200);
    operationsId = session.body.user.id as string;
    unsetAgent = await signInAs(unsetApp, 'operations');
  });

  afterAll(async () => {
    await app?.close();
    await unsetApp?.close();
  });

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) {
      throw new Error(`No signed-in agent for ${role}`);
    }
    return found;
  }

  function presign(body: Record<string, unknown>, role: Role = 'operations') {
    return agent(role).post(PATH).send(body);
  }

  it('AC-1 gives an upload link', async () => {
    const before = Date.now();
    const response = await presign(VALID).expect(201);

    expect(Object.keys(response.body).sort()).toEqual(['expiresAt', 'fileUrl', 'uploadUrl']);
    const fileUrl = new URL(response.body.fileUrl as string);
    expect(fileUrl.origin).toBe('https://images.example.com');
    const key = fileUrl.pathname.slice(1);
    expect(key).toMatch(KEY_PATTERN);
    expect(key.split('/')[1]).toBe(String(new Date(before).getUTCFullYear()));

    const uploadUrl = new URL(response.body.uploadUrl as string);
    expect(uploadUrl.pathname).toBe(`/turaco-images/${key}`);
    expect(uploadUrl.searchParams.get('X-Amz-Expires')).toBe('300');

    const expiresAt = Date.parse(response.body.expiresAt as string);
    expect(response.body.expiresAt).toBe(new Date(expiresAt).toISOString());
    expect(expiresAt).toBeGreaterThanOrEqual(before + 300_000 - 1_000);
    expect(expiresAt).toBeLessThanOrEqual(Date.now() + 300_000);
  });

  it('AC-2 gives every upload a new name and the extension of its type', async () => {
    const png = await presign({ ...VALID, purpose: 'hotel', contentType: 'image/png' }).expect(201);
    const webp = await presign({ ...VALID, purpose: 'vehicle', contentType: 'image/webp' }).expect(
      201,
    );
    const first = await presign(VALID).expect(201);
    const second = await presign(VALID).expect(201);

    expect(png.body.fileUrl).toMatch(/\/hotel\/\d{4}\/[0-9a-f-]{36}\.png$/);
    expect(webp.body.fileUrl).toMatch(/\/vehicle\/\d{4}\/[0-9a-f-]{36}\.webp$/);
    expect(first.body.fileUrl).not.toBe(second.body.fileUrl);
  });

  it('AC-5 to AC-7 refuses bad purpose, type and size', async () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ ...VALID, purpose: 'receipt' }, 'purpose'],
      [{ ...VALID, purpose: undefined }, 'purpose'],
      [{ ...VALID, contentType: 'image/gif' }, 'contentType'],
      [{ ...VALID, contentType: 'application/pdf' }, 'contentType'],
      [{ ...VALID, contentType: undefined }, 'contentType'],
      [{ ...VALID, sizeBytes: 0 }, 'sizeBytes'],
      [{ ...VALID, sizeBytes: 5_242_881 }, 'sizeBytes'],
      [{ ...VALID, sizeBytes: 1.5 }, 'sizeBytes'],
      [{ ...VALID, sizeBytes: '812000' }, 'sizeBytes'],
      [{ ...VALID, sizeBytes: undefined }, 'sizeBytes'],
    ];
    for (const [body, field] of cases) {
      const response = await presign(body).expect(400);
      expect(response.body.message).toBe('Validation failed');
      expect({ body, fields: fieldNames(response.body) }).toEqual({
        body,
        fields: expect.arrayContaining([field]),
      });
    }

    await presign({ ...VALID, sizeBytes: 5_242_880 }).expect(201);
    await presign({ ...VALID, sizeBytes: 1, purpose: 'destination' }).expect(201);
  });

  it('AC-8 answers 503 when storage is not set up', async () => {
    const warnings: string[] = [];
    const spy = vi.spyOn(Logger.prototype, 'warn').mockImplementation((message: unknown) => {
      warnings.push(String(message));
    });
    try {
      const response = await unsetAgent.post(PATH).send(VALID).expect(503);
      expect(response.body).toEqual({
        statusCode: 503,
        message: 'Service unavailable',
        errors: [],
      });
    } finally {
      spy.mockRestore();
    }
    expect(warnings.some((line) => line.includes('storage is not set up'))).toBe(true);

    // Validation still comes first, so the web learns about a bad file early.
    await unsetAgent
      .post(PATH)
      .send({ ...VALID, sizeBytes: 0 })
      .expect(400);
  });

  it('AC-9 allows ops, super admin and admin (M4-12 AC-4), 403 others', async () => {
    const statuses: Record<string, number> = {};
    for (const role of ROLES) {
      statuses[role] = (await presign(VALID, role)).status;
    }
    expect(statuses).toEqual({
      super_admin: 201,
      admin: 201,
      sales: 403,
      operations: 201,
      accounts: 403,
      customer: 403,
    });
    await request(app.getHttpServer()).post(PATH).send(VALID).expect(401);
  });

  it('AC-10 logs one line without the signed link', async () => {
    const lines: string[] = [];
    const spy = vi.spyOn(Logger.prototype, 'log').mockImplementation((message: unknown) => {
      lines.push(String(message));
    });
    let uploadUrl = '';
    let fileUrl = '';
    try {
      const response = await presign(VALID).expect(201);
      uploadUrl = response.body.uploadUrl as string;
      fileUrl = response.body.fileUrl as string;
    } finally {
      spy.mockRestore();
    }

    const uploads = lines.filter((line) => line.startsWith('Upload link '));
    expect(uploads).toHaveLength(1);
    const key = new URL(fileUrl).pathname.slice(1);
    expect(uploads[0]).toBe(
      `Upload link given purpose=trip contentType=image/jpeg sizeBytes=812000 key=${key} by=${operationsId}`,
    );
    expect(lines.join('\n')).not.toContain(new URL(uploadUrl).search);
    expect(lines.join('\n')).not.toContain('X-Amz-Signature');
  });
});
