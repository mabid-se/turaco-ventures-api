/**
 * Refused requests and IP block rules (spec M7-09). Pure: no Nest, no Prisma, no I/O.
 */
import { BlockList, isIP } from 'node:net';
import type { FieldIssue } from '../leads/leads.logic.js';

export const REFUSAL_REASONS = ['rate_limit', 'auth_rate_limit', 'turnstile'] as const;
export type RefusalReasonValue = (typeof REFUSAL_REASONS)[number];

export const BLOCK_KINDS = ['automatic', 'manual'] as const;
export type BlockKind = (typeof BLOCK_KINDS)[number];

export const BLOCK_STATUSES = ['active', 'ended'] as const;
export type BlockStatus = (typeof BLOCK_STATUSES)[number];

/** Q1 A: 20 refusals in 10 minutes block an address for 1 hour. */
const AUTO_BLOCK_REFUSALS = 20;
const AUTO_BLOCK_WINDOW_MS = 10 * 60 * 1000;
const AUTO_BLOCK_DURATION_MS = 60 * 60 * 1000;
export const AUTO_BLOCK_REASON = '20 refused requests in 10 minutes';

export const BLOCKED_MESSAGE = 'Access from this address is blocked for now. Try again later.';
export const CANNOT_BLOCK_MESSAGE = 'This address cannot be blocked';
export const ALREADY_BLOCKED_MESSAGE = 'This address is already blocked';
export const ALREADY_ENDED_MESSAGE = 'This block has already ended';
export const BLOCK_NOT_FOUND_MESSAGE = 'Block not found';

const PATH_LIMIT = 500;
const AUTH_PREFIX = '/api/auth';

/**
 * AC-4: private, internal and special addresses. Render's own proxy uses one
 * (`10.x`), so blocking it would lock the whole website out.
 */
const PRIVATE_RANGES = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.168.0.0', 16],
] as const) {
  PRIVATE_RANGES.addSubnet(network, prefix, 'ipv4');
}
for (const [network, prefix] of [
  ['::', 128],
  ['::1', 128],
  ['fc00::', 7],
  ['fe80::', 10],
] as const) {
  PRIVATE_RANGES.addSubnet(network, prefix, 'ipv6');
}

const MAPPED_IPV4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i;

/** True for a private, internal or unreadable address: never blocked. */
export function isPrivateAddress(ip: string): boolean {
  const address = MAPPED_IPV4.exec(ip)?.[1] ?? ip;
  const version = isIP(address);
  if (version === 0) {
    return true;
  }
  return PRIVATE_RANGES.check(address, version === 4 ? 'ipv4' : 'ipv6');
}

/**
 * AC-1, Q2 B: a `429` is a refusal (Better Auth's limiter on `/api/auth`, this
 * API's throttle elsewhere); a failed Turnstile check is marked by its error.
 */
export function refusalReasonFor(input: {
  status: number;
  path: string;
  marked?: string;
}): RefusalReasonValue | null {
  if (input.status === 429) {
    const isAuth = input.path === AUTH_PREFIX || input.path.startsWith(`${AUTH_PREFIX}/`);
    return isAuth ? 'auth_rate_limit' : 'rate_limit';
  }
  return input.marked === 'turnstile' ? 'turnstile' : null;
}

/** The path without its query string (no token or search is kept), up to 500 characters. */
export function refusalPath(url: string): string {
  return url.split('?')[0].slice(0, PATH_LIMIT);
}

/** AC-2 and AC-4: only a known public address is ever blocked automatically. */
export function shouldAutoBlock(input: {
  ip: string | undefined;
  recentRefusals: number;
}): boolean {
  if (input.ip === undefined || isPrivateAddress(input.ip)) {
    return false;
  }
  return input.recentRefusals >= AUTO_BLOCK_REFUSALS;
}

/** The start of the counting window. */
export function recentRefusalsSince(now: Date): Date {
  return new Date(now.getTime() - AUTO_BLOCK_WINDOW_MS);
}

export function autoBlockEnd(now: Date): Date {
  return new Date(now.getTime() + AUTO_BLOCK_DURATION_MS);
}

/** AC-8: active until an admin ends it or its end time passes. */
export function blockStatus(
  block: { endedAt: Date | null; endsAt: Date | null },
  now: Date,
): BlockStatus {
  if (block.endedAt !== null) {
    return 'ended';
  }
  return block.endsAt === null || block.endsAt > now ? 'active' : 'ended';
}

/** AC-5: an end time, when given, must still be ahead. */
export function checkManualBlock(input: { endsAt: string | undefined; now: Date }): FieldIssue[] {
  if (input.endsAt === undefined || Date.parse(input.endsAt) > input.now.getTime()) {
    return [];
  }
  return [{ field: 'endsAt', message: 'must be in the future' }];
}
