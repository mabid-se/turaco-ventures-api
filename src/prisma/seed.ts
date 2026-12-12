import { Logger } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { hashPassword } from 'better-auth/crypto';
import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { PrismaClient } from '../generated/prisma/client.js';
import {
  seedStarterContent,
  type StarterContentSummary,
} from './starter-content/starter-content-seed.js';
import { seedSuperAdmin, type SuperAdminSeedOutcome } from './super-admin-seed.js';
import { readSuperAdminSeedInput } from './super-admin-seed.logic.js';
import { seedSystemSettings } from './system-setting-seed.js';

/**
 * `npm run db:seed` entry point (also reachable through `npx prisma db seed`).
 * It is compiled by `nest build`, so it runs as plain JavaScript and needs no
 * extra tooling. The value itself is never logged.
 */
const logger = new Logger('Seed');

export type SuperAdminSeedResult = SuperAdminSeedOutcome | { kind: 'skipped' };

export type SeedResult = {
  settings: number;
  starter: StarterContentSummary;
  superAdmin: SuperAdminSeedResult;
};

/** One line per run, with the outcome and the id only (never the email). */
function logSuperAdmin(outcome: SuperAdminSeedOutcome): void {
  if (outcome.kind === 'deactivated') {
    logger.warn(`Super admin: exists but is deactivated userId=${outcome.userId}`);
    return;
  }
  logger.log(`Super admin: ${outcome.kind} userId=${outcome.userId}`);
}

/**
 * The whole seed in the order the spec fixes: check the super admin variables
 * first (a bad value stops the run before any write), then the system settings,
 * the starter content and finally the super admin. Exported so the e2e test can
 * run the real order instead of spawning a process.
 */
export async function runSeed(
  env: Record<string, string | undefined>,
  client: PrismaClient,
): Promise<SeedResult> {
  const read = readSuperAdminSeedInput(env);
  if (read.kind === 'error') {
    throw new Error(read.message);
  }

  const settings = await seedSystemSettings(client);
  const starter = await seedStarterContent(client);
  logger.log(
    `Starter content: ${starter.destinations} destinations, ${starter.trips} trips, ${starter.hotels} hotels, ${starter.vehicles} vehicles, ${starter.images} images.`,
  );

  if (read.kind === 'skip') {
    logger.log('Super admin: skipped (SEED_SUPER_ADMIN_EMAIL is not set)');
    return { settings, starter, superAdmin: { kind: 'skipped' } };
  }

  const superAdmin = await seedSuperAdmin(client, read.input, hashPassword);
  logSuperAdmin(superAdmin);
  return { settings, starter, superAdmin };
}

/** The seed reads the production URL only through the window it is run in. */
export function resolveSeedUrl(env: Record<string, string | undefined>): string {
  const url = env.DIRECT_URL?.trim() ?? env.DATABASE_URL?.trim();
  if (url === undefined || url.length === 0) {
    throw new Error('Set DIRECT_URL (or DATABASE_URL) in .env before seeding.');
  }
  return url;
}

async function main(): Promise<void> {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: resolveSeedUrl(process.env) }),
  });

  try {
    const result = await runSeed(process.env, prisma);
    logger.log(`Seed finished: ${result.settings} system settings are up to date.`);
  } finally {
    await prisma.$disconnect();
  }
}

/** True only when Node ran this file (`npm run db:seed`), not when a test imports it. */
const isEntryPoint =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntryPoint) {
  try {
    await main();
  } catch (error) {
    logger.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
