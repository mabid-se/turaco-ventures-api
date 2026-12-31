import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { SessionUser } from '../auth/auth.types.js';
import type { PresignUploadResponseDto } from './dto/presign-upload-response.dto.js';
import type { BucketClient } from './bucket-client.js';
import { StorageService } from './storage.service.js';
import {
  buildFileUrl,
  buildUploadKey,
  isUploadedFileUrl,
  type MediaContentType,
  uploadExpiresAt,
  uploadLinkSeconds,
  type UploadFolder,
} from './uploads.logic.js';

/** What a caller asks a link for: the folder, the file type and the exact size. */
export type PresignRequest = {
  purpose: UploadFolder;
  contentType: MediaContentType;
  sizeBytes: number;
};

/** The bucket that gets the file, and the start of the address that is saved. */
export type UploadTarget = { files: BucketClient; address: string };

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
    return this.presignTo({ files: this.storage.files, address: publicUrl }, dto, actor);
  }

  async presignTo(
    { files, address }: UploadTarget,
    dto: PresignRequest,
    actor: SessionUser,
  ): Promise<PresignUploadResponseDto> {
    const now = new Date();
    const key = buildUploadKey({ ...dto, now, id: randomUUID() });
    const uploadUrl = await this.sign(files, key, dto);

    this.logger.log(
      `Upload link given purpose=${dto.purpose} contentType=${dto.contentType} ` +
        `sizeBytes=${dto.sizeBytes} key=${key} by=${actor.id}`,
    );
    return {
      uploadUrl,
      fileUrl: buildFileUrl(address, key),
      expiresAt: uploadExpiresAt(now, uploadLinkSeconds(dto.contentType)).toISOString(),
    };
  }

  private async sign(files: BucketClient, key: string, dto: PresignRequest): Promise<string> {
    try {
      return await files.presignPut({
        key,
        contentType: dto.contentType,
        sizeBytes: dto.sizeBytes,
        expiresInSeconds: uploadLinkSeconds(dto.contentType),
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
