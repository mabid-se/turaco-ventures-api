/**
 * Pure request-log shaping. The log entry is deliberately narrow: method,
 * path without its query string, status code, request id and duration. Bodies,
 * headers, cookies and query values (which can hold phone numbers or tokens)
 * never reach the log.
 */

export type RequestLogInput = {
  method: string;
  url: string;
  statusCode: number;
  requestId: string;
  startedAt: number;
  finishedAt: number;
};

export type RequestLogEntry = {
  method: string;
  path: string;
  statusCode: number;
  requestId: string;
  durationMs: number;
};

export function pathWithoutQuery(url: string): string {
  const queryStart = url.indexOf('?');
  return queryStart === -1 ? url : url.slice(0, queryStart);
}

/**
 * Path segments that carry a token, which works like a password: staff invites
 * (`/public/staff-invites/<token>/accept`), quotation share links
 * (`/public/quotes/<token>`) and password reset links
 * (`/api/auth/reset-password/<token>`). The log shows `[token]` instead.
 */
const TOKEN_PATH_PATTERNS = [
  /(\/public\/staff-invites\/)[^/]+/,
  /(\/public\/quotes\/)[^/]+/,
  /(\/api\/auth\/reset-password\/)[^/]+/,
];

/** The log never keeps a token's value (M7-05 AC-1, AC-2). */
export function maskSensitivePath(path: string): string {
  return TOKEN_PATH_PATTERNS.reduce(
    (masked, pattern) => masked.replace(pattern, '$1[token]'),
    path,
  );
}

export function buildRequestLogEntry(input: RequestLogInput): RequestLogEntry {
  return {
    method: input.method,
    path: maskSensitivePath(pathWithoutQuery(input.url)),
    statusCode: input.statusCode,
    requestId: input.requestId,
    durationMs: Math.max(0, Math.round(input.finishedAt - input.startedAt)),
  };
}

export function formatRequestLogEntry(entry: RequestLogEntry): string {
  return `${entry.method} ${entry.path} ${entry.statusCode} ${entry.durationMs}ms requestId=${entry.requestId}`;
}
