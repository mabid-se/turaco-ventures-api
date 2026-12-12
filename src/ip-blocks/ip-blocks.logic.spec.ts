import {
  AUTO_BLOCK_REASON,
  autoBlockEnd,
  blockStatus,
  checkManualBlock,
  isPrivateAddress,
  recentRefusalsSince,
  refusalPath,
  refusalReasonFor,
  shouldAutoBlock,
} from './ip-blocks.logic.js';

const NOW = new Date('2026-12-13T10:00:00.000Z');

describe('refusalReasonFor (M7-09 AC-1, Q2 B)', () => {
  it.each([
    [429, '/api/v1/public/quote-requests', undefined, 'rate_limit'],
    [429, '/api/auth/sign-in/email', undefined, 'auth_rate_limit'],
    [429, '/api/auth', undefined, 'auth_rate_limit'],
    [400, '/api/v1/public/contact', 'turnstile', 'turnstile'],
  ] as const)('a %s on %s is a refusal: %s', (status, path, marked, reason) => {
    expect(refusalReasonFor({ status, path, marked })).toBe(reason);
  });

  it.each([
    [200, '/api/v1/public/trips', undefined],
    [400, '/api/v1/public/contact', undefined],
    [403, '/api/v1/admin/leads', undefined],
    [404, '/api/v1/public/trips/unknown', undefined],
    [401, '/api/auth/sign-in/email', undefined],
    [400, '/api/v1/public/contact', 'something-else'],
  ] as const)('a %s on %s is not a refusal', (status, path, marked) => {
    expect(refusalReasonFor({ status, path, marked })).toBeNull();
  });

  it('does not mistake a path that only starts like the auth routes', () => {
    expect(refusalReasonFor({ status: 429, path: '/api/authors' })).toBe('rate_limit');
  });
});

describe('refusalPath', () => {
  it('drops the query string, so no token or search reaches the table', () => {
    expect(refusalPath('/api/auth/verify-email?token=abc&callbackURL=%2F')).toBe(
      '/api/auth/verify-email',
    );
    expect(refusalPath('/api/v1/public/trips')).toBe('/api/v1/public/trips');
  });

  it('keeps at most 500 characters', () => {
    expect(refusalPath(`/${'a'.repeat(600)}`)).toHaveLength(500);
  });
});

describe('isPrivateAddress (M7-09 AC-4)', () => {
  it.each([
    '10.27.173.133',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.10',
    '127.0.0.1',
    '169.254.10.1',
    '100.64.0.1',
    '0.0.0.0',
    '::1',
    '::',
    'fd12:3456::1',
    'fe80::1',
    '::ffff:127.0.0.1',
    '::ffff:10.0.0.5',
    'not-an-ip',
    '',
  ])('%s is private, internal or unreadable: never blocked', (ip) => {
    expect(isPrivateAddress(ip)).toBe(true);
  });

  it.each([
    '39.32.0.1',
    '119.160.0.1',
    '203.0.113.50',
    '172.32.0.1',
    '2400:adc0::1',
    '::ffff:39.32.0.1',
  ])('%s is a public address', (ip) => {
    expect(isPrivateAddress(ip)).toBe(false);
  });
});

describe('shouldAutoBlock (M7-09 AC-2, Q1 A)', () => {
  it('blocks a public address at 20 refusals in the window', () => {
    expect(shouldAutoBlock({ ip: '203.0.113.50', recentRefusals: 19 })).toBe(false);
    expect(shouldAutoBlock({ ip: '203.0.113.50', recentRefusals: 20 })).toBe(true);
    expect(shouldAutoBlock({ ip: '203.0.113.50', recentRefusals: 35 })).toBe(true);
  });

  it('never blocks a private address or an unknown one (AC-4)', () => {
    expect(shouldAutoBlock({ ip: '10.27.173.133', recentRefusals: 500 })).toBe(false);
    expect(shouldAutoBlock({ ip: undefined, recentRefusals: 500 })).toBe(false);
  });

  it('counts refusals from the last 10 minutes and blocks for 1 hour', () => {
    expect(recentRefusalsSince(NOW).toISOString()).toBe('2026-12-13T09:50:00.000Z');
    expect(autoBlockEnd(NOW).toISOString()).toBe('2026-12-13T11:00:00.000Z');
    expect(AUTO_BLOCK_REASON).toBe('20 refused requests in 10 minutes');
  });
});

describe('blockStatus (M7-09 AC-8)', () => {
  it('is active until it is ended or its end time passes', () => {
    const later = new Date('2026-12-13T11:00:00.000Z');
    expect(blockStatus({ endedAt: null, endsAt: later }, NOW)).toBe('active');
    expect(blockStatus({ endedAt: null, endsAt: null }, NOW)).toBe('active');
    expect(blockStatus({ endedAt: null, endsAt: NOW }, NOW)).toBe('ended');
    expect(blockStatus({ endedAt: NOW, endsAt: null }, later)).toBe('ended');
  });
});

describe('checkManualBlock (M7-09 AC-5)', () => {
  it('takes an end time in the future, or none', () => {
    expect(checkManualBlock({ endsAt: undefined, now: NOW })).toEqual([]);
    expect(checkManualBlock({ endsAt: '2026-12-14T10:00:00.000Z', now: NOW })).toEqual([]);
  });

  it('refuses an end time that has already passed', () => {
    expect(checkManualBlock({ endsAt: '2026-12-13T09:00:00.000Z', now: NOW })).toEqual([
      { field: 'endsAt', message: 'must be in the future' },
    ]);
  });
});
