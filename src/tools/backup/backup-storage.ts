import { createReadStream, statSync } from 'node:fs';
import { basename } from 'node:path';
import {
  DeleteObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

export type BackupStoreSettings = {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
};

/**
 * The private R2 bucket that holds the dumps (M7-02 Q1 A). Its token can only
 * reach this bucket, never the public images bucket.
 */
export class BackupStore {
  private readonly client: S3Client;

  constructor(private readonly settings: BackupStoreSettings) {
    this.client = new S3Client({
      endpoint: settings.endpoint,
      region: 'auto',
      credentials: {
        accessKeyId: settings.accessKeyId,
        secretAccessKey: settings.secretAccessKey,
      },
      // `<endpoint>/<bucket>/<key>`, the address form R2 documents.
      forcePathStyle: true,
    });
  }

  /** Uploads the file under its own name; returns that name. */
  async upload(path: string): Promise<string> {
    const key = basename(path);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.settings.bucket,
        Key: key,
        Body: createReadStream(path),
        ContentLength: statSync(path).size,
        ContentType: 'application/octet-stream',
      }),
    );
    return key;
  }

  /** Every file name in the bucket. */
  async list(): Promise<string[]> {
    const names: string[] = [];
    let token: string | undefined;
    do {
      const page = await this.client.send(
        new ListObjectsV2Command({ Bucket: this.settings.bucket, ContinuationToken: token }),
      );
      for (const item of page.Contents ?? []) {
        if (item.Key !== undefined) {
          names.push(item.Key);
        }
      }
      token = page.IsTruncated === true ? page.NextContinuationToken : undefined;
    } while (token !== undefined);
    return names;
  }

  async remove(name: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.settings.bucket, Key: name }));
  }
}
