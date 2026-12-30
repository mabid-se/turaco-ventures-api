import { Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { prepareStamp, unsignedStamp } from '../pdf/receipt-stamp.js';
import { PrivateStorageService } from '../uploads/private-storage.service.js';
import type { ReceiptStampLinkDto } from './dto/receipt-stamp.dto.js';

const STAMP_FILE = 'stamp-b-signed.svg';
/** AC-8: a slow Cloudflare must not hold a receipt up. */
const STAMP_LIMITS = { timeoutMs: 3_000, maxBytes: 1024 * 1024 };
const LINK_SECONDS = 5 * 60;
export const STAMP_NOT_FOUND_MESSAGE = 'Signed stamp not found';

export type ReceiptStamp = { image: Buffer; isSigned: boolean };

/** M9-11: the owner's signed stamp, from the private bucket. */
@Injectable()
export class ReceiptStampService {
  private readonly logger = new Logger(ReceiptStampService.name);
  private signed: Promise<Buffer> | undefined;

  constructor(private readonly storage: PrivateStorageService) {}

  /** Never fails: the unsigned stamp stands in, and the next receipt tries again. */
  async load(): Promise<ReceiptStamp> {
    // Receipts made at the same moment wait for one read.
    this.signed ??= this.read();
    const reading = this.signed;
    try {
      return { image: await reading, isSigned: true };
    } catch (error) {
      if (this.signed === reading) this.signed = undefined;
      this.logger.warn(`Signed stamp not used: ${reasonOf(error)}`);
      return { image: unsignedStamp(), isSigned: false };
    }
  }

  /** AC-12: a link that opens the file for 5 minutes. */
  async link(actorId: string): Promise<ReceiptStampLinkDto> {
    if (!(await this.hasFile())) throw new NotFoundException(STAMP_NOT_FOUND_MESSAGE);
    const expiresAt = new Date(Date.now() + LINK_SECONDS * 1000).toISOString();
    const url = await this.storage.presignGet(STAMP_FILE, LINK_SECONDS);
    this.logger.log(`Signed stamp link given by=${actorId}`);
    return { url, expiresAt };
  }

  private async read(): Promise<Buffer> {
    return prepareStamp(await this.storage.read(STAMP_FILE, STAMP_LIMITS));
  }

  private async hasFile(): Promise<boolean> {
    if (!this.storage.isConfigured()) return false;
    try {
      return await this.storage.exists(STAMP_FILE, STAMP_LIMITS.timeoutMs);
    } catch (error) {
      this.logger.warn(`Signed stamp link refused: ${reasonOf(error)}`);
      throw new ServiceUnavailableException();
    }
  }
}

/** The first line only; storage errors never hold the key. */
function reasonOf(error: unknown): string {
  if (!(error instanceof Error)) return 'unknown error';
  return `${error.name}: ${error.message.split('\n')[0]}`;
}
