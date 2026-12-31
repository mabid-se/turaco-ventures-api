import { Injectable, NotFoundException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { hasPermission } from '../auth/permissions.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { BucketFile } from '../uploads/bucket-client.js';
import { StorageService } from '../uploads/storage.service.js';
import { galleryKeyOf } from '../uploads/uploads.logic.js';
import type { MediaFileDto } from './dto/media-response.dto.js';
import { MediaUsesService } from './media-uses.service.js';
import { fileUrlOf, MEDIA_NOT_FOUND_MESSAGE, type PageUse } from './media.logic.js';

export const MEDIA_SELECT = {
  id: true,
  key: true,
  type: true,
  sizeBytes: true,
  caption: true,
  uploadedAt: true,
  hiddenAt: true,
  uploadedBy: { select: { id: true, name: true } },
} as const satisfies Prisma.MediaFileSelect;
export type MediaRow = Prisma.MediaFileGetPayload<{ select: typeof MEDIA_SELECT }>;

/** Files that are really in the gallery. */
export const LIVE_MEDIA = { missingAt: null, removedAt: null } as const;

/** M9-04: one gallery file, as the other gallery services read and answer it. */
@Injectable()
export class MediaFilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly uses: MediaUsesService,
  ) {}

  index(): Promise<Map<string, PageUse[]>> {
    return this.uses.index();
  }

  /** A hidden file does not exist for people who may not hide files. */
  async load(id: string, actor: SessionUser): Promise<MediaRow> {
    const hiddenAt = hasPermission(actor.role, 'media:hide') ? undefined : null;
    const row = await this.prisma.mediaFile.findFirst({
      where: { id, ...LIVE_MEDIA, hiddenAt },
      select: MEDIA_SELECT,
    });
    if (row === null) throw new NotFoundException(MEDIA_NOT_FOUND_MESSAGE);
    return row;
  }

  /** The file behind a gallery upload link, or `undefined` when it was not uploaded. */
  async findUpload(url: string): Promise<BucketFile | undefined> {
    const key = galleryKeyOf(this.storage.publicUrl ?? '', url);
    return key === null ? undefined : this.storage.files.find(key);
  }

  toFile(row: MediaRow, index: Map<string, PageUse[]>): MediaFileDto {
    return {
      id: row.id,
      url: fileUrlOf(this.storage.publicUrl ?? '', row.key),
      type: row.type,
      sizeBytes: row.sizeBytes,
      caption: row.caption,
      uploadedAt: row.uploadedAt.toISOString(),
      uploadedBy: row.uploadedBy,
      hidden: row.hiddenAt !== null,
      usedCount: index.get(row.key)?.length ?? 0,
    };
  }
}
