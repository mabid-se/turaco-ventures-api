import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { TurnstileVerifier } from '../src/common/turnstile/turnstile.service.js';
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
const VALID_TOKEN = 'valid-turnstile-token';
let phoneSerial = 0;

function uniquePhone(): string {
  phoneSerial += 1;
  return `+92333${String(1_000_000 + phoneSerial).slice(-7)}`;
}

describe('M5-06 link earlier leads to a customer account (e2e)', () => {
  let app: INestApplication;
  let prisma: Prisma;
  let content: PricedContent;
  const agents = new Map<Role, SignedInAgent>();
  const ids = new Map<Role, string>();

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TurnstileVerifier)
      .useValue({
        verify: (token: string) =>
          Promise.resolve({ success: token === VALID_TOKEN, errorCodes: [] }),
      })
      .compile();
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

  async function customer(
    overrides: { phone?: string | null; email?: string; role?: Role; isActive?: boolean } = {},
  ) {
    return prisma.user.create({
      data: {
        id: randomUUID(),
        name: `Customer ${randomUUID().slice(0, 6)}`,
        email: overrides.email ?? `c-${randomUUID()}@example.com`,
        phone: overrides.phone === undefined ? uniquePhone() : overrides.phone,
        role: overrides.role ?? 'customer',
        isActive: overrides.isActive ?? true,
      },
    });
  }

  /** A lead assigned to the sales user, with the given phone and email. */
  async function salesLead(phone: string, email: string | null = null) {
    return createLead(prisma, { phone, email, assignedToId: ids.get('sales') });
  }

  function matches(leadId: string, role: Role = 'sales') {
    return agent(role).get(`/api/v1/admin/leads/${leadId}/account-matches`);
  }

  function link(leadId: string, userId: string, role: Role = 'sales') {
    return agent(role).post(`/api/v1/admin/leads/${leadId}/link-user`).send({ userId });
  }

  it('AC-1 matches on phone, email or both', async () => {
    const phone = uniquePhone();
    const email = `ayesha-${randomUUID()}@example.com`;
    const byPhone = await customer({ phone });
    const byEmail = await customer({ email: email.toUpperCase(), phone: null });
    const lead = await salesLead(phone, email);

    const response = await matches(lead.id).expect(200);
    const rows = response.body.data as Array<{ id: string; matchedOn: string[] }>;
    expect(rows.find((row) => row.id === byPhone.id)?.matchedOn).toEqual(['phone']);
    expect(rows.find((row) => row.id === byEmail.id)?.matchedOn).toEqual(['email']);
    expect(Object.keys(rows[0] as object).sort()).toEqual(
      ['createdAt', 'email', 'id', 'image', 'matchedOn', 'name', 'phone'].sort(),
    );
  });

  it('AC-2 lists only active customers, best first', async () => {
    const phone = uniquePhone();
    const email = `both-${randomUUID()}@example.com`;
    const phoneOnly = await customer({ phone });
    const both = await customer({ phone, email });
    await customer({ phone, role: 'sales' });
    await customer({ phone, isActive: false });
    const lead = await salesLead(phone, email);

    const response = await matches(lead.id).expect(200);
    const rowIds = (response.body.data as Array<{ id: string }>).map((row) => row.id);
    expect(rowIds).toEqual([both.id, phoneOnly.id]);
  });

  it('AC-3 links the lead and its quotations', async () => {
    const phone = uniquePhone();
    const target = await customer({ phone });
    const lead = await salesLead(phone);
    for (let index = 0; index < 2; index += 1) {
      await agent('sales')
        .post('/api/v1/admin/quotations')
        .send(quotationBody(lead.id, content))
        .expect(201);
    }

    const response = await link(lead.id, target.id).expect(200);
    expect(response.body.id).toBe(lead.id);
    expect(response.body.account.id).toBe(target.id);

    const quotations = await prisma.quotation.findMany({ where: { leadId: lead.id } });
    expect(quotations).toHaveLength(2);
    expect(quotations.every((row) => row.userId === target.id)).toBe(true);
  });

  it('AC-4 adds one history note', async () => {
    const phone = uniquePhone();
    const target = await customer({ phone });
    const lead = await salesLead(phone);
    await link(lead.id, target.id).expect(200);

    const notes = await prisma.leadNote.findMany({ where: { leadId: lead.id } });
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({
      kind: 'history',
      authorId: ids.get('sales'),
      text: `Linked to customer account ${target.name}`,
    });
  });

  it('AC-5 same account 200, other account 409', async () => {
    const phone = uniquePhone();
    const first = await customer({ phone });
    const second = await customer({ phone });
    const lead = await salesLead(phone);
    await link(lead.id, first.id).expect(200);

    await link(lead.id, first.id).expect(200);
    expect(await prisma.leadNote.count({ where: { leadId: lead.id } })).toBe(1);

    const conflict = await link(lead.id, second.id).expect(409);
    expect(conflict.body.message).toBe('This lead is already linked to another account');
    const row = await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } });
    expect(row.userId).toBe(first.id);
  });

  it('AC-6 refuses an account that does not match', async () => {
    const lead = await salesLead(uniquePhone(), `lead-${randomUUID()}@example.com`);
    const stranger = await customer();

    const response = await link(lead.id, stranger.id).expect(422);
    expect(response.body.message).toBe("This account does not match the lead's phone or email");
    const row = await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } });
    expect(row.userId).toBeNull();
  });

  it('AC-6 a staff or unknown user is not a customer', async () => {
    const phone = uniquePhone();
    const staff = await customer({ phone, role: 'sales' });
    const lead = await salesLead(phone);

    const staffResponse = await link(lead.id, staff.id).expect(404);
    expect(staffResponse.body.message).toBe('Customer not found');
    await link(lead.id, randomUUID()).expect(404);
    await link(lead.id, 'not-a-uuid').expect(400);
  });

  it('AC-7 new quotation gets the customer id', async () => {
    const phone = uniquePhone();
    const target = await customer({ phone });
    const lead = await salesLead(phone);
    await link(lead.id, target.id).expect(200);

    const created = await agent('sales')
      .post('/api/v1/admin/quotations')
      .send(quotationBody(lead.id, content))
      .expect(201);
    const row = await prisma.quotation.findUniqueOrThrow({ where: { id: created.body.id } });
    expect(row.userId).toBe(target.id);
  });

  it("AC-8 signed-in customer's website lead is linked", async () => {
    const response = await agent('customer')
      .post('/api/v1/public/contact')
      .send({
        turnstileToken: VALID_TOKEN,
        name: 'Ayesha Khan',
        countryCode: '+92',
        phoneNumber: '0300 7654321',
        message: 'Please call me back.',
      })
      .expect(201);
    const row = await prisma.lead.findUniqueOrThrow({ where: { id: response.body.data.leadId } });
    expect(row.userId).toBe(ids.get('customer'));

    const guest = await request(app.getHttpServer())
      .post('/api/v1/public/contact')
      .send({
        turnstileToken: VALID_TOKEN,
        name: 'Guest Visitor',
        countryCode: '+92',
        phoneNumber: '0300 7654322',
      })
      .expect(201);
    const guestRow = await prisma.lead.findUniqueOrThrow({
      where: { id: guest.body.data.leadId },
    });
    expect(guestRow.userId).toBeNull();
  });

  it('AC-8 a signed-in staff member is not linked', async () => {
    const response = await agent('admin')
      .post('/api/v1/public/contact')
      .send({
        turnstileToken: VALID_TOKEN,
        name: 'Staff Test',
        countryCode: '+92',
        phoneNumber: '0300 7654323',
      })
      .expect(201);
    const row = await prisma.lead.findUniqueOrThrow({ where: { id: response.body.data.leadId } });
    expect(row.userId).toBeNull();
  });

  it('each role allowed or forbidden', async () => {
    const phone = uniquePhone();
    const target = await customer({ phone });
    const lead = await createLead(prisma, { phone });

    for (const role of ['super_admin', 'admin'] as const) {
      await matches(lead.id, role).expect(200);
    }
    // Sales only reach the leads assigned to them.
    await matches(lead.id, 'sales').expect(404);
    await link(lead.id, target.id, 'sales').expect(404);
    for (const role of ['operations', 'accounts', 'customer'] as const) {
      await matches(lead.id, role).expect(403);
      await link(lead.id, target.id, role).expect(403);
    }
    await request(app.getHttpServer())
      .get(`/api/v1/admin/leads/${lead.id}/account-matches`)
      .expect(401);
    await link(lead.id, target.id, 'admin').expect(200);
  });
});
