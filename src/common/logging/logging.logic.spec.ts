import { buildRequestLogEntry, formatRequestLogEntry, pathWithoutQuery } from './logging.logic.js';

describe('request logging (pure)', () => {
  it('drops the query string so search terms and tokens never reach the log', () => {
    expect(pathWithoutQuery('/api/v1/public/trips?q=03001234567&token=abc')).toBe(
      '/api/v1/public/trips',
    );
  });

  it('keeps a path that has no query string unchanged', () => {
    expect(pathWithoutQuery('/api/v1/health')).toBe('/api/v1/health');
  });

  it('hides the staff invite token in the logged path', () => {
    const check = buildRequestLogEntry({
      method: 'GET',
      url: '/api/v1/public/staff-invites/secret-token-value',
      statusCode: 200,
      requestId: 'trace-123',
      startedAt: 1000,
      finishedAt: 1005,
    });
    const accept = buildRequestLogEntry({
      method: 'POST',
      url: '/api/v1/public/staff-invites/secret-token-value/accept',
      statusCode: 201,
      requestId: 'trace-123',
      startedAt: 1000,
      finishedAt: 1005,
    });

    expect(check.path).toBe('/api/v1/public/staff-invites/[token]');
    expect(accept.path).toBe('/api/v1/public/staff-invites/[token]/accept');
    expect(accept.path).not.toContain('secret-token-value');
  });

  it('builds an entry with method, path, status code, request id and duration', () => {
    const entry = buildRequestLogEntry({
      method: 'GET',
      url: '/api/v1/public/trips?q=hunza',
      statusCode: 200,
      requestId: 'trace-123',
      startedAt: 1000,
      finishedAt: 1012,
    });

    expect(entry).toEqual({
      method: 'GET',
      path: '/api/v1/public/trips',
      statusCode: 200,
      requestId: 'trace-123',
      durationMs: 12,
    });
  });

  it('never reports a negative duration', () => {
    const entry = buildRequestLogEntry({
      method: 'POST',
      url: '/api/v1/leads',
      statusCode: 201,
      requestId: 'trace-123',
      startedAt: 1012,
      finishedAt: 1000,
    });

    expect(entry.durationMs).toBe(0);
  });

  it('formats one readable line without request bodies or headers', () => {
    const line = formatRequestLogEntry({
      method: 'PATCH',
      path: '/api/v1/admin/leads/1',
      statusCode: 409,
      requestId: 'trace-123',
      durationMs: 7,
    });

    expect(line).toBe('PATCH /api/v1/admin/leads/1 409 7ms requestId=trace-123');
  });
});
