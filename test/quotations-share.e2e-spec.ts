import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { AppConfigService } from '../src/config/app-config.service.js';
import { createLead } from './factories/public-content.factory.js';
import {
  createPricedContent,
  quotationBody,
  type PricedContent,
} from './factories/quotation.factory.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

type Prisma = ReturnType<typeof createTestPrismaClient>;

const ALL_ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];
const FORBIDDEN_MESSAGE = 'You do not have permission to do this';
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

describe('M4-06 quotations: share link (e2e)', () => {
  let app: INestApplication;
  let prisma: Prisma;
  let content: PricedContent;
  let webUrl: string;
  const agents = new Map<Role, SignedInAgent>();
  const ids = new Map<Role, string>();

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    webUrl = app.get(AppConfigService).webUrl;

    for (const role of ALL_ROLES) {
      const signed = await signInAs(app, role);
      agents.set(role, signed);
      const session = await signed.get('/api/auth/get-session').expect(200);
      ids.set(role, session.body.user.id as string);
    }
    content = await createPricedContent(prisma);
  });

  afterAll(async () => {
    if (app !== undefined) {
      await app.close();
    }
    await prisma.$disconnect();
  });

  function agent(role: Role): SignedInAgent {
    const found = agents.get(role);
    if (found === undefined) {
      throw new Error(`No signed-in agent for ${role}`);
    }
    return found;
  }

  /** A saved draft on a lead assigned to the sales user. */
  async function draft(): Promise<string> {
    const lead = await createLead(prisma, { assignedToId: ids.get('sales') });
    const response = await agent('sales')
      .post('/api/v1/admin/quotations')
      .send(quotationBody(lead.id, content))
      .expect(201);
    return response.body.id as string;
  }

  function share(id: string, role: Role = 'sales') {
    return agent(role).post(`/api/v1/admin/quotations/${id}/share-link`);
  }

  function tokenOf(shareUrl: string): string {
    return shareUrl.slice(`${webUrl}/q/`.length);
  }

  it('AC-1 creates a link shown on the detail', async () => {
    const id = await draft();
    const before = await agent('sales').get(`/api/v1/admin/quotations/${id}`).expect(200);
    expect(before.body.shareUrl).toBeNull();

    const response = await share(id).expect(201);
    expect(Object.keys(response.body as object)).toEqual(['shareUrl']);
    const shareUrl = response.body.shareUrl as string;
    expect(shareUrl.startsWith(`${webUrl}/q/`)).toBe(true);

    const after = await agent('sales').get(`/api/v1/admin/quotations/${id}`).expect(200);
    expect(after.body.shareUrl).toBe(shareUrl);
  });

  it('AC-2 token is 43 URL-safe characters, unique', async () => {
    const first = await draft();
    const second = await draft();
    const tokens = [
      tokenOf((await share(first).expect(201)).body.shareUrl as string),
      tokenOf((await share(second).expect(201)).body.shareUrl as string),
      tokenOf((await share(first).expect(201)).body.shareUrl as string),
    ];
    for (const token of tokens) {
      expect(token).toMatch(TOKEN);
    }
    expect(new Set(tokens).size).toBe(3);

    const row = await prisma.quotation.findUniqueOrThrow({ where: { id: first } });
    expect(row.shareToken).toBe(tokens[2]);
  });

  it('AC-3 rotating makes the old link 404', async () => {
    const id = await draft();
    const oldToken = tokenOf((await share(id).expect(201)).body.shareUrl as string);
    const newToken = tokenOf((await share(id).expect(201)).body.shareUrl as string);
    expect(newToken).not.toBe(oldToken);

    const server = app.getHttpServer();
    await request(server).get(`/api/v1/public/quotes/${newToken}`).expect(200);
    const old = await request(server).get(`/api/v1/public/quotes/${oldToken}`).expect(404);
    expect(old.body.message).toBe('Quote not found');
  });

  it('each role allowed or forbidden', async () => {
    const id = await draft();
    for (const role of ['super_admin', 'admin', 'sales'] as const) {
      const response = await share(id, role);
      expect({ role, status: response.status }).toEqual({ role, status: 201 });
    }
    for (const role of ['operations', 'accounts', 'customer'] as const) {
      const response = await share(id, role);
      expect({ role, status: response.status }).toEqual({ role, status: 403 });
      expect(response.body.message).toBe(FORBIDDEN_MESSAGE);
    }
    await request(app.getHttpServer())
      .post(`/api/v1/admin/quotations/${id}/share-link`)
      .expect(401);

    // Another person's lead: sales gets "not found".
    const lead = await createLead(prisma, { assignedToId: ids.get('admin') });
    const theirs = await agent('admin')
      .post('/api/v1/admin/quotations')
      .send(quotationBody(lead.id, content))
      .expect(201);
    const hidden = await share(theirs.body.id as string).expect(404);
    expect(hidden.body.message).toBe('Quotation not found');
  });

  it('archived quotation is 404; a non-UUID id is 400', async () => {
    const id = await draft();
    await prisma.quotation.update({ where: { id }, data: { deletedAt: new Date() } });

    const archived = await share(id, 'admin').expect(404);
    expect(archived.body.message).toBe('Quotation not found');
    await share('not-a-uuid', 'admin').expect(400);
  });
});
