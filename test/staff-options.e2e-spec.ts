import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { signInAs } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

const PATH = '/api/v1/admin/staff/options';
const FORBIDDEN_MESSAGE = 'You do not have permission to do this';

/** M2-13 AC-10: the assignee picker list for the super admin and admins. */
describe('Admin staff options (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof createTestPrismaClient>;

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    if (app !== undefined) {
      await app.close();
    }
    await prisma.$disconnect();
  });

  async function createUser(name: string, role: Role, isActive = true): Promise<string> {
    const user = await prisma.user.create({
      data: {
        id: randomUUID(),
        name,
        email: `options-${randomUUID()}@example.com`,
        role,
        isActive,
        emailVerified: true,
      },
      select: { id: true },
    });
    return user.id;
  }

  it('AC-10 staff options lists active assignable staff; each role allowed or forbidden', async () => {
    const superAdmin = await signInAs(app, 'super_admin', { name: 'Zainab Owner' });
    const admin = await signInAs(app, 'admin', { name: 'Bilal Office' });
    const superAdminId = (await superAdmin.get('/api/auth/get-session').expect(200)).body.user
      .id as string;
    const adminId = (await admin.get('/api/auth/get-session').expect(200)).body.user.id as string;

    const salesId = await createUser('Ayesha Sales', 'sales');
    await createUser('Old Sales', 'sales', false);
    await createUser('Omar Operations', 'operations');
    await createUser('Asma Accounts', 'accounts');
    await createUser('Customer Kamran', 'customer');

    const expected = {
      data: [
        { id: salesId, name: 'Ayesha Sales', role: 'sales', image: null },
        { id: adminId, name: 'Bilal Office', role: 'admin', image: null },
        { id: superAdminId, name: 'Zainab Owner', role: 'super_admin', image: null },
      ],
    };

    // Allowed: the people who assign leads.
    expect((await superAdmin.get(PATH).expect(200)).body).toEqual(expected);
    expect((await admin.get(PATH).expect(200)).body).toEqual(expected);

    // Forbidden: every other role.
    for (const role of ['sales', 'operations', 'accounts', 'customer'] as Role[]) {
      const agent = await signInAs(app, role);
      const response = await agent.get(PATH).expect(403);
      expect(response.body.message).toBe(FORBIDDEN_MESSAGE);
    }

    // Not signed in.
    await request(app.getHttpServer()).get(PATH).expect(401);
  });
});
