import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import type { FileLinkDto } from './dto/file-link.dto.js';
import type { PresignUploadResponseDto } from './dto/presign-upload-response.dto.js';
import { ReceiptStorageService } from './receipt-storage.service.js';
import { StorageService } from './storage.service.js';
import {
  isUploadedFileUrl,
  receiptKeyOf,
  UPLOAD_LINK_SECONDS,
  uploadExpiresAt,
} from './uploads.logic.js';
import { type PresignRequest, UploadsService } from './uploads.service.js';

/**
 * M9-09: receipt photos live in their own private bucket. Without that bucket
 * they go to the photo bucket, as before; old receipts there still open.
 */
@Injectable()
export class ReceiptFilesService {
  private readonly logger = new Logger(ReceiptFilesService.name);

  constructor(
    private readonly uploads: UploadsService,
    private readonly images: StorageService,
    private readonly receipts: ReceiptStorageService,
  ) {}

  presign(
    dto: Omit<PresignRequest, 'purpose'>,
    actor: SessionUser,
  ): Promise<PresignUploadResponseDto> {
    const request: PresignRequest = { ...dto, purpose: 'expense' };
    if (!this.receipts.isConfigured()) return this.uploads.presign(request, actor);
    const { files } = this.receipts;
    return this.uploads.presignTo({ files, address: files.address }, request, actor);
  }

  /** True when `url` came from one of our receipt upload links, private or old. */
  isReceiptUrl(url: string): boolean {
    return this.isPrivateReceipt(url) || this.uploads.isOwnFileUrl('expense', url);
  }

  /** A link that shows the photo for 5 minutes; signing sends no request. */
  async link(url: string): Promise<FileLinkDto> {
    const key = receiptKeyOf(url);
    const { endpoint } = this.images;
    const isPrivate = endpoint !== undefined && url.startsWith(`${endpoint}/`);
    const bucket = isPrivate ? this.receipts : this.images;
    if (key === null || !bucket.isConfigured()) {
      this.logger.warn('Receipt link refused: its storage is not set up');
      throw new ServiceUnavailableException();
    }
    const expiresAt = uploadExpiresAt(new Date()).toISOString();
    return { url: await bucket.files.presignGet(key, UPLOAD_LINK_SECONDS), expiresAt };
  }

  private isPrivateReceipt(url: string): boolean {
    if (!this.receipts.isConfigured()) return false;
    return isUploadedFileUrl(this.receipts.files.address, 'expense', url);
  }
}
