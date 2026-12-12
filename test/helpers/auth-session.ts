import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { Role } from '../../src/auth/permissions.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';

/**
 * One place where a test becomes "signed in as <role>".
 *
 * The test outbox (`src/notifications/notifications.service.ts`) records the sign-up email in
 * memory, so nothing leaves the process. The role is then set with the test
 * Prisma client (sign-up always creates a `customer`) and the agent signs in
 * with the same password, keeping a real Better Auth session cookie.
 */

export const TEST_PASSWORD = 'Password123!';

export type SignInOptions = {
  name?: string;
  /** Applied before sign-in; leave true unless the test wants a refusal. */
  isActive?: boolean;
};

export type SignedInAgent = ReturnType<typeof request.agent>;

export async function signInAs(
  app: INestApplication,
  role: Role,
  options: SignInOptions = {},
): Promise<SignedInAgent> {
  const prisma = app.get(PrismaService);
  const server = app.getHttpServer();
  const email = `${role}-${randomUUID()}@example.com`;

  const signup = await request(server)
    .post('/api/auth/sign-up/email')
    .send({ name: options.name ?? `${role} test user`, email, password: TEST_PASSWORD });

  if (signup.status >= 400) {
    throw new Error(`Sign-up failed for ${role}: ${signup.status} ${signup.text}`);
  }

  await prisma.user.update({
    where: { email },
    data: {
      // Skip the verification email round trip; the role check is what is tested.
      emailVerified: true,
      role,
      isActive: options.isActive ?? true,
    },
  });

  const agent = request.agent(server);
  const signin = await agent
    .post('/api/auth/sign-in/email')
    .send({ email, password: TEST_PASSWORD });

  if (signin.status !== 200) {
    throw new Error(`Sign-in failed for ${role}: ${signin.status} ${signin.text}`);
  }

  return agent;
}
