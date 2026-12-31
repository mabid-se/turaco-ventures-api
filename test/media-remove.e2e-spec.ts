import type { AppConfigService } from '../src/config/app-config.service.js';
import { MediaSyncService } from '../src/media/media-sync.service.js';
import { StorageService } from '../src/uploads/storage.service.js';
import {
  createHotel,
  createHotelImage,
  createDestination,
} from './factories/public-content.factory.js';
import { FAKE_PUBLIC_URL, FakeObjectStore } from './helpers/fake-object-store.js';
import { startRoleApp } from './helpers/role-app.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

const MEDIA = '/api/v1/admin/media';
const KEY = 'gallery/2026/a.jpg';

describe('M9-04 removing a file for good (e2e)', () => {
  const store = new FakeObjectStore();
  let storage: StorageService;
  let started: Awaited<ReturnType<typeof start>>;

  async function start() {
    await store.start();
    storage = new StorageService({ storage: store.images } as AppConfigService);
    return startRoleApp({ owner: 'super_admin' }, [[StorageService, storage]]);
  }

  beforeAll(async () => {
    started = await start();
  });
  afterAll(async () => {
    await started?.stop();
    await store.stop();
  });
  afterEach(() => vi.restoreAllMocks());

  const owner = () => started.people.owner.agent;
  const sync = () => started.app.get(MediaSyncService).sync();
  const audits = () => started.prisma.auditLog.findMany({ where: { action: 'removed' } });

  /** One listed file and its address in the API. */
  async function addFile(key: string): Promise<string> {
    store.put('images', key, 'photo');
    await sync();
    const row = await started.prisma.mediaFile.findUniqueOrThrow({ where: { key } });
    return `${MEDIA}/${row.id}`;
  }

  it('AC-8 a file in use stays, also when the page is archived', async () => {
    const { prisma } = started;
    const file = await addFile(KEY);
    const place = await createDestination(prisma);
    const hotel = await createHotel(prisma, place.id, { name: 'Pine Park', deletedAt: new Date() });
    const image = await createHotelImage(prisma, hotel.id, `${FAKE_PUBLIC_URL}/${KEY}`);
    const { body } = await owner().delete(file).expect(409);
    expect(body.message).toBe('This file is used on: Pine Park (archived)');
    expect(store.has('images', KEY)).toBe(true);
    await prisma.hotelImage.update({ where: { id: image.id }, data: { deletedAt: new Date() } });
  });

  it('AC-7 nothing changes when Cloudflare refuses', async () => {
    const file = await addFile(KEY);
    store.refuse.add('DELETE images/');
    const { body } = await owner().delete(file).expect(503);
    expect(body.message).toBe('The file was not removed. Try again later');
    store.refuse.clear();
    await owner().get(file).expect(200);
    expect(await audits()).toEqual([]);
  });

  it('AC-7 removes an unused file from Cloudflare and the gallery, once', async () => {
    const { prisma, people } = started;
    const file = await addFile(KEY);
    const answers = await Promise.all([owner().delete(file), owner().delete(file)]);
    expect(answers.map(({ status }) => status).sort()).toEqual([204, 404]);
    expect(store.has('images', KEY)).toBe(false);
    await owner().get(file).expect(404);
    await owner().delete(file).expect(404);
    const row = await prisma.mediaFile.findUniqueOrThrow({ where: { key: KEY } });
    expect(row.removedAt).not.toBeNull();
    const entries = await audits();
    expect(entries.map(({ summary, actorId }) => [summary, actorId])).toEqual([
      [`Photo ${KEY} removed`, people.owner.id],
    ]);
    await sync();
    expect((await owner().get(MEDIA).expect(200)).body.data).toEqual([]);
  });

  it('503 without storage; the list still opens', async () => {
    const file = await addFile('gallery/2026/b.jpg');
    vi.spyOn(storage, 'isConfigured').mockReturnValue(false);
    await owner().delete(file).expect(503);
    await owner()
      .post(`${MEDIA}/upload`)
      .send({ contentType: 'image/png', sizeBytes: 5 })
      .expect(503);
    await owner().get(MEDIA).expect(200);
    expect(store.has('images', 'gallery/2026/b.jpg')).toBe(true);
  });
});
