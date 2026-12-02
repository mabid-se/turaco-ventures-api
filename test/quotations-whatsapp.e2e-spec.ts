import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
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

describe('M4-07 quotations: WhatsApp text (e2e)', () => {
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

  type Saved = { id: string; number: string; leadName: string; phone: string };

  /** A saved draft (worked example, total PKR 330,000) on a lead of the sales user. */
  async function draft(priced: PricedContent = content): Promise<Saved> {
    const lead = await createLead(prisma, {
      assignedToId: ids.get('sales'),
      destinationText: 'Hunza Valley',
      days: 5,
      adults: 8,
      children: 3,
    });
    const response = await agent('sales')
      .post('/api/v1/admin/quotations')
      .send(quotationBody(lead.id, priced))
      .expect(201);
    return {
      id: response.body.id as string,
      number: response.body.number as string,
      leadName: lead.name,
      phone: lead.phone,
    };
  }

  function whatsapp(id: string, role: Role = 'sales', lang?: string) {
    const call = agent(role).get(`/api/v1/admin/quotations/${id}/whatsapp-text`);
    return lang === undefined ? call : call.query({ lang });
  }

  function bullets(text: string): string[] {
    return text.split('\n').filter((line) => line.startsWith('• '));
  }

  it('AC-1 English text by default and with lang=en', async () => {
    const { id, number, leadName } = await draft();

    const plain = await whatsapp(id).expect(200);
    const english = await whatsapp(id, 'sales', 'en').expect(200);
    expect(plain.body.lang).toBe('en');
    expect(english.body).toEqual(plain.body);

    const text = plain.body.text as string;
    for (const expected of [
      `Assalam o Alaikum ${leadName},`,
      `Your quotation *${number}*:`,
      '📍 Destination: Hunza Valley',
      '📅 Travel: July 5th, 2027 (5 days)',
      '👥 People: 11 including 3 children (under 10)',
      '💰 Total: *PKR 330,000*',
      '⏳ Valid until: ',
      'Questions? WhatsApp +92 305 3554532 or call +92 330 5978097.',
    ]) {
      expect(text).toContain(expected);
    }
    expect(bullets(text)).toHaveLength(4);
    expect(text).not.toContain('View your quote');
  });

  it('AC-2 Urdu text with lang=ur', async () => {
    const { id, number } = await draft();

    const english = (await whatsapp(id, 'sales', 'en').expect(200)).body.text as string;
    const urdu = await whatsapp(id, 'sales', 'ur').expect(200);
    expect(urdu.body.lang).toBe('ur');
    const text = urdu.body.text as string;
    for (const expected of [
      'السلام علیکم',
      `*${number}*`,
      'July 5th, 2027 (5 دن)',
      '👥 افراد: 11 لوگ بمع 3 بچے (10 سال سے کم عمر)',
      '*PKR 330,000*',
    ]) {
      expect(text).toContain(expected);
    }
    expect(bullets(text)).toEqual(bullets(english));
  });

  it('AC-5 the share link appears once one exists', async () => {
    const { id } = await draft();
    const link = await agent('sales').post(`/api/v1/admin/quotations/${id}/share-link`).expect(201);

    const text = (await whatsapp(id).expect(200)).body.text as string;
    expect(text).toContain(`View your quote: ${link.body.shareUrl as string}`);
  });

  it('AC-6 rate change after save: saved total', async () => {
    const own = await createPricedContent(prisma);
    const { id } = await draft(own);
    await prisma.hotelRate.update({
      where: { id: own.hotelRateId },
      data: { pricePerNight: 9_500 },
    });

    const text = (await whatsapp(id).expect(200)).body.text as string;
    expect(text).toContain('*PKR 330,000*');
  });

  it('AC-7 no cost or contact data, even for super_admin', async () => {
    const { id, phone } = await draft();

    const text = (await whatsapp(id, 'super_admin', 'ur').expect(200)).body.text as string;
    for (const hidden of ['25,000', '72,000', '125,000', phone, 'Margin', 'Cost']) {
      expect(text).not.toContain(hidden);
    }
  });

  it('each role allowed or forbidden; bad lang 400', async () => {
    const { id } = await draft();
    for (const role of ['super_admin', 'admin', 'sales', 'operations', 'accounts'] as const) {
      const response = await whatsapp(id, role);
      expect({ role, status: response.status }).toEqual({ role, status: 200 });
    }

    const customer = await whatsapp(id, 'customer');
    expect(customer.status).toBe(403);
    expect(customer.body.message).toBe(FORBIDDEN_MESSAGE);

    await request(app.getHttpServer())
      .get(`/api/v1/admin/quotations/${id}/whatsapp-text`)
      .expect(401);

    // Another person's lead: sales gets "not found".
    const lead = await createLead(prisma, { assignedToId: ids.get('admin') });
    const theirs = await agent('admin')
      .post('/api/v1/admin/quotations')
      .send(quotationBody(lead.id, content))
      .expect(201);
    const hidden = await whatsapp(theirs.body.id as string).expect(404);
    expect(hidden.body.message).toBe('Quotation not found');

    const badLang = await whatsapp(id, 'sales', 'fr').expect(400);
    expect(badLang.body.errors).toEqual([
      { field: 'lang', message: 'lang must be one of: en, ur' },
    ]);
  });

  it('archived quotation is 404; a non-UUID id is 400', async () => {
    const { id } = await draft();
    await prisma.quotation.update({ where: { id }, data: { deletedAt: new Date() } });

    const archived = await whatsapp(id, 'admin').expect(404);
    expect(archived.body.message).toBe('Quotation not found');
    await agent('admin').get('/api/v1/admin/quotations/not-a-uuid/whatsapp-text').expect(400);
  });
});
