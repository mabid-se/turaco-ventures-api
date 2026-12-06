import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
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

describe('M4-03 quotations: change a draft and duplicate (e2e)', () => {
  let app: INestApplication;
  let prisma: Prisma;
  const agents = new Map<Role, SignedInAgent>();
  const ids = new Map<Role, string>();

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();

    for (const role of ['admin', 'sales'] as const) {
      const signed = await signInAs(app, role);
      agents.set(role, signed);
      const session = await signed.get('/api/auth/get-session').expect(200);
      ids.set(role, session.body.user.id as string);
    }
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

  /** A saved draft on a lead assigned to the sales user, priced from its own content. */
  async function draft(): Promise<{ id: string; number: string; content: PricedContent }> {
    const content = await createPricedContent(prisma);
    const lead = await createLead(prisma, { assignedToId: ids.get('sales') });
    const response = await agent('sales')
      .post('/api/v1/admin/quotations')
      .send(quotationBody(lead.id, content))
      .expect(201);
    return { id: response.body.id as string, number: response.body.number as string, content };
  }

  function patch(id: string, body: Record<string, unknown>, role: Role = 'sales') {
    return agent(role).patch(`/api/v1/admin/quotations/${id}`).send(body);
  }

  it('AC-5 sent items replace the lines and are priced at today’s rates', async () => {
    const { id, content } = await draft();
    await prisma.hotelRate.update({
      where: { id: content.hotelRateId },
      data: { pricePerNight: 9_000 },
    });

    const response = await patch(id, {
      items: [
        { kind: 'hotel', roomTypeId: content.roomTypeId, rooms: 2, nights: 4 },
        { kind: 'extra', description: 'Jeep safari', quantity: 2, unitPrice: 5_000 },
      ],
      discount: 1_000,
    }).expect(200);

    expect(response.body.items).toMatchObject([
      { kind: 'hotel', quantity: 8, unitPrice: 9_000, lineTotal: 72_000, position: 0 },
      { kind: 'extra', description: 'Jeep safari', quantity: 2, lineTotal: 10_000, position: 1 },
    ]);
    expect(response.body).toMatchObject({ subtotal: 82_000, discount: 1_000, total: 81_000 });
    expect(await prisma.quotationItem.count({ where: { quotationId: id } })).toBe(2);
  });

  it('AC-5 other fields change; totals follow a new discount', async () => {
    const { id } = await draft();
    const validUntil = pakistanDayPlus(14);

    const response = await patch(id, {
      type: 'custom',
      validUntil,
      notes: '  Includes breakfast  ',
      discount: 16_000,
    }).expect(200);

    expect(response.body).toMatchObject({
      type: 'custom',
      validUntil,
      notes: 'Includes breakfast',
      subtotal: 336_000,
      discount: 16_000,
      total: 320_000,
      status: 'draft',
    });

    const tooMuch = await patch(id, { discount: 400_000 }).expect(400);
    expect(tooMuch.body.errors).toEqual([
      { field: 'discount', message: 'The discount cannot be more than the subtotal' },
    ]);
  });

  it('AC-5 a quotation that is not draft answers 409 and does not change', async () => {
    const { id } = await draft();
    await prisma.quotation.update({ where: { id }, data: { status: 'sent' } });

    const response = await patch(id, { discount: 0 }).expect(409);
    expect(response.body.message).toBe('Only a draft quotation can be changed');

    const saved = await prisma.quotation.findUniqueOrThrow({ where: { id } });
    expect(saved.discount).toBe(6_000);
  });

  it('AC-6 duplicate makes a new draft with the old prices', async () => {
    const original = await draft();
    await prisma.quotation.update({ where: { id: original.id }, data: { status: 'sent' } });
    await prisma.hotelRate.update({
      where: { id: original.content.hotelRateId },
      data: { pricePerNight: 11_000 },
    });

    const response = await agent('sales')
      .post(`/api/v1/admin/quotations/${original.id}/duplicate`)
      .expect(201);

    expect(response.body.id).not.toBe(original.id);
    expect(response.body.number).toMatch(/^QT-\d{4}-\d{4}$/);
    expect(response.body.number).not.toBe(original.number);
    expect(response.body).toMatchObject({
      status: 'draft',
      validUntil: pakistanDayPlus(7),
      subtotal: 336_000,
      discount: 6_000,
      total: 330_000,
    });
    expect(response.body.items[0]).toMatchObject({ unitPrice: 8_000, lineTotal: 96_000 });

    const read = await agent('sales').get(`/api/v1/admin/quotations/${original.id}`).expect(200);
    expect(read.body).toMatchObject({ status: 'sent', number: original.number, total: 330_000 });

    // The copy's prices change only when its lines are sent again.
    const repriced = await patch(response.body.id as string, {
      items: [{ kind: 'hotel', roomTypeId: original.content.roomTypeId, rooms: 3, nights: 4 }],
      discount: 0,
    }).expect(200);
    expect(repriced.body.items[0]).toMatchObject({ unitPrice: 11_000, lineTotal: 132_000 });
  });

  it('AC-2 M4-10 ignores a level sent on update', async () => {
    const { id } = await draft();

    const response = await patch(id, { level: 'detailed', notes: 'Window seats' }).expect(200);

    expect(response.body).not.toHaveProperty('level');
    expect(response.body.notes).toBe('Window seats');
    expect((await prisma.quotation.findUniqueOrThrow({ where: { id } })).level).toBeNull();
  });

  it('AC-3 M4-10 update answer has no level', async () => {
    const { id } = await draft();

    const response = await patch(id, { discount: 0 }).expect(200);

    expect(response.body).not.toHaveProperty('level');
    expect(response.body.total).toBe(336_000);
  });

  it('AC-7 M4-10 keeps a saved level, writes none', async () => {
    const { id } = await draft();
    // A row saved before M4-10 still holds its level (Q2 B: never deleted).
    await prisma.quotation.update({ where: { id }, data: { level: 'quick' } });

    await patch(id, { notes: 'Late check-out' }).expect(200);
    const copy = await agent('sales').post(`/api/v1/admin/quotations/${id}/duplicate`).expect(201);

    expect((await prisma.quotation.findUniqueOrThrow({ where: { id } })).level).toBe('quick');
    const copied = await prisma.quotation.findUniqueOrThrow({ where: { id: copy.body.id } });
    expect(copied.level).toBeNull();
  });
});
