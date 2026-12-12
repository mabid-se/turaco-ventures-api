import { Logger } from '@nestjs/common';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { downloadGeoip } from './download-geoip.js';

const NOW = new Date('2026-12-01T02:00:00Z');
const MAP_BYTES = Buffer.from('pretend mmdb file');

describe('downloadGeoip (M7-08 AC-9, Q2 A)', () => {
  const fetchMock = vi.fn<typeof fetch>();
  let folder: string;
  let warnings: string[];

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'geoip-'));
    fetchMock.mockReset();
    warnings = [];
    vi.spyOn(Logger.prototype, 'warn').mockImplementation((message: unknown) => {
      warnings.push(String(message));
    });
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await rm(folder, { recursive: true, force: true });
  });

  it("saves this month's file, unpacked", async () => {
    fetchMock.mockResolvedValueOnce(new Response(gzipSync(MAP_BYTES), { status: 200 }));
    const target = join(folder, 'data', 'geoip', 'dbip-city-lite.mmdb');

    const result = await downloadGeoip({ target, now: NOW, fetchFn: fetchMock });

    expect(result).toEqual({ ok: true, file: 'dbip-city-lite-2026-12.mmdb.gz' });
    expect(await readFile(target)).toEqual(MAP_BYTES);
  });

  it("falls back to last month's file when this month's is not out yet", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('Not found', { status: 404 }))
      .mockResolvedValueOnce(new Response(gzipSync(MAP_BYTES), { status: 200 }));
    const target = join(folder, 'dbip-city-lite.mmdb');

    const result = await downloadGeoip({ target, now: NOW, fetchFn: fetchMock });

    expect(result).toEqual({ ok: true, file: 'dbip-city-lite-2026-11.mmdb.gz' });
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      'https://download.db-ip.com/free/dbip-city-lite-2026-12.mmdb.gz',
      'https://download.db-ip.com/free/dbip-city-lite-2026-11.mmdb.gz',
    ]);
    expect(await readFile(target)).toEqual(MAP_BYTES);
  });

  it('never throws when both downloads fail, so the deploy goes on (Q2 A)', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('Not found', { status: 404 }))
      .mockRejectedValueOnce(new TypeError('fetch failed'));
    const target = join(folder, 'dbip-city-lite.mmdb');

    const result = await downloadGeoip({ target, now: NOW, fetchFn: fetchMock });

    expect(result).toEqual({ ok: false });
    expect(warnings).toEqual([
      'DB-IP download failed: visits will be saved without a location until the next deploy',
    ]);
    await expect(readFile(target)).rejects.toThrow(/ENOENT/);
  });

  it('keeps no half-written file when the download is not a valid gzip', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('<html>oops</html>', { status: 200 }))
      .mockResolvedValueOnce(new Response('<html>oops</html>', { status: 200 }));
    const target = join(folder, 'dbip-city-lite.mmdb');

    const result = await downloadGeoip({ target, now: NOW, fetchFn: fetchMock });

    expect(result).toEqual({ ok: false });
    await expect(readFile(target)).rejects.toThrow(/ENOENT/);
  });
});
