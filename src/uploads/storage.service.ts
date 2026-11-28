import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable } from '@nestjs/common';
import { AppConfigService, type StorageSettings } from '../config/app-config.service.js';

export type { StorageSettings } from '../config/app-config.service.js';

export type PresignPutInput = {
  key: string;
  contentType: string;
  sizeBytes: number;
  expiresInSeconds: number;
};

/**
 * The only code that talks to file storage (Cloudflare R2, which speaks the S3
 * protocol). It signs upload links; signing is local maths, so no request
 * leaves the server here. The HTTP tests give it fake settings.
 */
@Injectable()
export class StorageService {
  private readonly settings: StorageSettings | undefined;
  private client: S3Client | undefined;

  constructor(config: AppConfigService) {
    this.settings = config.storage;
  }

  get publicUrl(): string | undefined {
    return this.settings?.publicUrl;
  }

  isConfigured(): boolean {
    return this.settings !== undefined;
  }

  /**
   * A link for one `PUT` of exactly this size and type. Both headers are
   * signed, so storage refuses any other file.
   */
  async presignPut(input: PresignPutInput): Promise<string> {
    const settings = this.settings;
    if (settings === undefined) {
      throw new Error('Storage is not set up');
    }
    const command = new PutObjectCommand({
      Bucket: settings.bucket,
      Key: input.key,
      ContentType: input.contentType,
      ContentLength: input.sizeBytes,
    });
    return getSignedUrl(this.clientFor(settings), command, {
      expiresIn: input.expiresInSeconds,
      signableHeaders: new Set(['content-type', 'content-length']),
    });
  }

  private clientFor(settings: StorageSettings): S3Client {
    this.client ??= new S3Client({
      endpoint: settings.endpoint,
      region: settings.region,
      credentials: {
        accessKeyId: settings.accessKeyId,
        secretAccessKey: settings.secretAccessKey,
      },
      // `<endpoint>/<bucket>/<key>`, the address form R2 documents.
      forcePathStyle: true,
      // Without this the SDK adds a checksum the browser cannot send.
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
    return this.client;
  }
}
