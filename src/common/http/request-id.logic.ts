import { randomUUID } from 'node:crypto';

/**
 * A request id lets one user report ("my request failed") be traced through the
 * server logs. It is also the only value the client may influence, so it is
 * checked strictly: no spaces, newlines or markup that could forge a log line.
 */
export const REQUEST_ID_HEADER = 'x-request-id';
export const MAX_REQUEST_ID_LENGTH = 128;

const SAFE_REQUEST_ID = /^[A-Za-z0-9._:-]+$/;

function firstHeaderValue(value: unknown): string | undefined {
  if (typeof value === 'string') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.find((entry): entry is string => typeof entry === 'string');
  }
  return undefined;
}

/** Keep a safe client id, otherwise generate a fresh one. */
export function resolveRequestId(incoming: unknown, generate: () => string = randomUUID): string {
  const candidate = firstHeaderValue(incoming)?.trim();

  if (candidate === undefined || candidate.length === 0) {
    return generate();
  }
  if (candidate.length > MAX_REQUEST_ID_LENGTH) {
    return generate();
  }
  return SAFE_REQUEST_ID.test(candidate) ? candidate : generate();
}
