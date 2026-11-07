/**
 * Pure pieces of the Cloudflare Turnstile check. The HTTP call lives in
 * `turnstile.service.ts`; these functions are easy to test without a network.
 */

export const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export type TurnstileResult = {
  success: boolean;
  errorCodes: string[];
};

export type TurnstileRequestBodyInput = {
  secret: string;
  token: string;
  remoteIp?: string;
};

export function buildTurnstileRequestBody(input: TurnstileRequestBodyInput): URLSearchParams {
  const body = new URLSearchParams();
  body.set('secret', input.secret);
  body.set('response', input.token);

  if (input.remoteIp !== undefined && input.remoteIp.length > 0) {
    body.set('remoteip', input.remoteIp);
  }

  return body;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Read Cloudflare's answer; an unexpected body always fails closed. */
export function parseTurnstileResponse(payload: unknown): TurnstileResult {
  if (!isRecord(payload) || typeof payload.success !== 'boolean') {
    return { success: false, errorCodes: ['invalid-response'] };
  }

  const rawCodes = payload['error-codes'];
  const errorCodes = Array.isArray(rawCodes)
    ? rawCodes.filter((code): code is string => typeof code === 'string')
    : [];

  return { success: payload.success, errorCodes };
}

/**
 * Local development and the HTTP tests may run without a Turnstile secret.
 * Production never skips: a missing secret fails closed.
 */
export function shouldSkipTurnstile(input: {
  secret: string | undefined;
  isProduction: boolean;
}): boolean {
  const hasSecret = input.secret !== undefined && input.secret.length > 0;
  return !hasSecret && !input.isProduction;
}
