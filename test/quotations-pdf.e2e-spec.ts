import type { INestApplication } from '@nestjs/common';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Test } from '@nestjs/testing';
import sharp from 'sharp';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { AppConfigService } from '../src/config/app-config.service.js';
import { defaultHeaderPhoto } from '../src/pdf/header-photo.js';
import {
  createLead,
  createLeadNote,
  createTripImage,
  createVehicleImage,
} from './factories/public-content.factory.js';
import {
  createPricedContent,
  quotationBody,
  type PricedContent,
} from './factories/quotation.factory.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { binaryParser, pdfPages, pdfText, pdfTextLines } from './helpers/pdf-text.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

type Prisma = ReturnType<typeof createTestPrismaClient>;

const ALL_ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];
const PLAN = {
  title: 'Family Tour to Naran',
  departureCity: 'Islamabad',
  adults: 10,
  children: 2,
  days: [
    {
      title: 'Drive to Shogran',
      details: 'Along the Kunhar River.\n- Tea stop in Balakot',
      meals: ['breakfast', 'dinner'],
      overnightPlace: 'Shogran',
      travelTime: 'About 7 hours',
    },
    { title: 'Lake day', details: '- Jeep ride' },
  ],
  inclusions: [
    { kind: 'included', text: 'Private Coaster' },
    { kind: 'excluded', text: 'Lunches' },
  ],
};
const FORBIDDEN_MESSAGE = 'You do not have permission to do this';

