import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module.js';
import type { Role } from '../../src/auth/permissions.js';
import { configureApp } from '../../src/common/setup-app.js';
import { signInAs, type SignedInAgent } from './auth-session.js';
import { createTestPrismaClient, resetDatabase } from './test-database.js';

export type SignedInPerson = { agent: SignedInAgent; id: string };

/** An app on an empty test database with one signed-in person per key (M9-02). */
export async function startRoleApp<Key extends string>(roles: Record<Key, Role>) {
  const prisma = createTestPrismaClient();
  await resetDatabase(prisma);
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app: INestApplication = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.init();

  const people = {} as Record<Key, SignedInPerson>;
  for (const [key, role] of Object.entries(roles) as Array<[Key, Role]>) {
    const agent = await signInAs(app, role);
    const session = await agent.get('/api/auth/get-session').expect(200);
    people[key] = { agent, id: session.body.user.id as string };
  }

  const stop = async (): Promise<void> => {
    await app.close();
    await prisma.$disconnect();
  };
  return { app, prisma, people, stop };
}
