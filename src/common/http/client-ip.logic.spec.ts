import { isProxySecretValid, resolveClientIp, type ClientIpInput } from './client-ip.logic.js';

const SECRET = 'web-proxy-secret-at-least-32-characters';
const VISITOR = '203.0.113.10';
const VERCEL = '198.51.100.7';

function input(overrides: Partial<ClientIpInput> = {}): ClientIpInput {
  return {
    forwardedFor: undefined,
    clientIp: undefined,
    proxySecret: undefined,
    socketAddress: '10.0.0.5',
    expectedSecret: SECRET,
    ...overrides,
  };
}

describe('resolveClientIp (M2-12)', () => {
  it('trusts the client-IP header when the proxy secret is right (AC-1)', () => {
    const result = resolveClientIp(
      input({ proxySecret: SECRET, clientIp: VISITOR, forwardedFor: `${VISITOR}, ${VERCEL}` }),
    );

    expect(result).toEqual({ ip: VISITOR, secretRejected: false });
  });

  it('accepts an IPv6 visitor address with the right secret (AC-1)', () => {
    const result = resolveClientIp(input({ proxySecret: SECRET, clientIp: ' 2001:db8::1 ' }));

    expect(result.ip).toBe('2001:db8::1');
  });

  it('ignores both headers without the secret and uses the last forwarded address (AC-2)', () => {
    const result = resolveClientIp(
      input({ clientIp: '1.2.3.4', forwardedFor: `1.2.3.4, ${VERCEL}` }),
    );

    expect(result).toEqual({ ip: VERCEL, secretRejected: false });
  });

  it('ignores the client-IP header with a wrong secret and flags it (AC-2)', () => {
    const result = resolveClientIp(
      input({ proxySecret: 'wrong-secret', clientIp: '1.2.3.4', forwardedFor: VERCEL }),
    );

    expect(result).toEqual({ ip: VERCEL, secretRejected: true });
  });

  it('flags a sent secret when the API has none configured (AC-2, AC-7)', () => {
    const result = resolveClientIp(
      input({ expectedSecret: undefined, proxySecret: SECRET, clientIp: '1.2.3.4' }),
    );

    expect(result).toEqual({ ip: '10.0.0.5', secretRejected: true });
  });

  it.each([
    ['empty', ''],
    ['a list', `${VISITOR}, 1.2.3.4`],
    ['text', 'not-an-ip'],
    ['missing', undefined],
  ])('falls back when the client-IP header is %s (AC-3)', (_label, clientIp) => {
    const result = resolveClientIp(input({ proxySecret: SECRET, clientIp, forwardedFor: VERCEL }));

    expect(result).toEqual({ ip: VERCEL, secretRejected: false });
  });

  it('uses the connection address without forwarding headers (AC-6)', () => {
    expect(resolveClientIp(input()).ip).toBe('10.0.0.5');
  });

  it('uses the connection address when the last forwarded entry is not an IP (AC-6)', () => {
    expect(resolveClientIp(input({ forwardedFor: '1.2.3.4, junk' })).ip).toBe('10.0.0.5');
  });

  it('reads the first value when a header arrives as an array', () => {
    const result = resolveClientIp(input({ proxySecret: [SECRET], clientIp: [VISITOR] }));

    expect(result.ip).toBe(VISITOR);
  });
});

describe('isProxySecretValid (M2-12)', () => {
  it('accepts only the exact configured secret', () => {
    expect(isProxySecretValid(SECRET, SECRET)).toBe(true);
    expect(isProxySecretValid(`${SECRET}x`, SECRET)).toBe(false);
    expect(isProxySecretValid('', SECRET)).toBe(false);
    expect(isProxySecretValid(undefined, SECRET)).toBe(false);
    expect(isProxySecretValid(SECRET, undefined)).toBe(false);
  });
});
