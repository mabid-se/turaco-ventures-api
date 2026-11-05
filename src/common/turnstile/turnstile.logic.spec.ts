import {
  buildTurnstileRequestBody,
  parseTurnstileResponse,
  shouldSkipTurnstile,
} from './turnstile.logic.js';

describe('buildTurnstileRequestBody', () => {
  it('sends the secret, the token and the visitor ip', () => {
    const body = buildTurnstileRequestBody({
      secret: 'secret-value',
      token: 'token-value',
      remoteIp: '203.0.113.10',
    });

    expect(body.get('secret')).toBe('secret-value');
    expect(body.get('response')).toBe('token-value');
    expect(body.get('remoteip')).toBe('203.0.113.10');
  });

  it('omits remoteip when the address is unknown', () => {
    const body = buildTurnstileRequestBody({ secret: 'secret-value', token: 'token-value' });

    expect(body.has('remoteip')).toBe(false);
  });
});

describe('parseTurnstileResponse', () => {
  it('reads a successful verification', () => {
    expect(parseTurnstileResponse({ success: true, 'error-codes': [] })).toEqual({
      success: true,
      errorCodes: [],
    });
  });

  it('reads the error codes of a failed verification', () => {
    expect(
      parseTurnstileResponse({ success: false, 'error-codes': ['invalid-input-response'] }),
    ).toEqual({ success: false, errorCodes: ['invalid-input-response'] });
  });

  it('fails closed on an unexpected payload', () => {
    expect(parseTurnstileResponse({ message: 'nope' })).toEqual({
      success: false,
      errorCodes: ['invalid-response'],
    });
  });
});

describe('shouldSkipTurnstile', () => {
  it('skips only outside production when no secret is configured', () => {
    expect(shouldSkipTurnstile({ secret: undefined, isProduction: false })).toBe(true);
    expect(shouldSkipTurnstile({ secret: '', isProduction: false })).toBe(true);
    expect(shouldSkipTurnstile({ secret: undefined, isProduction: true })).toBe(false);
    expect(shouldSkipTurnstile({ secret: 'secret-value', isProduction: false })).toBe(false);
  });
});
