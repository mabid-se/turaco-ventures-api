import { Logger } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { hashPassword } from 'better-auth/crypto';
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { PrismaClient } from '../generated/prisma/client.js';
import type { Role } from '../auth/permissions.js';
import {
  E2E_SEED_ACCOUNTS,
  decideE2eSeedAccount,
  readE2eSeedInput,
  type E2eSeedAccount,
} from './e2e-seed.logic.js';
import { resolveSeedUrl } from './seed.js';
import {
  seedStarterContent,
  type StarterContentSummary,
} from './starter-content/starter-content-seed.js';
import { seedSystemSettings } from './system-setting-seed.js';

/**
 * `npm run db:seed:e2e` (spec M7-10): the starter content plus one account per
 * role on a `_test` database, for the web's nightly Maestro run. The checks run
 * before the first query; logs carry the role and user id, never an email.
 */
const logger = new Logger('E2eSeed');

export type E2eSeedAccountResult = {
  role: Role;
  kind: 'created' | 'unchanged';
  userId: string;
};

export type E2eSeedResult = {
  settings: number;
  starter: StarterContentSummary;
  accounts: E2eSeedAccountResult[];
};

/** The user row and its password login, together or not at all. */
async function insertAccount(
  client: PrismaClient,
  account: E2eSeedAccount,
  passwordHash: string,
): Promise<string> {
  const id = randomUUID();
  await client.$transaction(async (tx) => {
    await tx.user.create({
      data: {
        id,
        name: account.name,
        email: account.email,
        phone: account.phone,
        role: account.role,
        emailVerified: true,
        isActive: true,
      },
    });
    await tx.account.create({
      data: {
        id: randomUUID(),
        accountId: id,
        providerId: 'credential',
        userId: id,
        password: passwordHash,
      },
    });
  });
  return id;
}

/** Creates a free account, keeps one with the same role, refuses any other role. */
async function seedAccount(
  client: PrismaClient,
  account: E2eSeedAccount,
  password: string,
): Promise<E2eSeedAccountResult> {
  const existing = await client.user.findUnique({
    where: { email: account.email },
    select: { id: true, role: true },
  });
  const decision = decideE2eSeedAccount(account.email, account.role, existing);
  if (decision.kind === 'refuse') {
    throw new Error(decision.message);
  }
  if (decision.kind === 'unchanged') {
    return { role: account.role, kind: 'unchanged', userId: decision.userId };
  }
  // Hash before the transaction so no database lock is held while scrypt runs.
  const userId = await insertAccount(client, account, await hashPassword(password));
  return { role: account.role, kind: 'created', userId };
}

/**
 * The whole e2e seed. `databaseUrl` is the URL the client is connected to; it
 * is checked first, so a wrong database is refused before any write.
 */
export async function runE2eSeed(
  env: Record<string, string | undefined>,
  client: PrismaClient,
  databaseUrl: string | undefined,
): Promise<E2eSeedResult> {
  const read = readE2eSeedInput(env, databaseUrl);
  if (read.kind === 'error') {
    throw new Error(read.message);
  }

  const settings = await seedSystemSettings(client);
  const starter = await seedStarterContent(client);
  logger.log(
    `Starter content: ${starter.destinations} destinations, ${starter.trips} trips, ${starter.hotels} hotels, ${starter.vehicles} vehicles.`,
  );

  const accounts: E2eSeedAccountResult[] = [];
  for (const account of E2E_SEED_ACCOUNTS) {
    const result = await seedAccount(client, account, read.password);
    logger.log(`E2E seed: ${result.role} ${result.kind} userId=${result.userId}`);
    accounts.push(result);
  }
  return { settings, starter, accounts };
}

async function main(): Promise<void> {
  const url = resolveSeedUrl(process.env);
  // Refuse a wrong database before even opening a connection to it.
  const read = readE2eSeedInput(process.env, url);
  if (read.kind === 'error') {
    throw new Error(read.message);
  }
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    await runE2eSeed(process.env, prisma, url);
    logger.log('E2E seed finished.');
  } finally {
    await prisma.$disconnect();
  }
}

/** True only when Node ran this file (`npm run db:seed:e2e`), not when a test imports it. */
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
