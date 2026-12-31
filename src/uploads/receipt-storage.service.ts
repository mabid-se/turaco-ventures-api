import { Injectable } from '@nestjs/common';
import { AppConfigService, type BucketSettings } from '../config/app-config.service.js';
import { BucketClient } from './bucket-client.js';

/** M9-09: the private bucket for expense receipts. Nothing in it has a public address. */
@Injectable()
export class ReceiptStorageService {
  private readonly settings: BucketSettings | undefined;
  private client: BucketClient | undefined;

  constructor(config: AppConfigService) {
    this.settings = config.receiptsStorage;
  }

  isConfigured(): boolean {
    return this.settings !== undefined;
  }

  /** The bucket's files; throws when the bucket is not set up. */
  get files(): BucketClient {
    if (this.settings === undefined) throw new Error('Receipts storage is not set up');
    this.client ??= new BucketClient(this.settings);
    return this.client;
  }
}
