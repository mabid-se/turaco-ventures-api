import { Logger } from '@nestjs/common';
import type { AppConfigService } from '../config/app-config.service.js';
import {
  clearAuthEmails,
  createAuthEmailSender,
  getAuthEmails,
  type AuthEmailSenderOptions,
} from './auth-email.js';
import { GMAIL_REQUEST_TIMEOUT_MS, GMAIL_SEND_URL, GOOGLE_TOKEN_URL } from './gmail-client.js';

const SECRETS = {
  clientSecret: 'client-secret-456',
  refreshToken: 'refresh-token-789',
  accessToken: 'ya29.access-token',
  token: 'single-use-token-abc',
  url: 'https://turacoventures.vercel.app/api/auth/verify-email?token=single-use-token-abc',
  to: 'amna.siddiqui@example.com',
};

const link = { to: SECRETS.to, url: SECRETS.url, token: SECRETS.token };

type ConfigValues = {
  nodeEnv: 'development' | 'test' | 'production';
  gmailClientId?: string;
  gmailClientSecret?: string;
  gmailRefreshToken?: string;
  emailFrom?: string;
};

function configFor(overrides: Partial<ConfigValues> = {}): AppConfigService {
  const values: ConfigValues = {
    nodeEnv: 'production',
    gmailClientId: 'client-id-123',
    gmailClientSecret: SECRETS.clientSecret,
    gmailRefreshToken: SECRETS.refreshToken,
    emailFrom: 'Turaco Ventures <turacoventures@gmail.com>',
    ...overrides,
  };
  return values as unknown as AppConfigService;
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const tokenOk = () => jsonResponse(200, { access_token: SECRETS.accessToken, expires_in: 3600 });
const sendOk = () => jsonResponse(200, { id: 'msg-1', labelIds: ['SENT'] });

function decodeRaw(init: RequestInit | undefined): string {
  const { raw } = JSON.parse(String(init?.body)) as { raw: string };
  return Buffer.from(raw, 'base64url').toString('utf8');
}

describe('createAuthEmailSender (M2-11)', () => {
  const fetchMock = vi.fn<typeof fetch>();
  let logged: { error: string[]; warn: string[]; debug: string[] };
  let clock: number;

  const build = (config = configFor(), options: AuthEmailSenderOptions = {}) =>
    createAuthEmailSender(config, { now: () => clock, ...options });

  beforeEach(() => {
    clock = 1_000_000;
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    logged = { error: [], warn: [], debug: [] };
    for (const level of ['error', 'warn', 'debug'] as const) {
      vi.spyOn(Logger.prototype, level).mockImplementation((message: unknown) => {
        logged[level].push(String(message));
      });
    }
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    clearAuthEmails();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    // AC-6: nothing secret is ever logged, in any test. A throw here fails the test.
    const all = [...logged.error, ...logged.warn, ...logged.debug].join('\n');
    const leaked = Object.entries(SECRETS).filter(([, secret]) => all.includes(secret));
    if (leaked.length > 0) {
      throw new Error(`Secret logged: ${leaked.map(([name]) => name).join(', ')}`);
    }
  });

  describe('AC-1 sent through Gmail', () => {
    it('swaps the refresh token for an access token, then sends with the Gmail API', async () => {
      fetchMock.mockResolvedValueOnce(tokenOk()).mockResolvedValueOnce(sendOk());

      await build().sendVerificationEmail(link);

      expect(fetchMock).toHaveBeenCalledTimes(2);
      const [tokenUrl, tokenInit] = fetchMock.mock.calls[0];
      expect(tokenUrl).toBe(GOOGLE_TOKEN_URL);
      expect(tokenInit?.method).toBe('POST');
      const form = new URLSearchParams(String(tokenInit?.body));
      expect(Object.fromEntries(form)).toEqual({
        client_id: 'client-id-123',
        client_secret: SECRETS.clientSecret,
        refresh_token: SECRETS.refreshToken,
        grant_type: 'refresh_token',
      });

      const [sendUrl, sendInit] = fetchMock.mock.calls[1];
      expect(sendUrl).toBe(GMAIL_SEND_URL);
      expect(sendInit?.method).toBe('POST');
      expect(new Headers(sendInit?.headers).get('authorization')).toBe(
        `Bearer ${SECRETS.accessToken}`,
      );
      const mime = decodeRaw(sendInit);
      expect(mime).toContain(`To: ${SECRETS.to}`);
      expect(mime).toContain('From: Turaco Ventures <turacoventures@gmail.com>');
      expect(mime).toContain('Subject: Verify your email address');
      expect(logged.debug).toContain('Auth email sent (verification)');
      expect(logged.error).toEqual([]);
    });

    it('sends the reset and staff invite emails the same way', async () => {
      fetchMock
        .mockResolvedValueOnce(tokenOk())
        .mockResolvedValueOnce(sendOk())
        .mockResolvedValueOnce(sendOk());
      const sender = build();

      await sender.sendResetPasswordEmail(link);
      await sender.sendStaffInviteEmail({ ...link, expiresAt: new Date('2026-11-27T10:00:00Z') });

      expect(decodeRaw(fetchMock.mock.calls[1][1])).toContain('Subject: Reset your password');
      expect(fetchMock.mock.calls[2][0]).toBe(GMAIL_SEND_URL);
      expect(logged.debug).toEqual(['Auth email sent (reset)', 'Auth email sent (staff-invite)']);
    });
  });

  describe('AC-3 no header injection', () => {
    it('sends nothing and logs invalid message when a header has a line break', async () => {
      await build().sendVerificationEmail({ ...link, to: `${SECRETS.to}\r\nBcc: x@example.com` });

      expect(fetchMock).not.toHaveBeenCalled();
      expect(logged.error).toEqual(['Auth email failed to send (verification): invalid message']);
    });
  });

  describe('AC-4 one access token is reused', () => {
    it('reuses the token until 1 minute before it expires', async () => {
      fetchMock
        .mockResolvedValueOnce(tokenOk())
        .mockResolvedValueOnce(sendOk())
        .mockResolvedValueOnce(sendOk())
        .mockResolvedValueOnce(tokenOk())
        .mockResolvedValueOnce(sendOk());
      const sender = build();

      await sender.sendVerificationEmail(link);
      clock += 3_600_000 - 60_001;
      await sender.sendVerificationEmail(link);
      clock += 1;
      await sender.sendVerificationEmail(link);

      const urls = fetchMock.mock.calls.map(([url]) => url);
      expect(urls).toEqual([
        GOOGLE_TOKEN_URL,
        GMAIL_SEND_URL,
        GMAIL_SEND_URL,
        GOOGLE_TOKEN_URL,
        GMAIL_SEND_URL,
      ]);
    });

    it('gets a new token and retries once when Gmail answers 401', async () => {
      fetchMock
        .mockResolvedValueOnce(tokenOk())
        .mockResolvedValueOnce(
          jsonResponse(401, { error: { code: 401, status: 'UNAUTHENTICATED' } }),
        )
        .mockResolvedValueOnce(tokenOk())
        .mockResolvedValueOnce(sendOk());

      await build().sendVerificationEmail(link);

      expect(fetchMock).toHaveBeenCalledTimes(4);
      expect(logged.error).toEqual([]);
      expect(logged.debug).toContain('Auth email sent (verification)');
    });

    it('gives up after one retry', async () => {
      const unauthorized = () =>
        jsonResponse(401, { error: { code: 401, status: 'UNAUTHENTICATED' } });
      fetchMock
        .mockResolvedValueOnce(tokenOk())
        .mockResolvedValueOnce(unauthorized())
        .mockResolvedValueOnce(tokenOk())
        .mockResolvedValueOnce(unauthorized());

      await build().sendVerificationEmail(link);

      expect(fetchMock).toHaveBeenCalledTimes(4);
      expect(logged.error).toEqual([
        'Auth email failed to send (verification): gmail send failed (401 UNAUTHENTICATED)',
      ]);
    });
  });

  describe('AC-5 sign-up never hangs', () => {
    it('gives every call to Google a 10-second time limit', async () => {
      fetchMock.mockResolvedValueOnce(tokenOk()).mockResolvedValueOnce(sendOk());

      await build().sendVerificationEmail(link);

      expect(GMAIL_REQUEST_TIMEOUT_MS).toBe(10_000);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      for (const [, init] of fetchMock.mock.calls) {
        expect(init?.signal).toBeInstanceOf(AbortSignal);
      }
    });

    it('logs timeout when Google does not answer in time', async () => {
      fetchMock.mockImplementation(
        (_url, init) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
          }),
      );

      await build(configFor(), { timeoutMs: 20 }).sendVerificationEmail(link);

      expect(logged.error).toEqual(['Auth email failed to send (verification): timeout']);
    });
  });

  describe('AC-6 failures are logged, the request still works', () => {
    it.each([
      [
        'a dead refresh token',
        () => [jsonResponse(400, { error: 'invalid_grant', error_description: 'Bad Request' })],
        'token refresh failed (400 invalid_grant)',
      ],
      [
        'an unreadable token answer',
        () => [jsonResponse(200, { unexpected: true })],
        'token refresh failed (200 invalid response)',
      ],
      [
        'a missing permission',
        () => [
          tokenOk(),
          jsonResponse(403, {
            error: {
              code: 403,
              status: 'PERMISSION_DENIED',
              errors: [{ reason: 'insufficientPermissions' }],
            },
          }),
        ],
        'gmail send failed (403 insufficientPermissions)',
      ],
      [
        'the daily limit',
        () => [
          tokenOk(),
          jsonResponse(429, { error: { code: 429, status: 'RESOURCE_EXHAUSTED' } }),
        ],
        'gmail send failed (429 RESOURCE_EXHAUSTED)',
      ],
      [
        'an answer that is not JSON',
        () => [tokenOk(), new Response('<html>Bad gateway</html>', { status: 502 })],
        'gmail send failed (502 unknown)',
      ],
    ])('logs one line for %s and does not throw', async (_name, responses, reason) => {
      for (const response of responses()) {
        fetchMock.mockResolvedValueOnce(response);
      }

      await expect(build().sendVerificationEmail(link)).resolves.toBeUndefined();

      expect(logged.error).toEqual([`Auth email failed to send (verification): ${reason}`]);
    });

    it('logs network error when Google cannot be reached', async () => {
      fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));

      await expect(build().sendVerificationEmail(link)).resolves.toBeUndefined();

      expect(logged.error).toEqual(['Auth email failed to send (verification): network error']);
    });
  });

  describe('AC-7 missing settings in development', () => {
    it.each(['gmailClientId', 'gmailClientSecret', 'gmailRefreshToken', 'emailFrom'] as const)(
      'skips the email with a warning when %s is missing',
      async (missing) => {
        const config = configFor({ nodeEnv: 'development', [missing]: undefined });

        await build(config).sendVerificationEmail(link);

        expect(fetchMock).not.toHaveBeenCalled();
        expect(logged.warn).toEqual([
          'Auth email skipped: GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN or EMAIL_FROM is not configured',
        ]);
      },
    );
  });

  describe('AC-8 test mode unchanged', () => {
    it('records the email in the outbox and never calls Google', async () => {
      await build(configFor({ nodeEnv: 'test' })).sendVerificationEmail(link);

      expect(fetchMock).not.toHaveBeenCalled();
      expect(getAuthEmails('verification')).toEqual([
        expect.objectContaining({ kind: 'verification', to: SECRETS.to, url: SECRETS.url }),
      ]);
    });
  });
});
