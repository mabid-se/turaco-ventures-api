import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/common/setup-app.js';
import { receiptNumberYear } from '../src/payments/payments.logic.js';
import { testNumber } from './factories/public-content.factory.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

/**
 * M6-03 AC-3 (section 16.2 rule 13): payments saved at the same moment get
 * different, back-to-back receipt numbers, and none of the saves fails.
 */
describe('M6-03 receipt numbers under load (e2e)', () => {
  let app: INestApplication;
  let accounts: SignedInAgent;
  const prisma = createTestPrismaClient();

  beforeAll(async () => {
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    accounts = await signInAs(app, 'accounts');
  });

  afterAll(async () => {
    await app?.close();
    await prisma.$disconnect();
  });

  it('AC-3 two at once get two numbers', async () => {
    const creator = await prisma.user.findFirstOrThrow({ select: { id: true } });
    const run = await prisma.tripRun.create({
      data: {
        number: testNumber('TR'),
        title: 'Hunza Valley',
        startDate: new Date('2026-10-28T00:00:00.000Z'),
        endDate: new Date('2026-11-01T00:00:00.000Z'),
        customerName: 'Ayesha Khan',
        peopleCount: 4,
        createdById: creator.id,
      },
    });
    const path = `/api/v1/admin/trip-runs/${run.id}/payments`;
    const send = () => accounts.post(path).send({ amount: 25_000, method: 'cash' });

    const responses = await Promise.all([send(), send(), send(), send()]);

    expect(responses.map((response) => response.status)).toEqual([201, 201, 201, 201]);
    const year = receiptNumberYear(new Date());
    const numbers = responses.map((response) => response.body.receiptNumber as string).sort();
    expect(numbers).toEqual([
      `RC-${year}-0001`,
      `RC-${year}-0002`,
      `RC-${year}-0003`,
      `RC-${year}-0004`,
    ]);
  });
});
