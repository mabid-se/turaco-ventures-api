import type { INestApplication } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import type { AppConfigService } from '../src/config/app-config.service.js';
import { ReceiptStorageService } from '../src/uploads/receipt-storage.service.js';
import { StorageService } from '../src/uploads/storage.service.js';
import { testNumber } from './factories/public-content.factory.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { FAKE_PUBLIC_URL, FakeObjectStore } from './helpers/fake-object-store.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

const ADMIN = '/api/v1/admin';
const PHOTO = Buffer.from('a receipt photo');
const OLD_KEY = 'expense/2026/7b0c1c3e-3f7a-4d8e-9a51-2f4b6c8d0e12.jpg';
const OLD_URL = `${FAKE_PUBLIC_URL}/${OLD_KEY}`;

describe('M9-09 private expense receipts (e2e)', () => {
  const prisma = createTestPrismaClient();
  const store = new FakeObjectStore();
  const agents = new Map<string, SignedInAgent>();
  const ids = new Map<string, string>();
  let app: INestApplication;
  let receipts: ReceiptStorageService;
  let runId: string;
  let categoryId: string;

  beforeAll(async () => {
    await resetDatabase(prisma);
    await store.start();
    const config = {
      storage: store.images,
      receiptsStorage: store.bucket('receipts'),
    } as unknown as AppConfigService;
    receipts = new ReceiptStorageService(config);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(StorageService)
      .useValue(new StorageService(config))
      .overrideProvider(ReceiptStorageService)
      .useValue(receipts)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    const people: Array<[string, Role]> = [
      ['super_admin', 'super_admin'],
      ['admin', 'admin'],
      ['accounts', 'accounts'],
      ['sales', 'sales'],
      ['customer', 'customer'],
      ['bilal', 'operations'],
      ['omar', 'operations'],
    ];
    for (const [key, role] of people) {
      const signed = await signInAs(app, role);
      agents.set(key, signed);
      const session = await signed.get('/api/auth/get-session').expect(200);
      ids.set(key, session.body.user.id as string);
    }
    categoryId = (await prisma.expenseCategory.create({ data: { name: 'Fuel' } })).id;
    const bilal = ids.get('bilal') as string;
    const run = await prisma.tripRun.create({
      data: {
        number: testNumber('TR'),
        title: 'Hunza Valley',
        startDate: new Date('2026-10-28T00:00:00.000Z'),
        endDate: new Date('2099-12-31T00:00:00.000Z'),
        status: 'ongoing',
        customerName: 'Ayesha Khan',
        peopleCount: 4,
        createdById: bilal,
        staff: { create: { userId: bilal, addedById: bilal } },
      },
    });
    runId = run.id;
  });

  afterAll(async () => {
    await app?.close();
    await store.stop();
    await prisma.$disconnect();
  });

  afterEach(() => vi.restoreAllMocks());

  const as = (key: string) => agents.get(key) as SignedInAgent;

  async function upload(): Promise<string> {
    const { body } = await as('bilal')
      .post(`${ADMIN}/expenses/receipt-upload`)
      .send({ contentType: 'image/jpeg', sizeBytes: PHOTO.length })
      .expect(201);
    const sent = await fetch(body.uploadUrl as string, {
      method: 'PUT',
      body: PHOTO,
      headers: { 'content-type': 'image/jpeg' },
    });
    expect(sent.status).toBe(200);
    return body.fileUrl as string;
  }

  async function addExpense(receiptUrl?: string): Promise<string> {
    const { body } = await as('bilal')
      .post(`${ADMIN}/trip-runs/${runId}/expenses`)
      .send({ amount: 5400, categoryId, paymentMethod: 'cash', receiptUrl })
      .expect(201);
    return body.id as string;
  }

  const receiptOf = (id: string) => `${ADMIN}/expenses/${id}/receipt`;

  it('AC-1 a new receipt goes to the private bucket, at an address that opens nothing', async () => {
    const fileUrl = await upload();
    const base = `${store.bucket('receipts').endpoint}/receipts/expense/`;
    expect(fileUrl.startsWith(base)).toBe(true);
    expect(fileUrl).not.toContain('X-Amz');
    expect(fileUrl).not.toContain(FAKE_PUBLIC_URL);
    const key = fileUrl.slice(fileUrl.indexOf('expense/'));
    expect(store.has('receipts', key)).toBe(true);
    expect(store.has('images', key)).toBe(false);
  });

  it('AC-2 staff who may see the expense get a 5-minute link to the photo', async () => {
    const id = await addExpense(await upload());
    for (const key of ['super_admin', 'admin', 'accounts', 'bilal']) {
      const { body } = await as(key).get(receiptOf(id)).expect(200);
      expect(Object.keys(body).sort()).toEqual(['expiresAt', 'url']);
      const url = new URL(body.url as string);
      expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
      expect(Date.parse(body.expiresAt as string)).toBeLessThanOrEqual(Date.now() + 300_000);
      expect(Buffer.from(await (await fetch(url)).arrayBuffer())).toEqual(PHOTO);
    }
  });

  it('AC-3 everyone else is refused', async () => {
    const id = await addExpense(await upload());
    for (const key of ['omar', 'sales', 'customer']) {
      const { body } = await as(key).get(receiptOf(id)).expect(403);
      expect(body.url).toBeUndefined();
    }
    await request(app.getHttpServer()).get(receiptOf(id)).expect(401);
  });

  it('404 without a receipt or for an archived expense', async () => {
    const id = await addExpense();
    const { body } = await as('accounts').get(receiptOf(id)).expect(404);
    expect(body.message).toBe('This expense has no receipt photo');
    await as('accounts').delete(`${ADMIN}/expenses/${id}`).expect(204);
    const gone = await as('accounts').get(receiptOf(id)).expect(404);
    expect(gone.body.message).toBe('Expense not found');
  });

  it('AC-4 keeps, replaces and clears the photo; refuses a foreign address', async () => {
    const first = await upload();
    const id = await addExpense(first);
    const patch = (body: object) => as('bilal').patch(`${ADMIN}/expenses/${id}`).send(body);
    expect((await patch({ amount: 1, receiptUrl: first }).expect(200)).body.receiptUrl).toBe(first);
    const second = await upload();
    expect((await patch({ receiptUrl: second }).expect(200)).body.receiptUrl).toBe(second);
    for (const receiptUrl of [
      'https://evil.example.com/expense/2026/11111111-3f7a-4d8e-9a51-2f4b6c8d0e12.jpg',
      second.replace('/receipts/', '/images/').replace(/[0-9a-f]{12}\.jpg/, '000000000000.jpg'),
    ]) {
      const refused = await patch({ receiptUrl }).expect(400);
      expect(refused.body.errors).toEqual([
        { field: 'receiptUrl', message: 'Upload the receipt photo first' },
      ]);
    }
    expect((await patch({ receiptUrl: null }).expect(200)).body.receiptUrl).toBeNull();
  });

  it('AC-5 an old receipt opens the same way', async () => {
    store.put('images', OLD_KEY, PHOTO);
    const id = await addExpense(OLD_URL);
    const { body } = await as('accounts').get(receiptOf(id)).expect(200);
    expect(Buffer.from(await (await fetch(body.url as string)).arrayBuffer())).toEqual(PHOTO);
  });

  it('AC-5 an edit form opened before the move does not bring the old address back', async () => {
    const id = await addExpense(OLD_URL);
    const moved = `${store.bucket('receipts').endpoint}/receipts/${OLD_KEY}`;
    await prisma.expense.update({ where: { id }, data: { receiptUrl: moved } });
    const { body } = await as('bilal')
      .patch(`${ADMIN}/expenses/${id}`)
      .send({ amount: 7, receiptUrl: OLD_URL })
      .expect(200);
    expect(body).toMatchObject({ amount: 7, receiptUrl: moved });
  });

  it('503 when the private bucket is not set up any more', async () => {
    const id = await addExpense(await upload());
    vi.spyOn(receipts, 'isConfigured').mockReturnValue(false);
    await as('accounts').get(receiptOf(id)).expect(503);
  });

  it('AC-8 without the private bucket, receipts go to the photo bucket as before', async () => {
    vi.spyOn(receipts, 'isConfigured').mockReturnValue(false);
    const fileUrl = await upload();
    expect(fileUrl.startsWith(`${FAKE_PUBLIC_URL}/expense/`)).toBe(true);
    await addExpense(fileUrl);
  });

  it('logs who opened which receipt, never the link', async () => {
    const id = await addExpense(await upload());
    const spy = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    await as('accounts').get(receiptOf(id)).expect(200);
    const lines = spy.mock.calls.map(([message]) => String(message));
    expect(lines).toContain(`Receipt link given expense=${id} by=${ids.get('accounts')}`);
    expect(lines.join('\n')).not.toContain('X-Amz');
  });
});
