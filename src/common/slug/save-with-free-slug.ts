import { ConflictException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { pickFreeSlug, slugSearchPrefix } from './slug.logic.js';

const MAX_ATTEMPTS = 8;

type Steps<Row> = {
  /** Every saved slug starting with this text, archived items included. */
  taken: (prefix: string) => Promise<Array<{ slug: string }>>;
  save: (slug: string) => Promise<Row>;
};

/**
 * Saves an item whose slug nobody types (hotels and vehicles, M9-02). When
 * another save takes the slug at the same moment, the next free one is tried.
 */
export async function saveWithFreeSlug<Row>(base: string, steps: Steps<Row>): Promise<Row> {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const rows = await steps.taken(slugSearchPrefix(base));
    try {
      return await steps.save(
        pickFreeSlug(
          base,
          rows.map((row) => row.slug),
        ),
      );
    } catch (error) {
      const clash = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
      if (!clash) throw error;
    }
  }
  throw new ConflictException('Other items with this name were just saved; try again');
}
