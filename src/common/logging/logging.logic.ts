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

export function buildRequestLogEntry(input: RequestLogInput): RequestLogEntry {
  return {
    method: input.method,
    path: pathWithoutQuery(input.url),
    statusCode: input.statusCode,
    requestId: input.requestId,
    durationMs: Math.max(0, Math.round(input.finishedAt - input.startedAt)),
  };
}

export function formatRequestLogEntry(entry: RequestLogEntry): string {
  return `${entry.method} ${entry.path} ${entry.statusCode} ${entry.durationMs}ms requestId=${entry.requestId}`;
}
