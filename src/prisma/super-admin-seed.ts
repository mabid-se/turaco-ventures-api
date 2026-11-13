import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '../generated/prisma/client.js';
import { isUniqueClash } from '../staff/staff-invite.mapper.js';
import {
  decideExistingUser,
  refuseExistingUserMessage,
  type SuperAdminSeedInput,
} from './super-admin-seed.logic.js';

/**
 * The database half of the first super admin seed. It takes the client as an
 * argument, like `seedSystemSettings`, so `npm run db:seed` and the tests run
 * exactly the same code.
 */

export type SuperAdminSeedOutcome =
  | { kind: 'created'; userId: string }
  | { kind: 'unchanged'; userId: string }
  | { kind: 'deactivated'; userId: string };

export type PasswordHasher = (password: string) => Promise<string>;
export type IdGenerator = () => string;

/**
 * The user row and its Better Auth `credential` account, inserted together so a
 * failure part way leaves neither behind.
 */
async function insertSuperAdmin(
  client: PrismaClient,
  input: SuperAdminSeedInput,
  passwordHash: string,
  generateId: IdGenerator,
): Promise<string> {
  try {
    return await client.$transaction(async (tx) => {
      const id = generateId();
      await tx.user.create({
        data: {
          id,
          name: input.name,
          email: input.email,
          role: 'super_admin',
          emailVerified: true,
          isActive: true,
        },
      });
      await tx.account.create({
        data: {
          id: generateId(),
          accountId: id,
          providerId: 'credential',
          userId: id,
          password: passwordHash,
        },
      });
      return id;
    });
  } catch (error) {
    if (!isUniqueClash(error)) {
      throw error;
    }
    // The email was taken between the lookup and the insert. That is the same
    // refusal, but the role has to be read again because the first lookup saw
    // nobody (a clashing account id keeps its database error).
    const raced = await client.user.findUnique({
      where: { email: input.email },
      select: { role: true },
    });
    if (raced === null) {
      throw error;
    }
    throw new Error(refuseExistingUserMessage(raced.role));
  }
}

/**
 * Creates the super admin once and never edits an existing row. The password is
 * hashed before the transaction starts.
 */
export async function seedSuperAdmin(
  client: PrismaClient,
  input: SuperAdminSeedInput,
  hashPassword: PasswordHasher,
  generateId: IdGenerator = randomUUID,
): Promise<SuperAdminSeedOutcome> {
  const existing = await client.user.findUnique({
    where: { email: input.email },
    select: { id: true, role: true, isActive: true },
  });
  const decision = decideExistingUser(existing);

  if (decision.kind === 'unchanged' || decision.kind === 'deactivated') {
    return { kind: decision.kind, userId: decision.userId };
  }
  if (decision.kind === 'refuse') {
    throw new Error(refuseExistingUserMessage(decision.role));
  }

  // Hash before the transaction so no database lock is held while scrypt runs.
  const passwordHash = await hashPassword(input.password);
  const userId = await insertSuperAdmin(client, input, passwordHash, generateId);
  return { kind: 'created', userId };
}
