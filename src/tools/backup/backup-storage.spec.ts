import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  DeleteObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { BackupStore } from './backup-storage.js';

/**
 * R2 is an external service, so its calls are intercepted: these tests check
 * what the store asks R2 to do, offline, with fake settings.
 */
const SETTINGS = {
  endpoint: 'https://account-id.r2.cloudflarestorage.com',
  bucket: 'turaco-backups',
  accessKeyId: 'test-access-key-id',
  secretAccessKey: 'test-secret-access-key',
};

describe('BackupStore (M7-02)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uploads a dump under its own name into the backup bucket', async () => {
    const send = vi.spyOn(S3Client.prototype, 'send').mockResolvedValue({} as never);
    const dir = mkdtempSync(join(tmpdir(), 'backup-'));
    const file = join(dir, 'turaco-prod-2026-12-07T2100Z.dump');
    writeFileSync(file, 'dump bytes');

    const key = await new BackupStore(SETTINGS).upload(file);

    expect(key).toBe('turaco-prod-2026-12-07T2100Z.dump');
    const command = send.mock.calls[0]?.[0] as PutObjectCommand;
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect(command.input).toMatchObject({ Bucket: 'turaco-backups', Key: key, ContentLength: 10 });
  });

  it('lists every file across pages', async () => {
    const send = vi
      .spyOn(S3Client.prototype, 'send')
      .mockResolvedValueOnce({
        Contents: [{ Key: 'a.dump' }],
        IsTruncated: true,
        NextContinuationToken: 'next',
      } as never)
      .mockResolvedValueOnce({ Contents: [{ Key: 'b.dump' }], IsTruncated: false } as never);

    expect(await new BackupStore(SETTINGS).list()).toEqual(['a.dump', 'b.dump']);
    const second = send.mock.calls[1]?.[0] as ListObjectsV2Command;
    expect(second.input).toMatchObject({ Bucket: 'turaco-backups', ContinuationToken: 'next' });
  });

  it('deletes one named file', async () => {
    const send = vi.spyOn(S3Client.prototype, 'send').mockResolvedValue({} as never);

    await new BackupStore(SETTINGS).remove('old.dump');

    const command = send.mock.calls[0]?.[0] as DeleteObjectCommand;
    expect(command).toBeInstanceOf(DeleteObjectCommand);
    expect(command.input).toEqual({ Bucket: 'turaco-backups', Key: 'old.dump' });
  });
});
