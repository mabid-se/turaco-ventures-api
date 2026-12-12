import { ServiceUnavailableException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';
import { HealthService } from './health.service.js';

/**
 * The real probe needs a live database. These tests only stand in for the
 * database during the down case, which cannot be reproduced on the shared
 * test database.
 */
function createFakePrisma(probe: () => Promise<unknown>): {
  prisma: PrismaService;
  calls: unknown[][];
} {
  const calls: unknown[][] = [];
  const prisma = {
    $queryRaw: (...args: unknown[]): Promise<unknown> => {
      calls.push(args);
      return probe();
    },
  } as unknown as PrismaService;

  return { prisma, calls };
}

describe('HealthService', () => {
  it('runs exactly one read-only database probe per check', async () => {
    const { prisma, calls } = createFakePrisma(async () => [{ '?column?': 1 }]);
    const service = new HealthService(prisma);

    const body = await service.check();

    expect(calls).toHaveLength(1);
    expect(String(calls[0]?.[0])).toContain('SELECT 1');
    expect(body.status).toBe('ok');
    expect(body.database).toBe('up');
    expect(new Date(body.timestamp).toISOString()).toBe(body.timestamp);
  });

  it('turns a failed probe into a 503 service unavailable exception', async () => {
    const { prisma } = createFakePrisma(() => Promise.reject(new Error('connect ECONNREFUSED')));
    const service = new HealthService(prisma);

    await expect(service.check()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  describe('when the database hangs (M7-04 AC-8)', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('gives up with a 503 after 10 seconds, not before', async () => {
      const { prisma } = createFakePrisma(() => new Promise(() => undefined));
      const service = new HealthService(prisma);
      let settled = false;
      const result = service.check().finally(() => {
        settled = true;
      });
      result.catch(() => undefined);

      await vi.advanceTimersByTimeAsync(9_999);
      expect(settled).toBe(false);

      await vi.advanceTimersByTimeAsync(1);
      await expect(result).rejects.toBeInstanceOf(ServiceUnavailableException);
    });

    it('leaves no timer running after a quick answer', async () => {
      const { prisma } = createFakePrisma(async () => [{ '?column?': 1 }]);
      const service = new HealthService(prisma);

      await service.check();

      expect(vi.getTimerCount()).toBe(0);
    });
  });
});
