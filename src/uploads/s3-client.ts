import { S3Client } from '@aws-sdk/client-s3';
import type { BucketSettings } from '../config/app-config.service.js';

/** A client for one Cloudflare R2 bucket and its key. */
export function createS3Client(settings: BucketSettings): S3Client {
  return new S3Client({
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
}
