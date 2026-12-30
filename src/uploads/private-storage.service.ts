import {
  GetObjectCommand,
  HeadObjectCommand,
  S3ServiceException,
  type S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable } from '@nestjs/common';
import { addAbortSignal, type Readable } from 'node:stream';
import { AppConfigService, type PrivateStorageSettings } from '../config/app-config.service.js';
import { createS3Client } from './s3-client.js';

export type ReadLimits = { timeoutMs: number; maxBytes: number };

/**
 * M9-11: reads the private bucket with its own read-only key. Nothing in it has
 * a public address, and this app has no way to write to it.
 */
@Injectable()
export class PrivateStorageService {
  private readonly settings: PrivateStorageSettings | undefined;
  private client: S3Client | undefined;

  constructor(config: AppConfigService) {
    this.settings = config.privateStorage;
  }

  isConfigured(): boolean {
    return this.settings !== undefined;
  }

  /** The whole file. The time limit covers the answer and the file itself. */
  async read(key: string, { timeoutMs, maxBytes }: ReadLimits): Promise<Buffer> {
    const { client, bucket } = this.connection();
    const signal = AbortSignal.timeout(timeoutMs);
    const command = new GetObjectCommand({ Bucket: bucket, Key: key });
    const { Body } = await client.send(command, { abortSignal: signal });
    if (Body === undefined) throw new Error('the file is empty');

    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of addAbortSignal(signal, Body as Readable)) {
      size += (chunk as Buffer).length;
      if (size > maxBytes) throw new Error('the file is too large');
      chunks.push(chunk as Buffer);
    }
    return Buffer.concat(chunks);
  }

  /** False only when storage says there is no such file; any other failure throws. */
  async exists(key: string, timeoutMs: number): Promise<boolean> {
    const { client, bucket } = this.connection();
    const command = new HeadObjectCommand({ Bucket: bucket, Key: key });
    try {
      await client.send(command, { abortSignal: AbortSignal.timeout(timeoutMs) });
      return true;
    } catch (error) {
      if (error instanceof S3ServiceException && error.$metadata.httpStatusCode === 404) {
        return false;
      }
      throw error;
    }
  }

  /** A link that opens the file until it expires. Signing sends no request. */
  async presignGet(key: string, expiresInSeconds: number): Promise<string> {
    const { client, bucket } = this.connection();
    const command = new GetObjectCommand({ Bucket: bucket, Key: key });
    return getSignedUrl(client, command, { expiresIn: expiresInSeconds });
  }

  private connection(): { client: S3Client; bucket: string } {
    if (this.settings === undefined) throw new Error('Private storage is not set up');
    this.client ??= createS3Client(this.settings);
    return { client: this.client, bucket: this.settings.bucket };
  }
}
