import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3ServiceException,
  type S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { BucketSettings } from '../config/app-config.service.js';
import { createS3Client } from './s3-client.js';

export type PresignPutInput = {
  key: string;
  contentType: string;
  sizeBytes: number;
  expiresInSeconds: number;
};

export type BucketFile = { key: string; sizeBytes: number; uploadedAt: Date };

/** A slow Cloudflare must not hold a page up for long. */
const ANSWER_TIMEOUT_MS = 10_000;
const FILE_TIMEOUT_MS = 60_000;

/** What the app does with the files of one Cloudflare R2 bucket (M9-04, M9-09). */
export class BucketClient {
  private readonly client: S3Client;
  private readonly bucket: string;
  /** `<endpoint>/<bucket>`: the start of an address that opens nothing without a signature. */
  readonly address: string;

  constructor(settings: BucketSettings) {
    this.client = createS3Client(settings);
    this.bucket = settings.bucket;
    this.address = `${settings.endpoint.replace(/\/+$/, '')}/${settings.bucket}`;
  }

  /**
   * A link for one `PUT` of exactly this size and type. Both headers are
   * signed, so storage refuses any other file. Signing sends no request.
   */
  presignPut(input: PresignPutInput): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: input.key,
      ContentType: input.contentType,
      ContentLength: input.sizeBytes,
    });
    return getSignedUrl(this.client, command, {
      expiresIn: input.expiresInSeconds,
      signableHeaders: new Set(['content-type', 'content-length']),
    });
  }

  /** A link that opens the file until it expires. Signing sends no request. */
  presignGet(key: string, expiresInSeconds: number): Promise<string> {
    const command = new GetObjectCommand({ Bucket: this.bucket, Key: key });
    return getSignedUrl(this.client, command, { expiresIn: expiresInSeconds });
  }

  /** Every file whose key starts with `prefix`. */
  async list(prefix = ''): Promise<BucketFile[]> {
    const files: BucketFile[] = [];
    let token: string | undefined;
    do {
      const page = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: prefix,
          ContinuationToken: token,
        }),
        { abortSignal: AbortSignal.timeout(ANSWER_TIMEOUT_MS) },
      );
      for (const { Key, Size, LastModified } of page.Contents ?? []) {
        if (Key === undefined) continue;
        files.push({ key: Key, sizeBytes: Size ?? 0, uploadedAt: LastModified ?? new Date() });
      }
      token = page.IsTruncated === true ? page.NextContinuationToken : undefined;
    } while (token !== undefined);
    return files;
  }

  /** `undefined` only when storage says there is no such file; any other failure throws. */
  async find(key: string): Promise<BucketFile | undefined> {
    try {
      const head = await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
        {
          abortSignal: AbortSignal.timeout(ANSWER_TIMEOUT_MS),
        },
      );
      const uploadedAt = head.LastModified ?? new Date();
      return { key, sizeBytes: head.ContentLength ?? 0, uploadedAt };
    } catch (error) {
      if (error instanceof S3ServiceException && error.$metadata.httpStatusCode === 404) {
        return undefined;
      }
      throw error;
    }
  }

  async read(key: string): Promise<Uint8Array> {
    const { Body } = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      { abortSignal: AbortSignal.timeout(FILE_TIMEOUT_MS) },
    );
    if (Body === undefined) throw new Error('the file is empty');
    return Body.transformToByteArray();
  }

  async write(key: string, body: Uint8Array, contentType: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        ContentLength: body.length,
      }),
      { abortSignal: AbortSignal.timeout(FILE_TIMEOUT_MS) },
    );
  }

  /** Deletes the file for good. */
  async remove(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }), {
      abortSignal: AbortSignal.timeout(ANSWER_TIMEOUT_MS),
    });
  }
}
