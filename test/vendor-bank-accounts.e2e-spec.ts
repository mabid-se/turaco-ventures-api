import type { INestApplication } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { createVendor, createVendorBankAccount } from './factories/vendor.factory.js';
import type { SignedInAgent } from './helpers/auth-session.js';
import { signInAs } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

type Prisma = ReturnType<typeof createTestPrismaClient>;

const ACCOUNT_KEYS = ['accountNumber', 'accountTitle', 'bankName', 'branch', 'id', 'notes'];
const NOT_FOUND_MESSAGE = 'Vendor not found';
const UNKNOWN_ACCOUNT_MESSAGE = 'This bank account does not belong to this vendor';
const DUPLICATE_ACCOUNT_MESSAGE = 'This account number is listed twice';

function fieldNames(body: { errors?: Array<{ field: string }> }): string[] {
  return (body.errors ?? []).map((error) => error.field);
}

function messageFor(body: { errors?: Array<{ field: string; message: string }> }, field: string) {
  return (body.errors ?? []).find((error) => error.field === field)?.message;
}

function row(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    bankName: 'Meezan Bank',
    accountNumber: 'PK36MEZN0001234567890123',
    accountTitle: 'Karim Baig',
    ...overrides,
  };
}

describe('Vendor bank accounts (e2e)', () => {
  let app: INestApplication;
  let prisma: Prisma;
  const agents = new Map<Role, SignedInAgent>();
  const userIds = new Map<Role, string>();

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();

    for (const role of ['super_admin', 'sales', 'operations', 'accounts', 'customer'] as Role[]) {
      const agent = await signInAs(app, role);
      const session = await agent.get('/api/auth/get-session').expect(200);
      agents.set(role, agent);
      userIds.set(role, session.body.user.id as string);
    }
  });

  afterAll(async () => {
    if (app !== undefined) {
      await app.close();
    }
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    // The foreign key is RESTRICT, so the accounts go first.
    await prisma.vendorBankAccount.deleteMany({});
    await prisma.vendor.deleteMany({});
  });

  function server(): ReturnType<typeof request> {
    return request(app.getHttpServer());
  }

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) {
      throw new Error(`No signed-in agent for ${role}`);
    }
    return found;
  }

  function path(vendorId: string): string {
    return `/api/v1/admin/vendors/${vendorId}/bank-accounts`;
  }

  function list(vendorId: string, role: Role = 'operations') {
    return agent(role).get(path(vendorId));
  }

  function replace(role: Role, vendorId: string, body: Record<string, unknown>) {
    return agent(role).put(path(vendorId)).send(body);
  }

  async function savedRows(vendorId: string) {
    return prisma.vendorBankAccount.findMany({
      where: { vendorId },
      select: {
        id: true,
        bankName: true,
        accountNumber: true,
        accountTitle: true,
        branch: true,
        notes: true,
        sortOrder: true,
        deletedAt: true,
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
  }

  /** A refused PUT answers 400 on `field` and changes nothing at all. */
  async function expectUnchanged(
    vendorId: string,
    body: Record<string, unknown>,
    field: string,
    message?: string,
  ) {
    const before = await savedRows(vendorId);
    const response = await replace('accounts', vendorId, body).expect(400);
    expect(fieldNames(response.body)).toContain(field);
    if (message !== undefined) {
      expect(messageFor(response.body, field)).toBe(message);
    }
    expect(await savedRows(vendorId)).toEqual(before);
  }

  it('AC-1 lists the active accounts in their saved order', async () => {
    const vendor = await createVendor(prisma);
    const meezan = await createVendorBankAccount(prisma, vendor.id, {
      bankName: 'Meezan Bank',
      sortOrder: 0,
    });
    const jazzCash = await createVendorBankAccount(prisma, vendor.id, {
      bankName: 'JazzCash',
      accountNumber: '03001234567',
      sortOrder: 1,
    });
    const hbl = await createVendorBankAccount(prisma, vendor.id, {
      bankName: 'HBL',
      sortOrder: 2,
    });
    await createVendorBankAccount(prisma, vendor.id, {
      bankName: 'Archived Bank',
      sortOrder: 3,
      deletedAt: new Date('2026-11-01T00:00:00.000Z'),
    });

    for (const role of ['super_admin', 'operations', 'accounts'] as Role[]) {
      const response = await list(vendor.id, role).expect(200);
      expect(response.body.data.map((account: { id: string }) => account.id)).toEqual([
        meezan.id,
        jazzCash.id,
        hbl.id,
      ]);
      expect(Object.keys(response.body.data[0]).sort()).toEqual([...ACCOUNT_KEYS].sort());
      expect(response.body.data[0].bankName).toBe('Meezan Bank');
      expect(response.body.data[0].branch).toBeNull();
      expect(response.body.data[0].notes).toBeNull();
      expect(response.body.data[0].deletedAt).toBeUndefined();
    }

    const emptyVendor = await createVendor(prisma);
    const empty = await list(emptyVendor.id).expect(200);
    expect(empty.body).toEqual({ data: [] });
  });

  it('AC-2 replaces the list: keeps B, adds C, archives A; an empty list archives all', async () => {
    const vendor = await createVendor(prisma);
    const a = await createVendorBankAccount(prisma, vendor.id, {
      bankName: 'Meezan Bank',
      sortOrder: 0,
    });
    const b = await createVendorBankAccount(prisma, vendor.id, {
      bankName: 'JazzCash',
      accountNumber: '03001234567',
      sortOrder: 1,
    });

    const replaced = await replace('accounts', vendor.id, {
      bankAccounts: [
        row({
          id: b.id,
          bankName: 'JazzCash Wallet',
          accountNumber: '0300 7654321',
          branch: 'Gilgit',
        }),
        row({ bankName: 'HBL', accountNumber: 'PK36HBL0000000001' }),
      ],
    }).expect(200);

    expect(replaced.body.data).toHaveLength(2);
    expect(replaced.body.data[0].id).toBe(b.id);
    expect(replaced.body.data[0]).toMatchObject({
      bankName: 'JazzCash Wallet',
      accountNumber: '03007654321',
      accountTitle: 'Karim Baig',
      branch: 'Gilgit',
    });
    expect(replaced.body.data[1].id).not.toBe(b.id);
    expect(replaced.body.data[1]).toMatchObject({
      bankName: 'HBL',
      accountNumber: 'PK36HBL0000000001',
    });

    // A is archived, not deleted: the row and its values are still there.
    const archived = await prisma.vendorBankAccount.findUnique({
      where: { id: a.id },
      select: { deletedAt: true, bankName: true, sortOrder: true },
    });
    expect(archived?.deletedAt).not.toBeNull();
    expect(archived?.bankName).toBe('Meezan Bank');

    const active = await savedRows(vendor.id);
    expect(
      active.filter((entry) => entry.deletedAt === null).map((entry) => entry.sortOrder),
    ).toEqual([0, 1]);

    const emptied = await replace('super_admin', vendor.id, { bankAccounts: [] }).expect(200);
    expect(emptied.body).toEqual({ data: [] });
    const rowsAfter = await prisma.vendorBankAccount.findMany({
      where: { vendorId: vendor.id },
      select: { deletedAt: true },
    });
    expect(rowsAfter).toHaveLength(3);
    expect(rowsAfter.every((entry) => entry.deletedAt !== null)).toBe(true);
    expect((await list(vendor.id).expect(200)).body.data).toEqual([]);
  });

  it('AC-3 trims text and cleans the account number for a bank and a wallet', async () => {
    const vendor = await createVendor(prisma);

    const response = await replace('accounts', vendor.id, {
      bankAccounts: [
        row({
          bankName: '  Meezan Bank ',
          accountNumber: 'PK36 MEZN 0001 2345 6789 0123',
          accountTitle: ' Karim Baig ',
          branch: ' Skardu Main ',
          notes: '   ',
        }),
        row({
          bankName: 'JazzCash',
          accountNumber: '0300 1234567',
          accountTitle: 'Karim Baig',
          branch: null,
          notes: null,
        }),
      ],
    }).expect(200);

    expect(response.body.data[0]).toMatchObject({
      bankName: 'Meezan Bank',
      accountNumber: 'PK36MEZN0001234567890123',
      accountTitle: 'Karim Baig',
      branch: 'Skardu Main',
      notes: null,
    });
    expect(response.body.data[1]).toMatchObject({
      bankName: 'JazzCash',
      accountNumber: '03001234567',
      branch: null,
      notes: null,
    });
  });

  it('AC-4 answers 400 with field errors and changes nothing for every invalid body', async () => {
    const vendor = await createVendor(prisma);
    const saved = await createVendorBankAccount(prisma, vendor.id);
    const other = await createVendor(prisma);
    const otherAccount = await createVendorBankAccount(prisma, other.id);

    await expectUnchanged(vendor.id, {}, 'bankAccounts');
    await expectUnchanged(vendor.id, { bankAccounts: 'Meezan' }, 'bankAccounts');
    await expectUnchanged(
      vendor.id,
      {
        bankAccounts: Array.from({ length: 11 }, (_, index) =>
          row({ accountNumber: `PK36MEZN0000${String(index)}` }),
        ),
      },
      'bankAccounts',
    );

    await expectUnchanged(
      vendor.id,
      { bankAccounts: [row({ bankName: '  ' })] },
      'bankAccounts.0.bankName',
    );
    await expectUnchanged(
      vendor.id,
      { bankAccounts: [row({ accountNumber: '' })] },
      'bankAccounts.0.accountNumber',
    );
    await expectUnchanged(
      vendor.id,
      { bankAccounts: [row({ accountTitle: null })] },
      'bankAccounts.0.accountTitle',
    );
    await expectUnchanged(
      vendor.id,
      { bankAccounts: [row({ bankName: 'a'.repeat(101) })] },
      'bankAccounts.0.bankName',
    );
    await expectUnchanged(
      vendor.id,
      { bankAccounts: [row({ accountTitle: 'a'.repeat(121) })] },
      'bankAccounts.0.accountTitle',
    );
    await expectUnchanged(
      vendor.id,
      { bankAccounts: [row({ branch: 'a'.repeat(101) })] },
      'bankAccounts.0.branch',
    );
    await expectUnchanged(
      vendor.id,
      { bankAccounts: [row({ notes: 'a'.repeat(501) })] },
      'bankAccounts.0.notes',
    );
    for (const accountNumber of ['12345', 'PK36_MEZN', 'a'.repeat(35)]) {
      await expectUnchanged(
        vendor.id,
        { bankAccounts: [row({ accountNumber })] },
        'bankAccounts.0.accountNumber',
      );
    }

    // An unknown id, another vendor's id, or this vendor's archived id.
    for (const id of [randomUUID(), otherAccount.id, saved.id]) {
      if (id === saved.id) {
        await prisma.vendorBankAccount.update({
          where: { id: saved.id },
          data: { deletedAt: new Date('2026-11-01T00:00:00.000Z') },
        });
      }
      await expectUnchanged(
        vendor.id,
        { bankAccounts: [row({ id })] },
        'bankAccounts.0.id',
        UNKNOWN_ACCOUNT_MESSAGE,
      );
    }

    await expectUnchanged(
      vendor.id,
      {
        bankAccounts: [
          row({ accountNumber: 'PK36 MEZN 0001' }),
          row({ accountNumber: 'pk36-mezn-0001' }),
        ],
      },
      'bankAccounts.1.accountNumber',
      DUPLICATE_ACCOUNT_MESSAGE,
    );
  });

  it('AC-5 answers 404 for an unknown or archived vendor, 400 for a non-UUID, and archiving keeps the rows', async () => {
    const vendor = await createVendor(prisma);
    await createVendorBankAccount(prisma, vendor.id);

    const unknown = await replace('accounts', randomUUID(), { bankAccounts: [] }).expect(404);
    expect(unknown.body.message).toBe(NOT_FOUND_MESSAGE);
    const unknownGet = await list(randomUUID()).expect(404);
    expect(unknownGet.body.message).toBe(NOT_FOUND_MESSAGE);

    await list('not-a-uuid').expect(400);
    await replace('accounts', 'not-a-uuid', { bankAccounts: [] }).expect(400);

    await agent('operations').delete(`/api/v1/admin/vendors/${vendor.id}`).expect(200);

    const archivedRows = await prisma.vendorBankAccount.findMany({
      where: { vendorId: vendor.id },
      select: { deletedAt: true },
    });
    expect(archivedRows).toHaveLength(1);
    expect(archivedRows[0]?.deletedAt).toBeNull();

    const archivedGet = await list(vendor.id).expect(404);
    expect(archivedGet.body.message).toBe(NOT_FOUND_MESSAGE);
    const archivedPut = await replace('accounts', vendor.id, { bankAccounts: [] }).expect(404);
    expect(archivedPut.body.message).toBe(NOT_FOUND_MESSAGE);
  });

  it('AC-6 allows reading for super_admin, operations and accounts and changing for super_admin and accounts', async () => {
    const vendorId = (await createVendor(prisma)).id;

    for (const role of ['super_admin', 'operations', 'accounts'] as Role[]) {
      await list(vendorId, role).expect(200);
    }
    for (const role of ['sales', 'customer'] as Role[]) {
      const response = await list(vendorId, role).expect(403);
      expect(response.body.message).toBe('You do not have permission to do this');
    }

    for (const role of ['super_admin', 'accounts'] as Role[]) {
      await replace(role, vendorId, { bankAccounts: [] }).expect(200);
    }
    for (const role of ['operations', 'sales', 'customer'] as Role[]) {
      const response = await replace(role, vendorId, { bankAccounts: [] }).expect(403);
      expect(response.body.message).toBe('You do not have permission to do this');
    }

    const signedOutGet = await server().get(path(vendorId)).expect(401);
    expect(signedOutGet.body.message).toBe('Please sign in to continue');
    const signedOutPut = await server().put(path(vendorId)).send({ bankAccounts: [] }).expect(401);
    expect(signedOutPut.body.message).toBe('Please sign in to continue');
  });

  it('AC-7 the vendor list and detail never contain bank account data', async () => {
    const vendor = await createVendor(prisma, { name: 'Karim Hotel Skardu' });
    await createVendorBankAccount(prisma, vendor.id, {
      bankName: 'Meezan Bank',
      accountNumber: 'PK36MEZN0001234567890123',
      accountTitle: 'Karim Baig',
    });

    const listResponse = await agent('sales').get('/api/v1/admin/vendors').expect(200);
    const detailResponse = await agent('sales')
      .get(`/api/v1/admin/vendors/${vendor.id}`)
      .expect(200);
    for (const body of [listResponse.body, detailResponse.body]) {
      const text = JSON.stringify(body);
      expect(text).not.toContain('bankAccounts');
      expect(text).not.toContain('Meezan Bank');
      expect(text).not.toContain('PK36MEZN0001234567890123');
      expect(text).not.toContain('Karim Baig');
    }
  });

  it('AC-8 logs the vendor, the actor and the counts only', async () => {
    const lines: string[] = [];
    const spy = vi.spyOn(Logger.prototype, 'log').mockImplementation((message: unknown) => {
      lines.push(String(message));
    });

    let vendorId = '';
    try {
      const vendor = await createVendor(prisma, { name: 'Karim Secret Vendor' });
      vendorId = vendor.id;
      const kept = await createVendorBankAccount(prisma, vendor.id, {
        bankName: 'Secret Bank',
        accountNumber: 'PK36MEZN0001234567890123',
        accountTitle: 'Secret Holder',
        sortOrder: 0,
      });
      await createVendorBankAccount(prisma, vendor.id, {
        bankName: 'Archived Secret Bank',
        accountNumber: 'PK36MEZN0009999999999999',
        accountTitle: 'Secret Holder Two',
        sortOrder: 1,
      });

      await replace('accounts', vendorId, {
        bankAccounts: [
          row({
            id: kept.id,
            bankName: 'Secret Bank',
            accountNumber: 'PK36 MEZN 0001 2345 6789 0123',
            accountTitle: 'Secret Holder',
          }),
          row({ bankName: 'New Secret Bank', accountNumber: 'PK36HBL0000000001' }),
        ],
      }).expect(200);
    } finally {
      spy.mockRestore();
    }

    const writes = lines.filter((line) => line.startsWith('Vendor bank accounts replaced '));
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatch(
      new RegExp(
        `^Vendor bank accounts replaced vendorId=${vendorId} updated=1 added=1 archived=1 by=.+$`,
      ),
    );
    expect(writes[0]).toContain(`by=${userIds.get('accounts') ?? ''}`);

    const logText = writes.join('\n');
    for (const secret of [
      'Secret Bank',
      'Secret Holder',
      'PK36MEZN',
      '03001234567',
      'PK36HBL',
      'Karim Baig',
    ]) {
      expect(logText).not.toContain(secret);
    }
  });
});
