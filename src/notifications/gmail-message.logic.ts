/**
 * Pure helpers for sending auth email through the Gmail API (spec M2-11):
 * building the MIME message, reading Google's answers and naming failures.
 * No Nest, no network.
 */

export type GmailMessage = {
  from: string;
  to: string;
  subject: string;
  text: string;
};

export type TokenResponse = {
  accessToken: string;
  expiresInSeconds: number;
};

/** A header value contained a line break, which could add hidden headers. */
export class InvalidEmailMessageError extends Error {
  constructor() {
    super('invalid message');
    this.name = 'InvalidEmailMessageError';
  }
}

/** Google answered with an error; `message` is the short reason that gets logged. */
export class GmailRequestError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = 'GmailRequestError';
  }
}

/** A token is reused until this long before it expires. */
export const TOKEN_REFRESH_MARGIN_MS = 60_000;

const BASE64_LINE_LENGTH = 76;
const LINE_BREAK = /[\r\n]/;
const PRINTABLE_ASCII = /^[\x20-\x7e]*$/;

function headerValue(value: string): string {
  if (LINE_BREAK.test(value)) {
    throw new InvalidEmailMessageError();
  }
  return value;
}

/** RFC 2047 "encoded word", so a subject in any language shows correctly. */
function encodeSubject(subject: string): string {
  const safe = headerValue(subject);
  if (PRINTABLE_ASCII.test(safe)) {
    return safe;
  }
  return `=?UTF-8?B?${Buffer.from(safe, 'utf8').toString('base64')}?=`;
}

function wrapBase64(value: string): string {
  const lines: string[] = [];
  for (let start = 0; start < value.length; start += BASE64_LINE_LENGTH) {
    lines.push(value.slice(start, start + BASE64_LINE_LENGTH));
  }
  return lines.join('\r\n');
}

/** The whole email as Gmail's `raw` field: a base64url-encoded MIME message. */
export function buildGmailRaw(message: GmailMessage): string {
  const headers = [
    `From: ${headerValue(message.from)}`,
    `To: ${headerValue(message.to)}`,
    `Subject: ${encodeSubject(message.subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
  ];
  const body = wrapBase64(Buffer.from(message.text, 'utf8').toString('base64'));
  return Buffer.from(`${headers.join('\r\n')}\r\n\r\n${body}`, 'utf8').toString('base64url');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function parseTokenResponse(body: unknown): TokenResponse | undefined {
  if (!isRecord(body)) {
    return undefined;
  }
  const { access_token: accessToken, expires_in: expiresIn } = body;
  if (typeof accessToken !== 'string' || typeof expiresIn !== 'number') {
    return undefined;
  }
  return { accessToken, expiresInSeconds: expiresIn };
}

export function isTokenFresh({ expiresAt, now }: { expiresAt: number; now: number }): boolean {
  return now < expiresAt - TOKEN_REFRESH_MARGIN_MS;
}

/** The short reason in a Google error body, for the log line. */
export function readGoogleErrorReason(body: unknown): string {
  if (!isRecord(body)) {
    return 'unknown';
  }
  const { error } = body;
  if (typeof error === 'string') {
    return error;
  }
  if (!isRecord(error)) {
    return 'unknown';
  }
  const first = Array.isArray(error.errors) ? (error.errors[0] as unknown) : undefined;
  if (isRecord(first) && typeof first.reason === 'string') {
    return first.reason;
  }
  return typeof error.status === 'string' ? error.status : 'unknown';
}

/** Plain-words reason for a failed send. Never includes tokens, links or addresses. */
export function describeSendFailure(error: unknown): string {
  if (error instanceof GmailRequestError) {
    return error.message;
  }
  if (error instanceof InvalidEmailMessageError) {
    return 'invalid message';
  }
  if (error instanceof Error && error.name === 'TimeoutError') {
    return 'timeout';
  }
  return 'network error';
}
