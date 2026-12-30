import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FakeBucket, MADE_UP_STAMP } from '../../test/helpers/fake-bucket.js';
import type { AppConfigService } from '../config/app-config.service.js';
import { PrivateStorageService } from './private-storage.service.js';

const KEY = 'stamp.svg';
const LIMITS = { timeoutMs: 300, maxBytes: 10_000 };

describe('PrivateStorageService (M9-11)', () => {
  const bucket = new FakeBucket();
  let storage: PrivateStorageService;

  beforeAll(async () => {
    await bucket.start();
    storage = new PrivateStorageService({ privateStorage: bucket.settings } as AppConfigService);
  });
  afterAll(() => bucket.stop());
  beforeEach(() => {
    bucket.mode = 'file';
    bucket.body = MADE_UP_STAMP;
  });

  it('reads a file with its own key', async () => {
    expect(await storage.read(KEY, LIMITS)).toEqual(MADE_UP_STAMP);
    expect(bucket.requests.at(-1)).toBe('GET /turaco-private/stamp.svg');
  });

  it('gives up on a missing, refused or too large file', async () => {
    for (const [mode, name] of [
      ['missing', 'NoSuchKey'],
      ['refused', 'AccessDenied'],
    ] as const) {
      bucket.mode = mode;
      await expect(storage.read(KEY, LIMITS)).rejects.toMatchObject({ name });
    }
    bucket.mode = 'file';
    bucket.body = Buffer.alloc(10_001);
    await expect(storage.read(KEY, LIMITS)).rejects.toThrow('too large');
  });

  it('gives up in time when storage never answers, or stops half way', async () => {
    for (const mode of ['silent', 'stalled'] as const) {
      bucket.mode = mode;
      const start = Date.now();
      await expect(storage.read(KEY, LIMITS)).rejects.toMatchObject({
        name: expect.stringMatching(/Abort|Timeout/),
      });
      expect(Date.now() - start).toBeLessThan(2_000);
    }
  });

  it('knows whether a file exists, and never calls a failure "missing"', async () => {
    expect(await storage.exists(KEY, LIMITS.timeoutMs)).toBe(true);
    bucket.mode = 'missing';
    expect(await storage.exists(KEY, LIMITS.timeoutMs)).toBe(false);
    for (const mode of ['refused', 'silent'] as const) {
      bucket.mode = mode;
      await expect(storage.exists(KEY, LIMITS.timeoutMs)).rejects.toBeInstanceOf(Error);
    }
  });

  it('signs a link that works for the asked time and hides the secret key', async () => {
    const link = await storage.presignGet(KEY, 300);
    const url = new URL(link);
    expect(url.pathname).toBe('/turaco-private/stamp.svg');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
    expect(link).not.toContain('test-private-secret-key');
  });

  it('says when it is not set up', async () => {
    const unset = new PrivateStorageService({ privateStorage: undefined } as AppConfigService);
    expect(storage.isConfigured()).toBe(true);
    expect(unset.isConfigured()).toBe(false);
    await expect(unset.read(KEY, LIMITS)).rejects.toThrow('Private storage is not set up');
  });
});
