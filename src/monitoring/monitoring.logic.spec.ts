import {
  buildInitOptions,
  buildRequestTags,
  redactText,
  REDACTED,
  reportingStatusMessage,
  resolveReportingSettings,
  routePatternOf,
  scrubEvent,
  shouldReportStatus,
  type ScrubbableEvent,
} from './monitoring.logic.js';

const DSN = 'https://public-key@o123.ingest.sentry.io/456';

describe('resolveReportingSettings (AC-1)', () => {
  it('turns reporting off when no DSN is set', () => {
    expect(resolveReportingSettings({ nodeEnv: 'test' })).toBeNull();
    expect(resolveReportingSettings({ nodeEnv: 'production', release: 'abc123' })).toBeNull();
  });

  it('turns reporting on with the environment and release when a DSN is set (AC-4)', () => {
    expect(
      resolveReportingSettings({ dsn: DSN, nodeEnv: 'production', release: 'abc123' }),
    ).toEqual({ dsn: DSN, environment: 'production', release: 'abc123' });
    expect(resolveReportingSettings({ dsn: DSN, nodeEnv: 'development' })).toEqual({
      dsn: DSN,
      environment: 'development',
    });
  });

  it('says in one log line whether reporting is on, never showing the DSN', () => {
    expect(reportingStatusMessage(true)).toBe('Error reporting on');
    expect(reportingStatusMessage(false)).toBe('Error reporting off (no SENTRY_DSN)');
  });
});

describe('shouldReportStatus (AC-2, AC-3)', () => {
  it.each([500, 502, 503, 504])('reports %i', (status) => {
    expect(shouldReportStatus(status)).toBe(true);
  });

  it.each([200, 400, 401, 403, 404, 409, 429, 499])('does not report %i', (status) => {
    expect(shouldReportStatus(status)).toBe(false);
  });
});

describe('buildInitOptions (AC-4, AC-5)', () => {
  it('passes the DSN, environment and release, with personal data and tracing off', () => {
    const options = buildInitOptions({ dsn: DSN, environment: 'production', release: 'abc123' });

    expect(options).toMatchObject({
      dsn: DSN,
      environment: 'production',
      release: 'abc123',
      sendDefaultPii: false,
      includeLocalVariables: false,
    });
    expect(options).not.toHaveProperty('tracesSampleRate');
    expect(options.beforeSend).toBe(scrubEvent);
    expect(options.beforeBreadcrumb()).toBeNull();
  });

  it('leaves the release out when there is none', () => {
    const options = buildInitOptions({ dsn: DSN, environment: 'development' });

    expect(options).not.toHaveProperty('release');
  });
});

describe('buildRequestTags and routePatternOf (AC-4)', () => {
  it('tags method, route pattern, status and request id', () => {
    expect(
      buildRequestTags({
        method: 'GET',
        route: '/api/v1/admin/trips/:id',
        status: 500,
        requestId: 'req-1',
      }),
    ).toEqual({
      method: 'GET',
      route: '/api/v1/admin/trips/:id',
      status: '500',
      request_id: 'req-1',
    });
  });

  it('leaves the request id out when the answer has none', () => {
    expect(buildRequestTags({ method: 'POST', route: 'unknown', status: 503 })).toEqual({
      method: 'POST',
      route: 'unknown',
      status: '503',
    });
  });

  it('reads the matched route pattern, never the real path', () => {
    expect(routePatternOf({ path: '/api/v1/admin/trips/:id' })).toBe('/api/v1/admin/trips/:id');
    expect(routePatternOf(undefined)).toBe('unknown');
    expect(routePatternOf({ path: /regex/ })).toBe('unknown');
  });
});

describe('redactText (AC-5)', () => {
  it('redacts connection strings and URLs that carry a password', () => {
    expect(
      redactText('connect failed postgresql://app:secret@db-host/turaco?sslmode=require now'),
    ).toBe(`connect failed ${REDACTED} now`);
    expect(redactText('at postgres://db-host:5432/turaco_dev')).toBe(`at ${REDACTED}`);
    expect(redactText('fetch https://user:pass@api.example.com/x failed')).toBe(
      `fetch ${REDACTED} failed`,
    );
  });

  it('redacts email addresses', () => {
    expect(redactText('Unique failed for ayesha.khan+1@example.com, sorry')).toBe(
      `Unique failed for ${REDACTED}, sorry`,
    );
  });

  it('keeps ordinary text and plain web addresses', () => {
    const text = 'Cannot read properties of undefined (see https://docs.example.com/page)';
    expect(redactText(text)).toBe(text);
  });
});

describe('scrubEvent (AC-5, AC-7)', () => {
  function fullEvent(): ScrubbableEvent {
    return {
      message: 'mail to sara@example.com failed',
      exception: {
        values: [{ type: 'Error', value: 'postgresql://app:secret@db/turaco refused' }, {}],
      },
      request: { url: '/api/v1/me?q=0300', cookies: { session: 'x' }, headers: { a: 'b' } },
      user: { id: 'user-1', email: 'sara@example.com', ip_address: '1.2.3.4' },
      breadcrumbs: [{ message: 'GET /api/v1/me' }],
      transaction: 'GET /q/abc123',
      tags: { route: '/api/v1/health' },
    };
  }

  it('drops request data, the user, breadcrumbs and the raw transaction', () => {
    const scrubbed = scrubEvent(fullEvent());

    expect(scrubbed).not.toHaveProperty('request');
    expect(scrubbed).not.toHaveProperty('user');
    expect(scrubbed).not.toHaveProperty('breadcrumbs');
    expect(scrubbed).not.toHaveProperty('transaction');
    expect(scrubbed.tags).toEqual({ route: '/api/v1/health' });
  });

  it('redacts the message and every exception value', () => {
    const scrubbed = scrubEvent(fullEvent());

    expect(scrubbed.message).toBe(`mail to ${REDACTED} failed`);
    expect(scrubbed.exception?.values?.[0]?.value).toBe(`${REDACTED} refused`);
    expect(scrubbed.exception?.values?.[1]).toEqual({});
  });

  it('scrubs an error from outside any request the same way (AC-7)', () => {
    const scrubbed = scrubEvent({
      exception: { values: [{ type: 'Error', value: 'send to ali@example.com failed' }] },
      breadcrumbs: [{ message: 'x' }],
    });

    expect(scrubbed).toEqual({
      exception: { values: [{ type: 'Error', value: `send to ${REDACTED} failed` }] },
    });
  });
});
