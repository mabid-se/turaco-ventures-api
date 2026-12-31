import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import type { BucketSettings } from '../../config/app-config.service.js';
import { PrismaClient } from '../../generated/prisma/client.js';
import { resolveSeedUrl } from '../../prisma/seed.js';
import { BucketClient } from '../../uploads/bucket-client.js';
import { requireSettings } from '../backup/backup.logic.js';
import { moveReceipts } from './move-receipts.js';

/**
 * `npm run receipts:move` counts the receipts still in the public bucket;
 * `npm run receipts:move -- --apply` moves them (M9-09). Steps:
 * docs/reference/storage-setup.md, section 10.
 */
const logger = new Logger('MoveReceipts');

function bucketOf(prefix: 'STORAGE' | 'RECEIPTS_STORAGE'): BucketSettings {
  const { STORAGE_ENDPOINT, STORAGE_REGION } = requireSettings(process.env, [
    'STORAGE_ENDPOINT',
    'STORAGE_REGION',
  ]);
  const names = [`${prefix}_BUCKET`, `${prefix}_ACCESS_KEY_ID`, `${prefix}_SECRET_ACCESS_KEY`];
  const values = requireSettings(process.env, names);
  return {
    endpoint: STORAGE_ENDPOINT,
    region: STORAGE_REGION,
    bucket: values[names[0] as string] as string,
    accessKeyId: values[names[1] as string] as string,
    secretAccessKey: values[names[2] as string] as string,
  };
}

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');
  const [images, receipts] = [bucketOf('STORAGE'), bucketOf('RECEIPTS_STORAGE')];
  if (images.bucket === receipts.bucket) throw new Error('The two buckets must be different.');
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: resolveSeedUrl(process.env) }),
  });
  try {
    const result = await moveReceipts({
      prisma,
      images: new BucketClient(images),
      receipts: new BucketClient(receipts),
      apply,
    });
    logger.log(`Receipts in ${images.bucket}: ${result.found}`);
    if (!apply) {
      logger.log('Nothing was moved. Add "-- --apply" to move them.');
      return;
    }
    logger.log(`Moved to ${receipts.bucket}: ${result.moved}`);
    if (result.failed.length > 0) {
      logger.error(`Not moved, run it again: ${result.failed.join(', ')}`);
      process.exitCode = 1;
    }
  } finally {
    await prisma.$disconnect();
  }
}

try {
  await main();
} catch (error) {
  logger.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
