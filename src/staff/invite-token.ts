import { createHash, randomBytes } from 'node:crypto';

/** 32 random bytes: long enough that an invite token cannot be guessed. */
export const INVITE_TOKEN_BYTES = 32;

/**
 * The token is the only copy that ever exists: the database keeps its SHA-256
 * hash, so a leaked database cannot be turned back into working invite links.
 */
export function hashInviteToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function createInviteToken(): { token: string; hash: string } {
  const token = randomBytes(INVITE_TOKEN_BYTES).toString('base64url');
  return { token, hash: hashInviteToken(token) };
}
