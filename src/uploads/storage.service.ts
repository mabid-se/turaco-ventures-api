import { Injectable } from '@nestjs/common';
import { AppConfigService, type StorageSettings } from '../config/app-config.service.js';
import { BucketClient, type PresignPutInput } from './bucket-client.js';

export type { StorageSettings } from '../config/app-config.service.js';
export type { PresignPutInput } from './bucket-client.js';

/**
 * The public photo bucket (Cloudflare R2, which speaks the S3 protocol). The
 * HTTP tests give it fake settings.
 */
@Injectable()
export class StorageService {
  private readonly settings: StorageSettings | undefined;
  private client: BucketClient | undefined;

  constructor(config: AppConfigService) {
    this.settings = config.storage;
  }

  get publicUrl(): string | undefined {
    return this.settings?.publicUrl;
  }

  /** Where every bucket of the account lives; a private address starts with it. */
  get endpoint(): string | undefined {
    return this.settings?.endpoint.replace(/\/+$/, '');
  }

  isConfigured(): boolean {
    return this.settings !== undefined;
  }

  /** The bucket's files; throws when storage is not set up. */
  get files(): BucketClient {
    if (this.settings === undefined) throw new Error('Storage is not set up');
    this.client ??= new BucketClient(this.settings);
    return this.client;
  }

  async presignPut(input: PresignPutInput): Promise<string> {
    return this.files.presignPut(input);
  }
}
