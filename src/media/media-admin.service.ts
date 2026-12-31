import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { AuditAction } from '../audit/audit.logic.js';
import { AuditService } from '../audit/audit.service.js';
import type { SessionUser } from '../auth/auth.types.js';
import { ShownUnavailableException } from '../common/errors/shown-unavailable.exception.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../uploads/storage.service.js';
import type { MediaFileDto } from './dto/media-response.dto.js';
import { LIVE_MEDIA, MediaFilesService, type MediaRow } from './media-files.service.js';
import { inUseMessage, MEDIA_NOT_FOUND_MESSAGE, NOT_REMOVED_MESSAGE } from './media.logic.js';

/** Removing waits for Cloudflare inside the transaction (up to 10 seconds). */
const REMOVE_TIMEOUT_MS = 20_000;

/** M9-04: hiding files, and removing them for good. Both are in the audit log. */
@Injectable()
export class MediaAdminService {
  private readonly logger = new Logger(MediaAdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly files: MediaFilesService,
    private readonly audit: AuditService,
  ) {}

  /** AC-6: only the gallery changes; pages that use the file still show it. */
  async setHidden(id: string, isHidden: boolean, actor: SessionUser): Promise<MediaFileDto> {
    const row = await this.files.load(id, actor);
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.mediaFile.updateMany({
        where: { id, ...LIVE_MEDIA, hiddenAt: isHidden ? null : { not: null } },
        data: { hiddenAt: isHidden ? new Date() : null },
      });
      if (count === 0) return;
      await this.record(tx, row, isHidden ? 'hidden' : 'shown', actor);
    });
    this.logger.log(`Gallery file ${isHidden ? 'hidden' : 'shown'} id=${id} by=${actor.id}`);
    return this.files.toFile(await this.files.load(id, actor), await this.files.index());
  }

  /**
   * AC-7, AC-8. The row and the audit entry are saved only when Cloudflare has
   * deleted the file, so a failure changes nothing.
   */
  async remove(id: string, actor: SessionUser): Promise<void> {
    const row = await this.files.load(id, actor);
    const uses = (await this.files.index()).get(row.key) ?? [];
    if (uses.length > 0) throw new ConflictException(inUseMessage(uses));
    if (!this.storage.isConfigured()) throw new ShownUnavailableException(NOT_REMOVED_MESSAGE);
    await this.prisma.$transaction(
      async (tx) => {
        const { count } = await tx.mediaFile.updateMany({
          where: { id, ...LIVE_MEDIA },
          data: { removedAt: new Date() },
        });
        if (count === 0) throw new NotFoundException(MEDIA_NOT_FOUND_MESSAGE);
        await this.record(tx, row, 'removed', actor);
        await this.removeFromStorage(row);
      },
      { timeout: REMOVE_TIMEOUT_MS, maxWait: REMOVE_TIMEOUT_MS },
    );
    this.logger.log(`Gallery file removed id=${id} by=${actor.id}`);
  }

  private async removeFromStorage(row: MediaRow): Promise<void> {
    try {
      await this.storage.files.remove(row.key);
    } catch (error) {
      const reason = error instanceof Error ? error.name : 'unknown';
      this.logger.error(`Gallery file not removed id=${row.id}: ${reason}`);
      throw new ShownUnavailableException(NOT_REMOVED_MESSAGE);
    }
  }

  private record(
    tx: Prisma.TransactionClient,
    row: MediaRow,
    action: Extract<AuditAction, 'hidden' | 'shown' | 'removed'>,
    actor: SessionUser,
  ): Promise<void> {
    const isRemoved = action === 'removed';
    const wasHidden = isRemoved ? row.hiddenAt !== null : action === 'shown';
    return this.audit.record(tx, {
      entity: 'media_file',
      entityId: row.id,
      actorId: actor.id,
      action,
      subject: `${row.type === 'video' ? 'Video' : 'Photo'} ${row.key}`,
      before: { file: row.key, hidden: wasHidden },
      after: isRemoved ? null : { file: row.key, hidden: !wasHidden },
    });
  }
}
