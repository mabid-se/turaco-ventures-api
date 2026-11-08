import { Logger } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import 'dotenv/config';
import { PrismaClient } from '../generated/prisma/client.js';
import { seedStarterContent } from './starter-content/starter-content-seed.js';
import { seedSystemSettings } from './system-setting-seed.js';

/**
 * `npm run db:seed` entry point (also reachable through `npx prisma db seed`).
 * It is compiled by `nest build`, so it runs as plain JavaScript and needs no
 * extra tooling. The value itself is never logged.
 */
const logger = new Logger('Seed');

function resolveSeedUrl(env: Record<string, string | undefined>): string {
  const url = env.DIRECT_URL?.trim() ?? env.DATABASE_URL?.trim();
  if (url === undefined || url.length === 0) {
    throw new Error('Set DIRECT_URL (or DATABASE_URL) in .env before seeding.');
  }
  return url;
}

async function run(): Promise<number> {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: resolveSeedUrl(process.env) }),
  });

  try {
    const settings = await seedSystemSettings(prisma);
    const starter = await seedStarterContent(prisma);
    logger.log(
      `Starter content: ${starter.destinations} destinations, ${starter.trips} trips, ${starter.hotels} hotels, ${starter.vehicles} vehicles, ${starter.images} images.`,
    );
    return settings;
  } finally {
    await prisma.$disconnect();
  }
}

try {
  const written = await run();
  logger.log(`Seed finished: ${written} system settings are up to date.`);
} catch (error) {
  logger.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
