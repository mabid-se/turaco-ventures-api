import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { BucketFile } from '../uploads/bucket-client.js';
import { StorageService } from '../uploads/storage.service.js';
import { mediaTypeOf } from './media.logic.js';

/** The gallery asks Cloudflare at most this often. */
const REFRESH_MS = 60_000;

/** M9-04 AC-1: keeps the list of files the same as the photo bucket. */
@Injectable()
export class MediaSyncService {
  private readonly logger = new Logger(MediaSyncService.name);
  private lastStart = 0;
  private running: Promise<void> | undefined;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  /** Never fails: when Cloudflare does not answer, the last known list is shown. */
  async refresh(): Promise<void> {
    if (!this.storage.isConfigured()) return;
    if (this.running === undefined) {
      if (Date.now() - this.lastStart < REFRESH_MS) return;
      this.lastStart = Date.now();
      this.running = this.sync().finally(() => {
        this.running = undefined;
      });
    }
    try {
      // People who open the gallery at the same moment wait for one comparison.
      await this.running;
    } catch (error) {
      const reason = error instanceof Error ? error.name : 'unknown';
      this.logger.warn(`Gallery not compared with storage: ${reason}`);
    }
  }

  async sync(): Promise<void> {
    const startedAt = new Date();
    const files = (await this.storage.files.list()).filter(({ key }) => mediaTypeOf(key) !== null);
    const known = await this.prisma.mediaFile.findMany({
      select: { key: true, sizeBytes: true, missingAt: true, removedAt: true },
    });
    const rows = new Map(known.map((row) => [row.key, row]));

    await this.prisma.mediaFile.createMany({
      data: files
        .filter(({ key }) => !rows.has(key))
        .map((file) => ({ ...file, type: mediaTypeOf(file.key) ?? 'photo' })),
      // Someone may save an upload at this very moment.
      skipDuplicates: true,
    });
    for (const file of files) {
      const row = rows.get(file.key);
      if (row !== undefined && isStale(row, file)) await this.bringBack(file);
    }
    const present = new Set(files.map(({ key }) => key));
    await this.prisma.mediaFile.updateMany({
      where: {
        key: { in: known.filter(({ key }) => !present.has(key)).map(({ key }) => key) },
        missingAt: null,
        createdAt: { lt: startedAt },
      },
      data: { missingAt: startedAt },
    });
  }

  private async bringBack({ key, sizeBytes, uploadedAt }: BucketFile): Promise<void> {
    await this.prisma.mediaFile.update({
      where: { key },
      data: { sizeBytes, uploadedAt, missingAt: null, removedAt: null },
    });
  }
}

type KnownFile = { sizeBytes: number; missingAt: Date | null; removedAt: Date | null };

/** The file is back, or another file was put under its name by hand. */
function isStale(row: KnownFile, file: BucketFile): boolean {
  // A file that is just being removed may still be in the list we read before.
  if (row.removedAt !== null) return file.uploadedAt > row.removedAt;
  return row.missingAt !== null || row.sizeBytes !== file.sizeBytes;
}
