import { randomUUID } from 'node:crypto';
import { moveReceipts } from '../src/tools/receipts/move-receipts.js';
import { BucketClient } from '../src/uploads/bucket-client.js';
import { testNumber } from './factories/public-content.factory.js';
import { FAKE_PUBLIC_URL, FakeObjectStore } from './helpers/fake-object-store.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

const keyOf = (n: number) => `expense/2026/0000000${n}-3f7a-4d8e-9a51-2f4b6c8d0e12.jpg`;
const publicUrlOf = (n: number) => `${FAKE_PUBLIC_URL}/${keyOf(n)}`;

describe('M9-09 moving the old receipts (e2e)', () => {
  const prisma = createTestPrismaClient();
  const store = new FakeObjectStore();
  let runId: string;
  let userId: string;
  let categoryId: string;

  beforeAll(() => store.start());
  afterAll(async () => {
    await store.stop();
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    store.files.clear();
    store.refuse.clear();
    const user = await prisma.user.create({
      data: { id: randomUUID(), name: 'Bilal', email: 'bilal@example.com' },
    });
    userId = user.id;
    categoryId = (await prisma.expenseCategory.create({ data: { name: 'Fuel' } })).id;
    const run = await prisma.tripRun.create({
      data: {
        number: testNumber('TR'),
        title: 'Hunza Valley',
        startDate: new Date('2026-10-28T00:00:00.000Z'),
        endDate: new Date('2026-11-01T00:00:00.000Z'),
        customerName: 'Ayesha Khan',
        peopleCount: 4,
        createdById: userId,
      },
    });
    runId = run.id;
  });

  async function addExpense(receiptUrl: string, isArchived = false) {
    return prisma.expense.create({
      data: {
        number: testNumber('EX'),
        tripRunId: runId,
        categoryId,
        amount: 5400,
        paymentMethod: 'cash',
        spentAt: new Date('2026-10-29T06:00:00.000Z'),
        addedById: userId,
        receiptUrl,
        deletedAt: isArchived ? new Date() : null,
      },
    });
  }

  const move = (apply: boolean) =>
    moveReceipts({
      prisma,
      images: new BucketClient(store.images),
      receipts: new BucketClient(store.bucket('receipts')),
      apply,
    });

  const privateUrlOf = (n: number) => `${store.bucket('receipts').endpoint}/receipts/${keyOf(n)}`;
  const urlOf = async (id: string) =>
    (await prisma.expense.findUniqueOrThrow({ where: { id } })).receiptUrl;

  it('AC-6 copies, checks, points the expense to the copy and removes the public one', async () => {
    store.put('images', keyOf(1), 'one');
    store.put('images', keyOf(2), 'two');
    store.put('images', keyOf(3), 'nobody uses this one any more');
    store.put('images', 'trip/2026/photo.jpg', 'a trip photo');
    const live = await addExpense(publicUrlOf(1));
    const archived = await addExpense(publicUrlOf(2), true);

    expect(await move(false)).toEqual({ found: 3, moved: 0, failed: [] });
    expect(store.has('receipts', keyOf(1))).toBe(false);
    expect(await urlOf(live.id)).toBe(publicUrlOf(1));

    expect(await move(true)).toEqual({ found: 3, moved: 3, failed: [] });
    expect(await urlOf(live.id)).toBe(privateUrlOf(1));
    expect(await urlOf(archived.id)).toBe(privateUrlOf(2));
    for (const n of [1, 2, 3]) {
      expect(store.has('images', keyOf(n))).toBe(false);
      expect(store.has('receipts', keyOf(n))).toBe(true);
    }
    expect(store.files.get(`receipts/${keyOf(1)}`)?.body.toString()).toBe('one');
    expect(store.has('images', 'trip/2026/photo.jpg')).toBe(true);
    const after = await prisma.expense.findUniqueOrThrow({ where: { id: live.id } });
    expect(after.updatedAt).toEqual(live.updatedAt);
  });

  it('AC-7 a failed copy keeps the photo and the address; the next run finishes', async () => {
    store.put('images', keyOf(1), 'one');
    store.put('images', keyOf(2), 'two');
    const first = await addExpense(publicUrlOf(1));
    const second = await addExpense(publicUrlOf(2));
    store.refuse.add(`PUT receipts/${keyOf(1)}`);

    expect(await move(true)).toEqual({ found: 2, moved: 1, failed: [first.number] });
    expect(store.has('images', keyOf(1))).toBe(true);
    expect(await urlOf(first.id)).toBe(publicUrlOf(1));
    expect(await urlOf(second.id)).toBe(privateUrlOf(2));

    store.refuse.clear();
    expect(await move(true)).toEqual({ found: 1, moved: 1, failed: [] });
    expect(await urlOf(first.id)).toBe(privateUrlOf(1));
    expect(await move(true)).toEqual({ found: 0, moved: 0, failed: [] });
  });

  it('AC-7 finishes a move that stopped before the public copy was removed', async () => {
    store.put('images', keyOf(1), 'one');
    const expense = await addExpense(publicUrlOf(1));
    store.refuse.add('DELETE images/');
    expect((await move(true)).failed).toEqual([expense.number]);
    expect(await urlOf(expense.id)).toBe(privateUrlOf(1));
    store.refuse.clear();
    expect(await move(true)).toEqual({ found: 1, moved: 1, failed: [] });
    expect(store.has('images', keyOf(1))).toBe(false);
  });

  it('AC-7 two expenses with one photo, and a photo that is nowhere', async () => {
    store.put('images', keyOf(1), 'one');
    const a = await addExpense(publicUrlOf(1));
    const b = await addExpense(publicUrlOf(1));
    const lost = await addExpense(publicUrlOf(4));
    expect(await move(true)).toEqual({ found: 2, moved: 1, failed: [lost.number] });
    expect(await urlOf(a.id)).toBe(privateUrlOf(1));
    expect(await urlOf(b.id)).toBe(privateUrlOf(1));
    expect(await urlOf(lost.id)).toBe(publicUrlOf(4));
  });
});
