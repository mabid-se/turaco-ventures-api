import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

const PATH = '/api/v1/admin/expense-categories';
const ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];
const READERS: Role[] = ['super_admin', 'admin', 'operations', 'accounts'];
const WRITERS: Role[] = ['super_admin', 'accounts'];

/** The default categories exactly as the M6-02 migration inserts them. */
function migrationCategoryInsert(): string {
  const root = join(process.cwd(), 'prisma', 'migrations');
  const folder = readdirSync(root).find((name) => name.endsWith('_m6_02_expenses'));
  if (folder === undefined) {
    throw new Error('The m6_02_expenses migration is missing');
  }
  const sql = readFileSync(join(root, folder, 'migration.sql'), 'utf8');
  const insert = /INSERT INTO "expense_category"[\s\S]*?;/.exec(sql);
  if (insert === null) {
    throw new Error('The migration does not insert the default categories');
  }
  return insert[0];
}

describe('M6-02 expense categories (e2e)', () => {
  let app: INestApplication;
  const prisma = createTestPrismaClient();
  const agents = new Map<Role, SignedInAgent>();

  beforeAll(async () => {
    await resetDatabase(prisma);
    // Every test file empties the tables, so put back what the migration adds.
    await prisma.$executeRawUnsafe(migrationCategoryInsert());
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    for (const role of ROLES) {
      agents.set(role, await signInAs(app, role));
    }
  });

  afterAll(async () => {
    await app?.close();
    await prisma.$disconnect();
  });

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) {
      throw new Error(`No signed-in agent for ${role}`);
    }
    return found;
  }

  async function categoryId(name: string): Promise<string> {
    const row = await prisma.expenseCategory.findFirstOrThrow({ where: { name } });
    return row.id;
  }

  it('AC-1 lists the ten default categories', async () => {
    const response = await agent('operations').get(PATH).expect(200);

    expect(response.body.data.map((row: { name: string }) => row.name)).toEqual([
      'Accommodation',
      'Activities',
      'Entry tickets',
      'Fuel',
      'Meals',
      'Miscellaneous',
      'Parking',
      'Tips',
      'Toll',
      'Vehicle rent',
    ]);
    expect(response.body.data[0]).toEqual({
      id: expect.any(String),
      name: 'Accommodation',
      isActive: true,
    });
  });

  it('AC-2 adds, renames, deactivates; duplicate 409', async () => {
    const created = await agent('accounts').post(PATH).send({ name: '  Porter  ' }).expect(201);
    expect(created.body).toEqual({ id: expect.any(String), name: 'Porter', isActive: true });

    const duplicate = await agent('accounts').post(PATH).send({ name: 'porter' }).expect(409);
    expect(duplicate.body.message).toBe('An expense category with this name already exists');

    const id = created.body.id as string;
    const renamed = await agent('accounts')
      .patch(`${PATH}/${id}`)
      .send({ name: 'Porters' })
      .expect(200);
    expect(renamed.body.name).toBe('Porters');

    await agent('accounts').patch(`${PATH}/${id}`).send({ name: 'FUEL' }).expect(409);

    const off = await agent('super_admin')
      .patch(`${PATH}/${id}`)
      .send({ isActive: false })
      .expect(200);
    expect(off.body).toEqual({ id, name: 'Porters', isActive: false });

    const active = await agent('accounts').get(`${PATH}?active=true`).expect(200);
    expect(active.body.data.map((row: { id: string }) => row.id)).not.toContain(id);
    const inactive = await agent('accounts').get(`${PATH}?active=false`).expect(200);
    expect(inactive.body.data.map((row: { id: string }) => row.id)).toEqual([id]);
  });

  it('AC-2 refuses bad names, empty changes and unknown ids', async () => {
    const short = await agent('accounts').post(PATH).send({ name: 'x' }).expect(400);
    expect(short.body.errors.map((error: { field: string }) => error.field)).toContain('name');
    await agent('accounts')
      .post(PATH)
      .send({ name: 'x'.repeat(41) })
      .expect(400);

    const fuel = await categoryId('Fuel');
    await agent('accounts').patch(`${PATH}/${fuel}`).send({}).expect(400);
    await agent('accounts').patch(`${PATH}/not-a-uuid`).send({ isActive: false }).expect(400);
    const missing = await agent('accounts')
      .patch(`${PATH}/00000000-0000-4000-8000-000000000000`)
      .send({ isActive: false })
      .expect(404);
    expect(missing.body.message).toBe('Expense category not found');
  });

  it('each role allowed or forbidden', async () => {
    for (const role of ROLES) {
      await agent(role)
        .get(PATH)
        .expect(READERS.includes(role) ? 200 : 403);
    }
    const toll = await categoryId('Toll');
    for (const role of ROLES) {
      const allowed = WRITERS.includes(role);
      await agent(role)
        .post(PATH)
        .send({ name: `Extra ${role}` })
        .expect(allowed ? 201 : 403);
      await agent(role)
        .patch(`${PATH}/${toll}`)
        .send({ name: 'Toll' })
        .expect(allowed ? 200 : 403);
    }
    await request(app.getHttpServer()).get(PATH).expect(401);
    await request(app.getHttpServer()).post(PATH).send({ name: 'Guest' }).expect(401);
  });
});
