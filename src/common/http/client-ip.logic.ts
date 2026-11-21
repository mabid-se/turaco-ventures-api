import { createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';

/**
 * Who is the visitor? (spec M2-12)
 *
 * A website request travels browser -> Vercel rewrite -> Render's proxy -> API,
 * so `x-forwarded-for` holds "visitor, Vercel". Anyone can call the Render URL
 * directly and put a fake address at the front, so only two values are safe:
 * - the website's own client-IP header, when it carries the shared secret;
 * - otherwise the last `x-forwarded-for` entry, which Render adds itself.
 */
export const CLIENT_IP_HEADER = 'x-turaco-client-ip';
export const PROXY_SECRET_HEADER = 'x-turaco-proxy-secret';
export const FORWARDED_FOR_HEADER = 'x-forwarded-for';

export type ClientIpInput = {
  forwardedFor: unknown;
  clientIp: unknown;
  proxySecret: unknown;
  /** The address of the direct connection (Render's proxy in production). */
  socketAddress: string | undefined;
  /** `WEB_PROXY_SECRET`; undefined when not configured. */
  expectedSecret: string | undefined;
};

export type ClientIpResult = {
  ip: string | undefined;
  /** A secret was sent but it is not the configured one: worth a warning. */
  secretRejected: boolean;
};

function firstHeaderValue(value: unknown): string | undefined {
  const first = Array.isArray(value) ? (value as unknown[])[0] : value;
  return typeof first === 'string' ? first.trim() : undefined;
}

function asSingleIp(value: string | undefined): string | undefined {
  return value !== undefined && isIP(value) !== 0 ? value : undefined;
}

/** The last `x-forwarded-for` entry: the caller Render saw. */
function lastForwardedAddress(forwardedFor: unknown): string | undefined {
  const entries = firstHeaderValue(forwardedFor)?.split(',') ?? [];
  return asSingleIp(entries.at(-1)?.trim());
}

/**
 * Constant-time comparison, so the answer time does not reveal how much of a
 * guessed secret was right. Hashing first gives both sides the same length.
 */
export function isProxySecretValid(sent: unknown, expected: string | undefined): boolean {
  const value = firstHeaderValue(sent);
  if (value === undefined || value.length === 0 || expected === undefined) {
    return false;
  }
  const digest = (text: string): Buffer => createHash('sha256').update(text).digest();
  return timingSafeEqual(digest(value), digest(expected));
}

export function resolveClientIp(input: ClientIpInput): ClientIpResult {
  const secretSent = firstHeaderValue(input.proxySecret) !== undefined;
  const secretValid = isProxySecretValid(input.proxySecret, input.expectedSecret);
  const fallback = lastForwardedAddress(input.forwardedFor) ?? input.socketAddress;
  const trusted = secretValid ? asSingleIp(firstHeaderValue(input.clientIp)) : undefined;

  return { ip: trusted ?? fallback, secretRejected: secretSent && !secretValid };
}
