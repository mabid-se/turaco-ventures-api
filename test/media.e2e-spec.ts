import request from 'supertest';
import type { AppConfigService } from '../src/config/app-config.service.js';
import { MediaSyncService } from '../src/media/media-sync.service.js';
import { StorageService } from '../src/uploads/storage.service.js';
import {
  createAttraction,
  createDestination,
  createDestinationImage,
  createHotel,
  createHotelImage,
  createLead,
  createTrip,
  createTripDay,
  createTripImage,
  createVehicle,
  createVehicleImage,
} from './factories/public-content.factory.js';
import { FAKE_PUBLIC_URL, FakeObjectStore } from './helpers/fake-object-store.js';
import { startRoleApp } from './helpers/role-app.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

const MEDIA = '/api/v1/admin/media';
const urlOf = (key: string) => `${FAKE_PUBLIC_URL}/${key}`;
type Row = { id: string; url: string; caption: string | null; usedCount: number };

describe('M9-04 gallery (e2e)', () => {
  const store = new FakeObjectStore();
  let started: Awaited<ReturnType<typeof start>>;

  async function start() {
    await store.start();
    const storage = new StorageService({ storage: store.images } as AppConfigService);
    return startRoleApp(
      {
        owner: 'super_admin',
        admin: 'admin',
        operations: 'operations',
        sales: 'sales',
        accounts: 'accounts',
        customer: 'customer',
      },
      [[StorageService, storage]],
    );
  }

  beforeAll(async () => {
    started = await start();
  });
  afterAll(async () => {
    await started?.stop();
    await store.stop();
  });
  beforeEach(async () => {
    const { prisma } = started;
    await prisma.quotation.deleteMany();
    await prisma.lead.deleteMany();
    await prisma.trip.deleteMany();
    await prisma.hotel.deleteMany();
    await prisma.vehicle.deleteMany();
    await prisma.destination.deleteMany();
    await prisma.mediaFile.deleteMany();
    store.files.clear();
    store.refuse.clear();
  });

  const as = (key: keyof typeof started.people) => started.people[key].agent;
  const sync = () => started.app.get(MediaSyncService).sync();

  /** Puts files in the fake Cloudflare, the last one newest, and brings the list up to date. */
  async function addFiles(...keys: string[]): Promise<void> {
    keys.forEach((key, n) => store.put('images', key, key, new Date(Date.UTC(2026, 10, n + 1))));
    await sync();
  }

  async function list(query: object = {}, who: keyof typeof started.people = 'owner') {
    const { body } = await as(who).get(MEDIA).query(query).expect(200);
    return { rows: body.data as Row[], meta: body.meta, keys: keysOf(body.data as Row[]) };
  }
  const keysOf = (rows: Row[]) =>
    rows.map((row) => decodeURIComponent(new URL(row.url).pathname.slice(1)));

  async function idOf(key: string): Promise<string> {
    return (await started.prisma.mediaFile.findUniqueOrThrow({ where: { key } })).id;
  }

  it('AC-1, AC-9 lists every photo and video, newest first, in pages, and never a receipt', async () => {
    await addFiles(
      'trip/2025/old.jpg',
      'expense/2026/receipt.jpg',
      'by hand.png',
      'notes.pdf',
      'gallery/2026/clip.mp4',
    );
    const first = await list({ pageSize: 2 });
    expect(first.keys).toEqual(['gallery/2026/clip.mp4', 'by hand.png']);
    expect(first.meta).toEqual({ page: 1, pageSize: 2, total: 3 });
    expect((await list({ pageSize: 2, page: 2 })).keys).toEqual(['trip/2025/old.jpg']);
    expect(first.rows[0]).toEqual({
      id: expect.any(String),
      url: urlOf('gallery/2026/clip.mp4'),
      type: 'video',
      sizeBytes: 'gallery/2026/clip.mp4'.length,
      caption: null,
      uploadedAt: '2026-11-05T00:00:00.000Z',
      uploadedBy: null,
      hidden: false,
      usedCount: 0,
    });
    expect(
      await started.prisma.mediaFile.count({ where: { key: { startsWith: 'expense/' } } }),
    ).toBe(0);
  });

  it('AC-1 follows Cloudflare: gone files leave, returned files are back with their caption', async () => {
    await addFiles('trip/2026/a.jpg', 'trip/2026/b.jpg');
    await as('operations')
      .patch(`${MEDIA}/${await idOf('trip/2026/a.jpg')}`)
      .send({ caption: 'Sunrise' })
      .expect(200);
    store.files.delete('images/trip/2026/a.jpg');
    await sync();
    expect((await list()).keys).toEqual(['trip/2026/b.jpg']);
    await as('owner')
      .get(`${MEDIA}/${await idOf('trip/2026/a.jpg')}`)
      .expect(404);
    store.put('images', 'trip/2026/a.jpg', 'a', new Date(Date.UTC(2026, 9, 1)));
    await sync();
    expect((await list({ search: 'sunrise' })).keys).toEqual(['trip/2026/a.jpg']);
  });

  it('AC-1 shows the last known list when Cloudflare does not answer', async () => {
    await addFiles('trip/2026/a.jpg');
    store.refuse.add('GET images');
    await expect(sync()).rejects.toThrow();
    const later = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 3_600_000);
    try {
      await started.app.get(MediaSyncService).refresh();
    } finally {
      later.mockRestore();
    }
    expect((await list()).keys).toEqual(['trip/2026/a.jpg']);
  });

  it('AC-2 searches captions and page names, and filters', async () => {
    const { prisma } = started;
    await addFiles('trip/2026/a.jpg', 'trip/2026/b.jpg', 'gallery/2026/c.mp4');
    const hunza = await createDestination(prisma, { name: 'Hunza Valley' });
    await createDestinationImage(prisma, hunza.id, urlOf('trip/2026/a.jpg'));
    await as('operations')
      .patch(`${MEDIA}/${await idOf('trip/2026/b.jpg')}`)
      .send({ caption: ' Tea in 100% Skardu ' })
      .expect(200);

    expect((await list({ search: 'hunza' })).keys).toEqual(['trip/2026/a.jpg']);
    expect((await list({ search: 'SKARDU' })).keys).toEqual(['trip/2026/b.jpg']);
    expect((await list({ search: '100%' })).keys).toEqual(['trip/2026/b.jpg']);
    expect((await list({ search: 'nothing' })).keys).toEqual([]);
    expect((await list({ type: 'video' })).keys).toEqual(['gallery/2026/c.mp4']);
    expect((await list({ type: 'photo', used: 'false' })).keys).toEqual(['trip/2026/b.jpg']);
    const used = await list({ used: 'true' });
    expect(used.keys).toEqual(['trip/2026/a.jpg']);
    expect(used.rows[0]?.usedCount).toBe(1);
    await as('owner').get(MEDIA).query({ type: 'gif' }).expect(400);
    await as('owner').get(MEDIA).query({ used: 'maybe' }).expect(400);
  });

  async function upload(contentType: string, body: string) {
    const link = await as('operations')
      .post(`${MEDIA}/upload`)
      .send({ contentType, sizeBytes: body.length })
      .expect(201);
    const sent = await fetch(link.body.uploadUrl as string, {
      method: 'PUT',
      body,
      headers: { 'content-type': contentType },
    });
    expect(sent.status).toBe(200);
    return link.body as { uploadUrl: string; fileUrl: string };
  }

  it('AC-3 uploads a photo or a video, which is listed at once', async () => {
    const video = await upload('video/mp4', 'a short film');
    expect(video.fileUrl).toMatch(/\/gallery\/\d{4}\/[0-9a-f-]{36}\.mp4$/);
    expect(new URL(video.uploadUrl).searchParams.get('X-Amz-Expires')).toBe('1800');
    const saved = await as('operations')
      .post(MEDIA)
      .send({ url: video.fileUrl, caption: 'Drone over Naran' })
      .expect(201);
    expect(saved.body).toMatchObject({
      type: 'video',
      url: video.fileUrl,
      sizeBytes: 12,
      caption: 'Drone over Naran',
      uploadedBy: { id: started.people.operations.id, name: 'operations test user' },
    });
    expect((await list()).keys).toHaveLength(1);

    // A refresh, or sending it twice, adds nothing and keeps the caption.
    await sync();
    await as('operations').post(MEDIA).send({ url: video.fileUrl }).expect(201);
    expect((await list({ search: 'drone' })).meta.total).toBe(1);

    const cleared = await as('operations')
      .patch(`${MEDIA}/${saved.body.id}`)
      .send({ caption: '' })
      .expect(200);
    expect(cleared.body.caption).toBeNull();
  });

  it('AC-3 refuses other types, larger files, and an address that was not uploaded', async () => {
    const MB = 1024 * 1024;
    for (const body of [
      { contentType: 'image/gif', sizeBytes: 10 },
      { contentType: 'video/webm', sizeBytes: 10 },
      { contentType: 'image/jpeg', sizeBytes: 5 * MB + 1 },
      { contentType: 'video/mp4', sizeBytes: 50 * MB + 1 },
      { contentType: 'video/mp4', sizeBytes: 0 },
    ]) {
      await as('operations').post(`${MEDIA}/upload`).send(body).expect(400);
    }
    await as('operations')
      .post(`${MEDIA}/upload`)
      .send({ contentType: 'video/mp4', sizeBytes: 50 * MB })
      .expect(201);

    store.put('images', 'expense/2026/7b0c1c3e-3f7a-4d8e-9a51-2f4b6c8d0e12.jpg', 'x');
    for (const url of [
      urlOf('gallery/2026/7b0c1c3e-3f7a-4d8e-9a51-2f4b6c8d0e12.jpg'),
      urlOf('expense/2026/7b0c1c3e-3f7a-4d8e-9a51-2f4b6c8d0e12.jpg'),
      'https://evil.example.com/gallery/2026/7b0c1c3e-3f7a-4d8e-9a51-2f4b6c8d0e12.jpg',
    ]) {
      const { body } = await as('operations').post(MEDIA).send({ url }).expect(400);
      expect(body.errors).toEqual([{ field: 'url', message: 'Upload the file first' }]);
    }
  });

  it('AC-4 names every page that uses a file', async () => {
    const { prisma } = started;
    await addFiles('trip/2026/a.jpg', 'trip/2026/ab.jpg');
    const url = urlOf('trip/2026/a.jpg');
    const html = `<p>Look</p><img src="${url}" alt="">`;
    const place = await createDestination(prisma, { name: 'A place', slug: 'a-place' });
    await createAttraction(prisma, place.id, { imageUrl: url });
    await createDestination(prisma, { name: 'B text', slug: 'b-text', description: html });
    const hotel = await createHotel(prisma, place.id, { name: 'C hotel', slug: 'c-hotel' });
    await createHotelImage(prisma, hotel.id, url);
    const trip = await createTrip(prisma, {
      title: 'D trip',
      slug: 'd-trip',
      deletedAt: new Date(),
    });
    await createTripImage(prisma, trip.id, url);
    const dayTrip = await createTrip(prisma, { title: 'E day trip', slug: 'e-day-trip' });
    await createTripDay(prisma, dayTrip.id, { details: html });
    const car = await createVehicle(prisma, { name: 'F car', description: html });
    await createVehicleImage(prisma, car.id, url);
    const lead = await createLead(prisma);
    await prisma.quotation.create({
      data: {
        number: 'QT-0001-0001',
        leadId: lead.id,
        createdById: started.people.owner.id,
        type: 'custom',
        validUntil: new Date('2099-01-01'),
        subtotal: 0,
        total: 0,
        days: { create: { dayNumber: 1, title: 'Day', details: html } },
      },
    });
    // Taken off a page: no longer counts.
    const other = await createDestination(prisma, { name: 'Z other' });
    const taken = await createDestinationImage(prisma, other.id, url);
    await prisma.destinationImage.update({
      where: { id: taken.id },
      data: { deletedAt: new Date() },
    });

    const id = await idOf('trip/2026/a.jpg');
    const { body } = await as('operations').get(`${MEDIA}/${id}`).expect(200);
    expect(body.usedCount).toBe(7);
    expect(body.uses).toEqual([
      {
        kind: 'destination',
        name: 'A place',
        path: '/admin/destinations/a-place',
        isArchived: false,
      },
      {
        kind: 'destination',
        name: 'B text',
        path: '/admin/destinations/b-text',
        isArchived: false,
      },
      { kind: 'hotel', name: 'C hotel', path: '/admin/hotels/c-hotel', isArchived: false },
      { kind: 'trip', name: 'D trip', path: '/admin/trips/d-trip', isArchived: true },
      { kind: 'trip', name: 'E day trip', path: '/admin/trips/e-day-trip', isArchived: false },
      { kind: 'vehicle', name: 'F car', path: `/admin/vehicles/${car.slug}`, isArchived: false },
      {
        kind: 'quotation',
        name: 'QT-0001-0001',
        path: '/admin/quotations/QT-0001-0001',
        isArchived: false,
      },
    ]);
    const similar = await as('owner')
      .get(`${MEDIA}/${await idOf('trip/2026/ab.jpg')}`)
      .expect(200);
    expect(similar.body.uses).toEqual([]);
  });

  it('AC-5, AC-10 a listed photo goes on another page; a video is refused', async () => {
    const { prisma } = started;
    await addFiles('hotel/2026/a.jpg', 'gallery/2026/v.mp4');
    const trip = await createTrip(prisma);
    const put = (key: string) =>
      as('operations')
        .put(`/api/v1/admin/trips/${trip.id}/images`)
        .send({ images: [{ url: urlOf(key) }] });
    await put('hotel/2026/a.jpg').expect(200);
    expect((await list({ used: 'true' })).keys).toEqual(['hotel/2026/a.jpg']);
    const { body } = await put('gallery/2026/v.mp4').expect(400);
    expect(body.errors).toEqual([
      { field: 'images.0.url', message: 'Choose a photo, not a video' },
    ]);
    const place = await createDestination(prisma);
    const attraction = await as('operations')
      .put(`/api/v1/admin/destinations/${place.id}/attractions`)
      .send({
        attractions: [{ name: 'Fort', description: 'Old', imageUrl: urlOf('gallery/2026/v.mp4') }],
      })
      .expect(400);
    expect(attraction.body.errors).toEqual([
      { field: 'attractions.0.imageUrl', message: 'Choose a photo, not a video' },
    ]);
  });

  it('AC-6 admins hide and show a file; the page that uses it does not change', async () => {
    const { prisma } = started;
    await addFiles('trip/2026/a.jpg');
    const trip = await createTrip(prisma, { slug: 'hidden-photo' });
    await createTripImage(prisma, trip.id, urlOf('trip/2026/a.jpg'));
    const file = `${MEDIA}/${await idOf('trip/2026/a.jpg')}`;

    expect((await as('admin').post(`${file}/hide`).expect(200)).body.hidden).toBe(true);
    await as('admin').post(`${file}/hide`).expect(200);
    expect((await list({}, 'operations')).keys).toEqual([]);
    await as('operations').get(file).expect(404);
    await as('operations').patch(file).send({ caption: 'x' }).expect(404);
    await as('operations').get(MEDIA).query({ hidden: 'true' }).expect(403);
    expect((await list({}, 'admin')).keys).toEqual([]);
    expect((await list({ hidden: 'true' }, 'admin')).keys).toEqual(['trip/2026/a.jpg']);
    const page = await request(started.app.getHttpServer())
      .get('/api/v1/public/trips/hidden-photo')
      .expect(200);
    expect(JSON.stringify(page.body)).toContain(urlOf('trip/2026/a.jpg'));

    expect((await as('owner').post(`${file}/show`).expect(200)).body.hidden).toBe(false);
    expect((await list({}, 'operations')).keys).toEqual(['trip/2026/a.jpg']);
    const entries = await prisma.auditLog.findMany({
      where: { entity: 'media_file' },
      orderBy: { createdAt: 'asc' },
    });
    expect(entries.map(({ action, summary, actorId }) => [action, summary, actorId])).toEqual([
      ['hidden', 'Photo trip/2026/a.jpg hidden', started.people.admin.id],
      ['shown', 'Photo trip/2026/a.jpg shown', started.people.owner.id],
    ]);
  });

  it('only the allowed roles get in', async () => {
    await addFiles('trip/2026/a.jpg');
    const file = `${MEDIA}/${await idOf('trip/2026/a.jpg')}`;
    for (const who of ['sales', 'accounts', 'customer'] as const) {
      await as(who).get(MEDIA).expect(403);
      await as(who).post(`${MEDIA}/upload`).send({}).expect(403);
    }
    await request(started.app.getHttpServer()).get(MEDIA).expect(401);
    await as('operations').post(`${file}/hide`).expect(403);
    await as('operations').delete(file).expect(403);
    await as('admin').delete(file).expect(403);
  });
});
