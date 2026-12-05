import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { SessionUser } from '../auth/auth.types.js';
import type { PresignUploadResponseDto } from './dto/presign-upload-response.dto.js';
import { StorageService } from './storage.service.js';
import {
  buildFileUrl,
  buildUploadKey,
  isUploadedFileUrl,
  UPLOAD_LINK_SECONDS,
  uploadExpiresAt,
  type UploadContentType,
  type UploadFolder,
} from './uploads.logic.js';

/** What a caller asks a link for: the folder, the file type and the exact size. */
export type PresignRequest = {
  purpose: UploadFolder;
  contentType: UploadContentType;
  sizeBytes: number;
};

@Injectable()
export class UploadsService {
  private readonly logger = new Logger(UploadsService.name);

  constructor(private readonly storage: StorageService) {}

  /** One short-lived link for one photo (spec M3-07). Nothing is saved. */
  async presign(dto: PresignRequest, actor: SessionUser): Promise<PresignUploadResponseDto> {
    const publicUrl = this.storage.publicUrl;
    if (!this.storage.isConfigured() || publicUrl === undefined) {
      this.logger.warn('Upload link refused: storage is not set up (STORAGE_* settings are empty)');
      throw new ServiceUnavailableException();
    }

    const now = new Date();
    const key = buildUploadKey({ ...dto, now, id: randomUUID() });
    const uploadUrl = await this.sign(key, dto);

    this.logger.log(
      `Upload link given purpose=${dto.purpose} contentType=${dto.contentType} ` +
        `sizeBytes=${dto.sizeBytes} key=${key} by=${actor.id}`,
    );
    return {
      uploadUrl,
      fileUrl: buildFileUrl(publicUrl, key),
      expiresAt: uploadExpiresAt(now).toISOString(),
    };
  }

  private async sign(key: string, dto: PresignRequest): Promise<string> {
    try {
      return await this.storage.presignPut({
        key,
        contentType: dto.contentType,
        sizeBytes: dto.sizeBytes,
        expiresInSeconds: UPLOAD_LINK_SECONDS,
      });
    } catch (error) {
      const reason = error instanceof Error ? error.name : 'unknown';
      this.logger.error(`Upload link signing failed: ${reason} key=${key}`);
      throw new ServiceUnavailableException();
    }
  }

  /** True when `url` came from one of our upload links in `folder`; false without storage. */
  isOwnFileUrl(folder: UploadFolder, url: string): boolean {
    const publicUrl = this.storage.publicUrl;
    return publicUrl !== undefined && isUploadedFileUrl(publicUrl, folder, url);
  }
}