describe('M4-05 quotations: PDF download (e2e)', () => {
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

  type Saved = { id: string; number: string; leadId: string; leadName: string; phone: string };

  /** A saved draft (worked example, total PKR 330,000) on a lead of the sales user. */
  async function draft(
    overrides: Record<string, unknown> = {},
    priced: PricedContent = content,
  ): Promise<Saved> {
    const lead = await createLead(prisma, { assignedToId: ids.get('sales') });
    const response = await agent('sales')
      .post('/api/v1/admin/quotations')
      .send(quotationBody(lead.id, priced, overrides))
      .expect(201);
    return {
      id: response.body.id as string,
      number: response.body.number as string,
      leadId: lead.id,
      leadName: lead.name,
      phone: lead.phone,
    };
  }

  function download(id: string, role: Role = 'sales') {
    return agent(role).get(`/api/v1/admin/quotations/${id}/pdf`).buffer(true).parse(binaryParser);
  }

  async function textOf(id: string, role: Role = 'sales'): Promise<string> {
    const response = await download(id, role).expect(200);
    return pdfText(response.body as Buffer);
  }

  it('AC-1 downloads a PDF named by the number', async () => {
    const { id, number } = await draft();

    const response = await download(id).expect(200);
    expect(response.headers['content-type']).toBe('application/pdf');
    expect(response.headers['content-disposition']).toBe(`attachment; filename="${number}.pdf"`);
    const body = response.body as Buffer;
    expect(body.subarray(0, 4).toString('latin1')).toBe('%PDF');
  });

  /** Every page's words in one line, so a phrase is found across line breaks. */
  async function wordsOf(id: string, role: Role = 'sales'): Promise<string> {
    return pdfPages((await download(id, role).expect(200)).body as Buffer).join(' ');
  }

  it('M9-10 AC-4 to AC-7 the PDF shows the plan in order, then the total and the terms', async () => {
    const { id, number, leadName } = await draft({
      ...PLAN,
      notes: 'Rooms are held until the quotation expires.',
    });

    const words = await wordsOf(id);
    let from = 0;
    for (const expected of [
      'Quotation',
      number,
      'Issued',
      PLAN.title,
      leadName,
      'July 5th, 2027',
      'Islamabad',
      '10 adults + 2 children',
      'Thank you for choosing Turaco Ventures.',
      'Drive to Shogran',
      'July 5th, 2027',
      'Tea stop in Balakot',
      'Breakfast, dinner',
      'Lake day',
      'July 6th, 2027',
      'Included',
      'Private Coaster',
      'Not included',
      'Lunches',
      'Total price',
      'PKR 330,000',
      'for 10 adults',
      '+ 2 children',
      'Notes',
      'Rooms are held until the quotation expires.',
      'Terms',
      '100% at 24 hours or less, or if you do not show up.',
      '/terms',
      'We look forward to travelling with you.',
      'Team Turaco Ventures',
    ]) {
      const at = words.indexOf(expected, from);
      expect({ expected, found: at >= from }).toEqual({ expected, found: true });
      from = at;
    }
    for (const contact of ['+92 330 5978097', '+92 305 3554532', 'turacoventures@gmail.com']) {
      expect(words).toContain(contact);
    }
  });

  it('M9-10 AC-7 the terms line is a link to the website', async () => {
    const { id } = await draft();
    const body = (await download(id).expect(200)).body as Buffer;
    const { webUrl } = app.get(AppConfigService);
    expect(body.toString('latin1')).toContain(`/URI (${webUrl}/terms)`);
  });

  it('M9-10 AC-6, AC-8 without a plan: number as title, services as included', async () => {
    const { id, number } = await draft({ adults: 3 });
    const words = await wordsOf(id);
    expect(words).toContain(`Quotation ${number}`);
    for (const name of [content.vehicleName, content.hotelName, content.tripTitle, 'Guide']) {
      expect(words).toContain(name);
    }
    expect(words).toContain('PKR 110,000 a person for 3 adults');
    expect(words).not.toContain('Not included');
    expect(words).not.toContain('Day 1');
  });

  it('AC-5, M9-10 AC-9 only the saved total, never a service price', async () => {
    const own = await createPricedContent(prisma);
    const { id } = await draft({}, own);
    await prisma.hotelRate.update({
      where: { id: own.hotelRateId },
      data: { pricePerNight: 9_500 },
    });

    const words = await wordsOf(id);
    expect(words).toContain('PKR 330,000');
    for (const price of ['8,000', '96,000', '336,000', '6,000', '9,500', '40,000', 'Subtotal']) {
      expect(words).not.toContain(price);
    }
  });

  it('M9-10 AC-11 fifteen long days: every word is there, headings keep their text', async () => {
    const days = Array.from({ length: 15 }, (_, day) => ({
      title: `Stage${day} of the long tour`,
      details: Array.from(
        { length: 4 + (day % 5) * 3 },
        (_row, row) =>
          `${row % 2 === 0 ? '- ' : ''}first${day}x${row} ${'walk along the river '.repeat(1 + (row % 7))}last${day}x${row}`,
      ).join('\n'),
      meals: ['breakfast'],
      overnightPlace: `Night${day}`,
    }));
    const inclusions = Array.from({ length: 40 }, (_, line) => ({
      kind: line % 3 === 0 ? 'excluded' : 'included',
      text: `item${line} ${'with a long description '.repeat(line % 8)}end${line}`,
    }));
    const { id } = await draft({ days, inclusions, notes: 'note '.repeat(390) + 'lastnote' });

    const pages = pdfPages((await download(id).expect(200)).body as Buffer);
    expect(pages.length).toBeGreaterThan(4);
    pages.forEach((page, index) => {
      expect(page).toContain(`Page ${index + 1} of ${pages.length}`);
    });
    const words = new Set(pages.join(' ').split(' '));
    const expected = [...days.map((day) => day.details), ...inclusions.map((line) => line.text)]
      .join(' ')
      .match(/(?:first|last|item|end)\d+(?:x\d+)?/g) as string[];
    expect(expected.filter((word) => !words.has(word))).toEqual([]);
    expect(words).toContain('lastnote');
    days.forEach((_, day) => {
      const page = pages.find((text) => text.includes(`Stage${day} `)) ?? '';
      expect(page).toContain(`first${day}x0`);
      expect(page).toContain(`last${day}x1 `);
      expect(pages.some((text) => text.includes(`Night in Night${day} `))).toBe(true);
    });
  });

  it('M9-10 AC-11 the longest words and names still make a PDF', async () => {
    const wide = 'W'.repeat(120);
    const { id } = await draft({
      title: wide,
      departureCity: 'W'.repeat(80),
      adults: 1_000,
      children: 1_000,
      days: [
        {
          title: wide,
          details: 'W'.repeat(8_000),
          meals: ['breakfast', 'lunch', 'dinner'],
          overnightPlace: 'W'.repeat(80),
          travelTime: 'W'.repeat(80),
        },
      ],
      inclusions: [{ kind: 'included', text: 'W'.repeat(200) }],
    });
    const words = (await wordsOf(id)).replace(/[^W]/g, '');
    expect(words.length).toBeGreaterThanOrEqual(120 + 80 + 120 + 8_000 + 160 + 200);
  });

  describe('M9-10 AC-10 header photo', () => {
    let photos: Server;
    let base: string;
    const asked: string[] = [];

    beforeAll(async () => {
      const webp = await sharp({
        create: { width: 1600, height: 900, channels: 3, background: '#336699' },
      })
        .webp()
        .toBuffer();
      photos = createServer((req, res) => {
        asked.push(req.url ?? '');
        if (req.url?.includes('slow') === true) return; // Never answers.
        if (req.url?.includes('moved') === true) {
          res.writeHead(302, { location: '/photo.webp' }).end();
        } else if (req.url?.includes('photo') === true) {
          res.writeHead(200, { 'content-type': 'image/webp' }).end(webp);
        } else if (req.url?.includes('broken') === true) {
          res.writeHead(200, { 'content-type': 'image/webp' }).end('not a photo');
        } else {
          res.writeHead(404).end('missing');
        }
      });
      await new Promise<void>((resolve) => photos.listen(0, '127.0.0.1', resolve));
      base = `http://127.0.0.1:${(photos.address() as AddressInfo).port}`;
      vi.spyOn(app.get(AppConfigService), 'storage', 'get').mockReturnValue({
        endpoint: base,
        region: 'auto',
        bucket: 'photos',
        accessKeyId: 'test',
        secretAccessKey: 'test',
        publicUrl: base,
      });
    });

    afterAll(async () => {
      vi.restoreAllMocks();
      photos.closeAllConnections();
      await new Promise((resolve) => photos.close(resolve));
    });

    const isOurs = (pdf: Buffer) => pdf.includes(defaultHeaderPhoto());

    async function withTripPhoto(url: string): Promise<Buffer> {
      const own = await createPricedContent(prisma);
      await createTripImage(prisma, own.tripId, url);
      const { id } = await draft({}, own);
      return (await download(id).expect(200)).body as Buffer;
    }

    it("uses the trip's WebP photo, made small", async () => {
      const pdf = await withTripPhoto(`${base}/trip/photo.webp`);
      expect(asked).toContain('/trip/photo.webp');
      expect(isOurs(pdf)).toBe(false);
      expect(pdf.length).toBeLessThan(1_000_000);
    });

    it('uses a vehicle photo when nothing before it has one', async () => {
      const own = await createPricedContent(prisma);
      await createVehicleImage(prisma, own.vehicleId, `${base}/vehicle/photo.webp`);
      const { id } = await draft({}, own);
      expect(isOurs((await download(id).expect(200)).body as Buffer)).toBe(false);
      expect(asked).toContain('/vehicle/photo.webp');
    });

    it('uses our own photo for a missing, broken, moved or foreign one', async () => {
      for (const path of ['gone.webp', 'broken.webp', 'moved.webp']) {
        expect({ path, ours: isOurs(await withTripPhoto(`${base}/trip/${path}`)) }).toEqual({
          path,
          ours: true,
        });
      }
      const foreign = base.replace('127.0.0.1', 'localhost');
      expect(isOurs(await withTripPhoto(`${foreign}/trip/photo-foreign.webp`))).toBe(true);
      expect(asked).not.toContain('/trip/photo-foreign.webp');
    });

    it('gives a slow photo 3 seconds at most', async () => {
      const started = Date.now();
      expect(isOurs(await withTripPhoto(`${base}/trip/slow.webp`))).toBe(true);
      expect(Date.now() - started).toBeLessThan(6_000);
    });
  });

  it('AC-6 no cost, internal notes or contact data, even for super_admin', async () => {
    const { id, leadId, phone } = await draft();
    await createLeadNote(prisma, leadId, { text: 'Internal: customer is price sensitive' });

    const text = await textOf(id, 'super_admin');
    // Unit costs 25,000 (coaster) and the hotel and vehicle cost totals.
    for (const hidden of ['25,000', '72,000', '125,000', phone, 'Internal:', 'Margin', 'Cost']) {
      expect(text).not.toContain(hidden);
    }
  });

  it('AC-8 shown status printed', async () => {
    const { id } = await draft();
    expect(pdfTextLines((await download(id).expect(200)).body as Buffer)).toContain('Draft');

    await agent('sales')
      .patch(`/api/v1/admin/quotations/${id}/status`)
      .send({ status: 'sent' })
      .expect(200);
    expect(pdfTextLines((await download(id).expect(200)).body as Buffer)).not.toContain('Draft');
  });

  it('each role allowed or forbidden', async () => {
    const { id } = await draft();
    for (const role of ['super_admin', 'admin', 'sales', 'operations', 'accounts'] as const) {
      const response = await download(id, role);
      expect({ role, status: response.status }).toEqual({ role, status: 200 });
    }

    const customer = await agent('customer').get(`/api/v1/admin/quotations/${id}/pdf`);
    expect(customer.status).toBe(403);
    expect(customer.body.message).toBe(FORBIDDEN_MESSAGE);

    await request(app.getHttpServer()).get(`/api/v1/admin/quotations/${id}/pdf`).expect(401);

    // Another person's lead: sales gets "not found", in the JSON error shape.
    const lead = await createLead(prisma, { assignedToId: ids.get('admin') });
    const theirs = await agent('admin')
      .post('/api/v1/admin/quotations')
      .send(quotationBody(lead.id, content))
      .expect(201);
    const hidden = await agent('sales')
      .get(`/api/v1/admin/quotations/${theirs.body.id as string}/pdf`)
      .expect(404);
    expect(hidden.body.message).toBe('Quotation not found');
  });

  it('archived quotation is 404; a non-UUID id is 400', async () => {
    const { id } = await draft();
    await prisma.quotation.update({ where: { id }, data: { deletedAt: new Date() } });

    const archived = await agent('admin').get(`/api/v1/admin/quotations/${id}/pdf`).expect(404);
    expect(archived.body.message).toBe('Quotation not found');
    await agent('admin').get('/api/v1/admin/quotations/not-a-uuid/pdf').expect(400);
  });
});
