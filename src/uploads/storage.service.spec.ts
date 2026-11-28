import type { AppConfigService } from '../config/app-config.service.js';
import { StorageService, type StorageSettings } from './storage.service.js';

/**
 * Signing a link is pure maths on the settings below: no request reaches any
 * storage, so these fake values are safe and the test runs offline.
 */
const SETTINGS: StorageSettings = {
  endpoint: 'https://account-id.r2.cloudflarestorage.com',
  region: 'auto',
  bucket: 'turaco-images',
  accessKeyId: 'test-access-key-id',
  secretAccessKey: 'test-secret-access-key',
  publicUrl: 'https://images.example.com',
};

function serviceWith(settings: StorageSettings | undefined): StorageService {
  return new StorageService({ storage: settings } as AppConfigService);
}

describe('StorageService (M3-07)', () => {
  it('signs size and type, expires in 5 minutes (AC-3, AC-4)', async () => {
    const link = await serviceWith(SETTINGS).presignPut({
      key: 'trip/2026/abc.jpg',
      contentType: 'image/jpeg',
      sizeBytes: 812_000,
      expiresInSeconds: 300,
    });
    const url = new URL(link);

    expect(url.origin).toBe('https://account-id.r2.cloudflarestorage.com');
    expect(url.pathname).toBe('/turaco-images/trip/2026/abc.jpg');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
    const signed = url.searchParams.get('X-Amz-SignedHeaders')?.split(';') ?? [];
    expect(signed).toEqual(expect.arrayContaining(['content-length', 'content-type', 'host']));
    // No checksum header the browser would have to send (R2 refuses a mismatch).
    expect(link).not.toContain('x-amz-checksum');
    expect(link).not.toContain('test-secret-access-key');
  });

  it('reports whether storage is set up', () => {
    expect(serviceWith(SETTINGS).isConfigured()).toBe(true);
    expect(serviceWith(undefined).isConfigured()).toBe(false);
  });

  it('gives the public address of the bucket', () => {
    expect(serviceWith(SETTINGS).publicUrl).toBe('https://images.example.com');
    expect(serviceWith(undefined).publicUrl).toBeUndefined();
  });

  it('refuses to sign when storage is not set up', async () => {
    await expect(
      serviceWith(undefined).presignPut({
        key: 'trip/2026/abc.jpg',
        contentType: 'image/jpeg',
        sizeBytes: 1,
        expiresInSeconds: 300,
      }),
    ).rejects.toThrow('Storage is not set up');
  });
});
