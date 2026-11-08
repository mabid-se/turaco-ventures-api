import { createHash } from 'node:crypto';

/**
 * Seed rows get fixed UUIDs derived from their seed key. That is how the seed
 * knows which rows it owns: it only ever upserts these ids, so rows created by
 * hand (or later by the admin panels) are never touched.
 */
export function seedId(kind: string, key: string): string {
  const digest = createHash('sha1').update(`turaco:m1-06:${kind}:${key}`).digest();

  // Shape the hash like a UUID version 5 so PostgreSQL accepts it as a UUID.
  digest[6] = (digest[6] & 0x0f) | 0x50;
  digest[8] = (digest[8] & 0x3f) | 0x80;

  const hex = digest.subarray(0, 16).toString('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join('-');
}
