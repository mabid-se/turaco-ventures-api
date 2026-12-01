import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { createLead } from './factories/public-content.factory.js';
import {
  createPricedContent,
  pakistanDayPlus,
  quotationBody,
  type PricedContent,
} from './factories/quotation.factory.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

type Prisma = ReturnType<typeof createTestPrismaClient>;

const ALL_ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];
const FORBIDDEN_MESSAGE = 'You do not have permission to do this';

describe('M4-04 quotations: status changes and expiry (e2e)', () => {
  let app: INestApplication;
  let prisma: Prisma;
  let content: PricedContent;
  const agents = new Map<Role, SignedInAgent>();
  const ids = new Map<Role, string>();

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();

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
  async function draft(): Promise<{ id: string; number: string; leadId: string }> {
    const lead = await createLead(prisma, { assignedToId: ids.get('sales') });
    const response = await agent('sales')
      .post('/api/v1/admin/quotations')
      .send(quotationBody(lead.id, content))
      .expect(201);
    return {
      id: response.body.id as string,
      number: response.body.number as string,
      leadId: lead.id,
    };
  }

  function mark(id: string, status: unknown, role: Role = 'sales') {
    return agent(role).patch(`/api/v1/admin/quotations/${id}/status`).send({ status });
  }

  /** Puts the saved validity date `days` from today (negative is in the past). */
  async function setValidUntil(id: string, days: number): Promise<void> {
    await prisma.quotation.update({
      where: { id },
      data: { validUntil: new Date(`${pakistanDayPlus(days)}T00:00:00.000Z`) },
    });
  }

  async function noteTexts(leadId: string): Promise<string[]> {
    const notes = await prisma.leadNote.findMany({
      where: { leadId },
      orderBy: { createdAt: 'asc' },
      select: { text: true },
    });
    return notes.map((note) => note.text);
  }

  it('AC-1 draft marked sent; lines then locked', async () => {
    const { id } = await draft();

    const response = await mark(id, 'sent').expect(200);
    expect(response.body).toMatchObject({ id, status: 'sent', decidedAt: null });
    expect(Date.parse(response.body.sentAt as string)).not.toBeNaN();

    const locked = await agent('sales')
      .patch(`/api/v1/admin/quotations/${id}`)
      .send({ discount: 0 })
      .expect(409);
    expect(locked.body.message).toBe('Only a draft quotation can be changed');
  });

  it('AC-2 sent marked accepted or rejected', async () => {
    for (const status of ['accepted', 'rejected'] as const) {
      const { id } = await draft();
      const sent = await mark(id, 'sent').expect(200);

      const response = await mark(id, status).expect(200);
      expect(response.body).toMatchObject({ status, sentAt: sent.body.sentAt });
      expect(Date.parse(response.body.decidedAt as string)).not.toBeNaN();
    }
  });

  it('AC-3 change not allowed answers 409; wrong values answer 400', async () => {
    const { id } = await draft();

    const refused = await mark(id, 'accepted').expect(409);
    expect(refused.body.message).toBe('A draft quotation cannot be marked accepted');
    const saved = await prisma.quotation.findUniqueOrThrow({ where: { id } });
    expect(saved).toMatchObject({ status: 'draft', sentAt: null, decidedAt: null });

    for (const status of [undefined, 'draft', 'expired', 'lost']) {
      const response = await mark(id, status).expect(400);
      expect(response.body.errors).toEqual([
        { field: 'status', message: 'Choose sent, accepted or rejected' },
      ]);
    }
    await mark(randomUUID(), 'sent').expect(404);
  });

  it('AC-4 draft past its date cannot be sent', async () => {
    const { id } = await draft();
    await setValidUntil(id, -1);

    const response = await mark(id, 'sent').expect(409);
    expect(response.body.message).toBe('Change the validity date before sending');

    await setValidUntil(id, 0);
    await mark(id, 'sent').expect(200);
  });

  it('AC-5 sent shows expired the day after validity', async () => {
    const { id } = await draft();
    await mark(id, 'sent').expect(200);

    await setValidUntil(id, 0);
    const lastDay = await agent('sales').get(`/api/v1/admin/quotations/${id}`).expect(200);
    expect(lastDay.body.status).toBe('sent');

    await setValidUntil(id, -1);
    const expired = await agent('sales').get(`/api/v1/admin/quotations/${id}`).expect(200);
    expect(expired.body.status).toBe('expired');
    const saved = await prisma.quotation.findUniqueOrThrow({ where: { id } });
    expect(saved.status).toBe('sent');
  });

  it('AC-7 final statuses refuse changes; duplicate ok', async () => {
    const accepted = await draft();
    await mark(accepted.id, 'sent').expect(200);
    await mark(accepted.id, 'accepted').expect(200);
    const again = await mark(accepted.id, 'rejected').expect(409);
    expect(again.body.message).toBe('An accepted quotation cannot be marked rejected');

    const expired = await draft();
    await mark(expired.id, 'sent').expect(200);
    await setValidUntil(expired.id, -1);
    const late = await mark(expired.id, 'accepted').expect(409);
    expect(late.body.message).toBe('An expired quotation cannot be marked accepted');

    const copy = await agent('sales')
      .post(`/api/v1/admin/quotations/${expired.id}/duplicate`)
      .expect(201);
    expect(copy.body).toMatchObject({ status: 'draft', sentAt: null, decidedAt: null });
    await mark(copy.body.id as string, 'sent').expect(200);
  });

  it('AC-8 status change adds a lead note; the lead status stays', async () => {
    const { id, number, leadId } = await draft();
    await mark(id, 'sent').expect(200);
    await mark(id, 'accepted').expect(200);

    const texts = await noteTexts(leadId);
    expect(texts.slice(-2)).toEqual([
      `Quotation ${number} marked as sent`,
      `Quotation ${number} marked as accepted`,
    ]);
    const lead = await prisma.lead.findUniqueOrThrow({ where: { id: leadId } });
    expect(lead.status).toBe('quoted');
  });

  it('AC-9 two changes at once: one 200, one 409', async () => {
    const { id, number, leadId } = await draft();

    const responses = await Promise.all([mark(id, 'sent'), mark(id, 'sent', 'admin')]);
    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([200, 409]);

    const texts = await noteTexts(leadId);
    expect(texts.filter((text) => text === `Quotation ${number} marked as sent`)).toHaveLength(1);
  });

  it('each role allowed or forbidden', async () => {
    for (const role of ['super_admin', 'admin', 'sales'] as const) {
      const { id } = await draft();
      const response = await mark(id, 'sent', role);
      expect({ role, status: response.status }).toEqual({ role, status: 200 });
    }

    const target = await draft();
    for (const role of ['operations', 'accounts', 'customer'] as const) {
      const response = await mark(target.id, 'sent', role);
      expect({ role, status: response.status }).toEqual({ role, status: 403 });
      expect(response.body.message).toBe(FORBIDDEN_MESSAGE);
    }

    // Another person's lead: sales gets "not found".
    const lead = await createLead(prisma, { assignedToId: ids.get('admin') });
    const theirs = await agent('admin')
      .post('/api/v1/admin/quotations')
      .send(quotationBody(lead.id, content))
      .expect(201);
    const hidden = await mark(theirs.body.id as string, 'sent').expect(404);
    expect(hidden.body.message).toBe('Quotation not found');

    await request(app.getHttpServer())
      .patch(`/api/v1/admin/quotations/${target.id}/status`)
      .send({ status: 'sent' })
      .expect(401);
  });
});
