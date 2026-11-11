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

/** `/public/staff-invites/<token>/accept` -> `/public/staff-invites/[token]/accept`. */
const STAFF_INVITE_TOKEN_PATTERN = /(\/public\/staff-invites\/)[^/]+/;

/** A staff invite token is a password: the log never keeps its value. */
export function maskSensitivePath(path: string): string {
  return path.replace(STAFF_INVITE_TOKEN_PATTERN, '$1[token]');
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
