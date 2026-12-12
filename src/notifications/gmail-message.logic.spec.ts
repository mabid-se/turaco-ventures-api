import {
  buildGmailRaw,
  describeSendFailure,
  GmailRequestError,
  InvalidEmailMessageError,
  isTokenFresh,
  parseTokenResponse,
  readGoogleErrorReason,
} from './gmail-message.logic.js';

const message = {
  from: 'Turaco Ventures <turacoventures@gmail.com>',
  to: 'amna.siddiqui@example.com',
  subject: 'Verify your email address',
  text: 'Click the link to verify your email address: https://turacoventures.vercel.app/x',
};

/** Decode the base64url message and split it into headers and body. */
function decode(raw: string): { headers: string; body: string; mime: string } {
  const mime = Buffer.from(raw, 'base64url').toString('utf8');
  const [headers, body] = mime.split('\r\n\r\n');
  return { headers, body: Buffer.from(body.replace(/\r\n/g, ''), 'base64').toString('utf8'), mime };
}

describe('buildGmailRaw (AC-2)', () => {
  it('builds a plain-text UTF-8 email with CRLF line endings', () => {
    const { headers, body } = decode(buildGmailRaw(message));

    expect(headers.split('\r\n')).toEqual([
      'From: Turaco Ventures <turacoventures@gmail.com>',
      'To: amna.siddiqui@example.com',
      'Subject: Verify your email address',
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
    ]);
    expect(body).toBe(message.text);
  });

  it('encodes a non-English subject so it still shows correctly', () => {
    const subject = 'Āp ka safar ✈ تصدیق';
    const { headers } = decode(buildGmailRaw({ ...message, subject }));
    const encoded = /^Subject: =\?UTF-8\?B\?(.+)\?=$/m.exec(headers);

    expect(encoded).not.toBeNull();
    expect(Buffer.from(encoded?.[1] ?? '', 'base64').toString('utf8')).toBe(subject);
  });

  it('keeps the body readable in any language and wraps base64 lines at 76 characters', () => {
    const text = 'سلام! '.repeat(40);
    const { body, mime } = decode(buildGmailRaw({ ...message, text }));

    expect(body).toBe(text);
    for (const line of mime.split('\r\n\r\n')[1].split('\r\n')) {
      expect(line.length).toBeLessThanOrEqual(76);
    }
  });

  it('returns base64url without +, / or = padding', () => {
    const raw = buildGmailRaw({ ...message, text: '??>>~~'.repeat(50) });

    expect(raw).toMatch(/^[A-Za-z0-9_-]+$/);
  });
});

describe('buildGmailRaw header injection (AC-3)', () => {
  it.each([
    ['to', 'a@example.com\r\nBcc: victim@example.com'],
    ['from', 'Turaco <x@gmail.com>\nBcc: victim@example.com'],
    ['subject', 'Hello\rBcc: victim@example.com'],
  ] as const)('refuses a line break in %s', (field, value) => {
    expect(() => buildGmailRaw({ ...message, [field]: value })).toThrow(InvalidEmailMessageError);
  });

  it('allows line breaks in the body, where they are never headers', () => {
    const { body } = decode(buildGmailRaw({ ...message, text: 'Line one\nBcc: no@example.com' }));

    expect(body).toBe('Line one\nBcc: no@example.com');
  });
});

describe('parseTokenResponse', () => {
  it('reads the access token and its lifetime', () => {
    expect(parseTokenResponse({ access_token: 'ya29.token', expires_in: 3599 })).toEqual({
      accessToken: 'ya29.token',
      expiresInSeconds: 3599,
    });
  });

  it('returns undefined for an unexpected payload', () => {
    expect(parseTokenResponse({ token: 'x' })).toBeUndefined();
    expect(parseTokenResponse(null)).toBeUndefined();
  });
});

describe('isTokenFresh (AC-4)', () => {
  const expiresAt = 1_000_000;

  it('is fresh until 60 seconds before it expires', () => {
    expect(isTokenFresh({ expiresAt, now: expiresAt - 60_001 })).toBe(true);
    expect(isTokenFresh({ expiresAt, now: expiresAt - 60_000 })).toBe(false);
    expect(isTokenFresh({ expiresAt, now: expiresAt - 59_000 })).toBe(false);
  });
});

describe('readGoogleErrorReason', () => {
  it('reads the token endpoint error code', () => {
    expect(readGoogleErrorReason({ error: 'invalid_grant', error_description: 'Bad' })).toBe(
      'invalid_grant',
    );
  });

  it('reads the Gmail API error reason, then its status', () => {
    expect(
      readGoogleErrorReason({
        error: {
          code: 403,
          status: 'PERMISSION_DENIED',
          errors: [{ reason: 'insufficientPermissions' }],
        },
      }),
    ).toBe('insufficientPermissions');
    expect(readGoogleErrorReason({ error: { code: 429, status: 'RESOURCE_EXHAUSTED' } })).toBe(
      'RESOURCE_EXHAUSTED',
    );
  });

  it('says unknown for anything else', () => {
    expect(readGoogleErrorReason('<html>')).toBe('unknown');
    expect(readGoogleErrorReason(undefined)).toBe('unknown');
  });
});

describe('describeSendFailure (AC-6)', () => {
  it('names each kind of failure in plain words', () => {
    const timeout = new DOMException('The operation was aborted due to timeout', 'TimeoutError');

    expect(describeSendFailure(new GmailRequestError('gmail send failed (429 x)'))).toBe(
      'gmail send failed (429 x)',
    );
    expect(describeSendFailure(new InvalidEmailMessageError())).toBe('invalid message');
    expect(describeSendFailure(timeout)).toBe('timeout');
    expect(describeSendFailure(new TypeError('fetch failed'))).toBe('network error');
  });
});
