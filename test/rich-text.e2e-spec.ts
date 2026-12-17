import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/common/setup-app.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import type { SignedInAgent } from './helpers/auth-session.js';
import { signInAs } from './helpers/auth-session.js';
import { convertRichText } from '../src/prisma/rich-text-conversion.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

/**
 * M7-11: the four long text fields are saved as cleaned HTML, with a text limit (readable characters), a whole-HTML
 * limit and at most 10 photos.
 */

vi.setConfig({ testTimeout: 120_000, hookTimeout: 300_000 });

const DIRTY =
  '<p style="color:red" onclick="x()">Lakes <strong>and</strong> meadows</p><script>alert(1)</script>';
const CLEAN = '<p>Lakes <strong>and</strong> meadows</p>';
const PHOTO = '<img src="https://images.example.com/destination/2026/naran.jpg" alt="Naran">';

type ErrorBody = { errors?: Array<{ field: string; message: string }> };
const messagesFor = (body: ErrorBody, field: string) =>
  (body.errors ?? []).filter((error) => error.field === field).map((error) => error.message);

describe('Rich text fields (e2e, spec M7-11)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let editor: SignedInAgent;

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    editor = await signInAs(app, 'operations');
  });

  afterAll(async () => {
    if (app !== undefined) await app.close();
    await prisma.$disconnect();
  });

  const destination = (name: string, description: string) =>
    editor.post('/api/v1/admin/destinations').send({
      name,
      region: 'gilgit_baltistan',
      summary: 'Lakes and meadows',
      description,
    });

  it('AC-1 and AC-6 stores the cleaned HTML and serves it on the admin and public routes', async () => {
    const created = await destination('Naran', DIRTY).expect(201);
    expect(created.body.description).toBe(CLEAN);

    const admin = await editor.get(`/api/v1/admin/destinations/${created.body.id}`).expect(200);
    expect(admin.body.description).toBe(CLEAN);

    await prisma.destination.update({
      where: { id: created.body.id },
      data: { isPublished: true },
    });
    const page = await editor.get(`/api/v1/public/destinations/${created.body.slug}`).expect(200);
    expect(page.body.data.description).toBe(CLEAN);
  });

  it('AC-5 refuses readable text over the text limit, with the field name and limit', async () => {
    const response = await destination('Long text', `<p>${'a'.repeat(10_001)}</p>`).expect(400);
    expect(messagesFor(response.body, 'description')).toContain(
      'Description is too long (10,000 characters at most)',
    );
    await destination('Just fits', `<p><strong>${'a'.repeat(10_000)}</strong></p>`).expect(201);
  });

  it('AC-5 refuses HTML over the whole HTML limit, even with little text', async () => {
    const response = await destination(
      'Heavy markup',
      '<p class="text-center"><u>a</u></p>'.repeat(1_800),
    ).expect(400);
    expect(messagesFor(response.body, 'description')).toContain(
      'Description is too long (10,000 characters at most)',
    );
  });

  it('AC-3 keeps up to 10 photos and refuses more', async () => {
    await destination('Ten photos', `<p>Views</p>${PHOTO.repeat(10)}`).expect(201);
    const response = await destination('Eleven photos', `<p>Views</p>${PHOTO.repeat(11)}`).expect(
      400,
    );
    expect(messagesFor(response.body, 'description')).toContain(
      'Description has too many photos (10 at most)',
    );
  });

  it('AC-8 refuses a required field holding only empty markup', async () => {
    const response = await editor
      .post('/api/v1/admin/vehicles')
      .send({ name: 'Prado', type: 'jeep', capacity: 6, description: '<p> <br></p>' })
      .expect(400);
    expect(messagesFor(response.body, 'description')).toContain('Enter the description');
  });

  it('cleans the trip description and the day details, with the day limit', async () => {
    const { body: place } = await destination('Skardu', '<p>Skardu</p>').expect(201);
    const trip = await editor
      .post('/api/v1/admin/trips')
      .send({
        title: 'Skardu 2 days',
        categories: ['families'],
        type: 'scheduled',
        durationDays: 2,
        departureCities: ['Islamabad'],
        description: DIRTY,
        basePrice: 45_000,
        destinationIds: [place.id],
      })
      .expect(201);
    expect(trip.body.description).toBe(CLEAN);

    const patched = await editor
      .patch(`/api/v1/admin/trips/${trip.body.id}`)
      .send({ description: '<h2 class="text-right">Plan</h2><iframe></iframe>' })
      .expect(200);
    expect(patched.body.description).toBe('<h2 class="text-right">Plan</h2>');

    const days = await editor
      .put(`/api/v1/admin/trips/${trip.body.id}/days`)
      .send({
        days: [
          { title: 'Arrive', details: DIRTY },
          { title: 'Lakes', details: '<p>Shangrila</p>' },
        ],
      })
      .expect(200);
    expect(JSON.stringify(days.body)).toContain(CLEAN.replaceAll('"', '\\"'));

    const long = await editor
      .put(`/api/v1/admin/trips/${trip.body.id}/days`)
      .send({
        days: [
          { title: 'Arrive', details: `<p>${'a'.repeat(5_001)}</p>` },
          { title: 'Lakes', details: '<p>Shangrila</p>' },
        ],
      })
      .expect(400);
    expect(messagesFor(long.body, 'days.0.details')).toContain(
      'Details is too long (5,000 characters at most)',
    );
  });

  it('AC-7 converts saved Markdown once; a second run changes nothing', async () => {
    const { body } = await destination('Hunza', '<p>Hunza</p>').expect(201);
    await prisma.destination.update({
      where: { id: body.id },
      data: { description: '## Getting there\n\nTake the **KKH**.' },
    });

    const first = await convertRichText(prisma);
    expect(first.destinations).toBeGreaterThanOrEqual(1);
    const row = await prisma.destination.findUniqueOrThrow({ where: { id: body.id } });
    expect(row.description).toBe('<h2>Getting there</h2><p>Take the <strong>KKH</strong>.</p>');

    expect(await convertRichText(prisma)).toEqual({
      destinations: 0,
      trips: 0,
      vehicles: 0,
      tripDays: 0,
    });
  });

  it('AC-7 gives each table one transaction with room for a slow, distant database', async () => {
    // Bug (December 18th, 2026): on the development database (Neon), the trip days took over Prisma's 5 second
    // default and the table was rolled back. Each table now gets one transaction with a long limit.
    const { body } = await destination('Skardu', '<p>Skardu</p>').expect(201);
    await prisma.destination.update({
      where: { id: body.id },
      data: { description: 'Plain **text**.' },
    });
    const transactions = vi.spyOn(prisma, '$transaction');

    await convertRichText(prisma);

    expect(transactions).toHaveBeenCalledTimes(1);
    const [work, options] = transactions.mock.calls[0] as unknown as [
      unknown,
      { timeout?: number },
    ];
    expect(typeof work).toBe('function');
    expect(options.timeout).toBeGreaterThanOrEqual(10 * 60_000);
    transactions.mockRestore();
  });
});
