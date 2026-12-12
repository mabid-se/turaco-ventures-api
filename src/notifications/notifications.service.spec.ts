import { Logger } from '@nestjs/common';
import type { AppConfigService } from '../config/app-config.service.js';
import { GMAIL_REQUEST_TIMEOUT_MS, GMAIL_SEND_URL, GOOGLE_TOKEN_URL } from './gmail-client.js';
import type { EmailNotification, WhatsAppNotification } from './notifications.logic.js';
import {
  clearNotificationOutbox,
  createNotifier,
  getNotificationOutbox,
  type NotifierOptions,
} from './notifications.service.js';

/**
 * The Gmail sending rules moved here from the M2-11 auth email sender (M7-06
 * Q1 B): same token, retry, time limit and failure rules, now for any email.
 */

const SECRETS = {
  clientSecret: 'client-secret-456',
  refreshToken: 'refresh-token-789',
  accessToken: 'ya29.access-token',
  token: 'single-use-token-abc',
  url: 'https://turacoventures.vercel.app/api/auth/verify-email?token=single-use-token-abc',
  to: 'amna.siddiqui@example.com',
  text: 'Click the link to verify your email address: https://turacoventures.vercel.app/x',
  phone: '+923001234567',
};

const email: EmailNotification = {
  channel: 'email',
  kind: 'auth.verification',
  to: SECRETS.to,
  subject: 'Verify your email address',
  text: SECRETS.text,
  data: { url: SECRETS.url, token: SECRETS.token },
};

const sentLine = 'Notification sent (email, auth.verification)';
const failedLine = (reason: string) => `Notification failed (email, auth.verification): ${reason}`;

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

describe('createNotifier (M7-06)', () => {
  const fetchMock = vi.fn<typeof fetch>();
  let logged: { error: string[]; warn: string[]; debug: string[] };
  let clock: number;

  const build = (config = configFor(), options: NotifierOptions = {}) =>
    createNotifier(config, { now: () => clock, ...options });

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
    clearNotificationOutbox();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    // AC-6: no address, text, link or secret is ever logged. A throw here fails the test.
    const all = [...logged.error, ...logged.warn, ...logged.debug].join('\n');
    const leaked = Object.entries(SECRETS).filter(([, secret]) => all.includes(secret));
    if (leaked.length > 0) {
      throw new Error(`Secret logged: ${leaked.map(([name]) => name).join(', ')}`);
    }
  });

  describe('AC-1 email is sent through Gmail', () => {
    it('swaps the refresh token for an access token, then sends with the Gmail API', async () => {
      fetchMock.mockResolvedValueOnce(tokenOk()).mockResolvedValueOnce(sendOk());

      await build().send(email);

      expect(fetchMock).toHaveBeenCalledTimes(2);
      const [tokenUrl, tokenInit] = fetchMock.mock.calls[0];
      expect(tokenUrl).toBe(GOOGLE_TOKEN_URL);
      expect(tokenInit?.method).toBe('POST');
      expect(Object.fromEntries(new URLSearchParams(String(tokenInit?.body)))).toEqual({
        client_id: 'client-id-123',
        client_secret: SECRETS.clientSecret,
        refresh_token: SECRETS.refreshToken,
        grant_type: 'refresh_token',
      });

      const [sendUrl, sendInit] = fetchMock.mock.calls[1];
      expect(sendUrl).toBe(GMAIL_SEND_URL);
      expect(new Headers(sendInit?.headers).get('authorization')).toBe(
        `Bearer ${SECRETS.accessToken}`,
      );
      const mime = decodeRaw(sendInit);
      expect(mime).toContain(`To: ${SECRETS.to}`);
      expect(mime).toContain('From: Turaco Ventures <turacoventures@gmail.com>');
      expect(mime).toContain('Subject: Verify your email address');
      expect(logged.debug).toEqual([sentLine]);
      expect(logged.warn).toEqual([]);
    });

    it('reuses one access token until 1 minute before it expires', async () => {
      fetchMock
        .mockResolvedValueOnce(tokenOk())
        .mockResolvedValueOnce(sendOk())
        .mockResolvedValueOnce(sendOk())
        .mockResolvedValueOnce(tokenOk())
        .mockResolvedValueOnce(sendOk());
      const notifier = build();

      await notifier.send(email);
      clock += 3_600_000 - 60_001;
      await notifier.send(email);
      clock += 1;
      await notifier.send(email);

      expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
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

      await build().send(email);

      expect(fetchMock).toHaveBeenCalledTimes(4);
      expect(logged.debug).toEqual([sentLine]);
    });

    it('gives every call to Google a 10-second time limit', async () => {
      fetchMock.mockResolvedValueOnce(tokenOk()).mockResolvedValueOnce(sendOk());

      await build().send(email);

      expect(GMAIL_REQUEST_TIMEOUT_MS).toBe(10_000);
      for (const [, init] of fetchMock.mock.calls) {
        expect(init?.signal).toBeInstanceOf(AbortSignal);
      }
    });
  });

  describe('AC-2 a failed send is logged, never thrown', () => {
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
            error: { code: 403, errors: [{ reason: 'insufficientPermissions' }] },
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
      [
        'a second 401 after the retry',
        () => [
          tokenOk(),
          jsonResponse(401, { error: { code: 401, status: 'UNAUTHENTICATED' } }),
          tokenOk(),
          jsonResponse(401, { error: { code: 401, status: 'UNAUTHENTICATED' } }),
        ],
        'gmail send failed (401 UNAUTHENTICATED)',
      ],
    ])('logs one warning for %s', async (_name, responses, reason) => {
      for (const response of responses()) {
        fetchMock.mockResolvedValueOnce(response);
      }

      await expect(build().send(email)).resolves.toBeUndefined();

      expect(logged.warn).toEqual([failedLine(reason)]);
      expect(logged.error).toEqual([]);
    });

    it('logs network error when Google cannot be reached', async () => {
      fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));

      await expect(build().send(email)).resolves.toBeUndefined();

      expect(logged.warn).toEqual([failedLine('network error')]);
    });

    it('logs timeout when Google does not answer in time', async () => {
      fetchMock.mockImplementation(
        (_url, init) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
          }),
      );

      await build(configFor(), { timeoutMs: 20 }).send(email);

      expect(logged.warn).toEqual([failedLine('timeout')]);
    });

    it('sends nothing and logs invalid message when a header has a line break', async () => {
      await build().send({ ...email, to: `${SECRETS.to}\r\nBcc: x@example.com` });

      expect(fetchMock).not.toHaveBeenCalled();
      expect(logged.warn).toEqual([failedLine('invalid message')]);
    });
  });

  describe('AC-3 test environment and missing settings', () => {
    it('keeps the email in the outbox and never calls Google in the test environment', async () => {
      await build(configFor({ nodeEnv: 'test' })).send(email);

      expect(fetchMock).not.toHaveBeenCalled();
      expect(getNotificationOutbox()).toEqual([email]);
      expect(logged.debug).toEqual(['Notification kept in outbox (email, auth.verification)']);
    });

    it.each(['gmailClientId', 'gmailClientSecret', 'gmailRefreshToken', 'emailFrom'] as const)(
      'skips the email with a warning when %s is missing',
      async (missing) => {
        const config = configFor({ nodeEnv: 'development', [missing]: undefined });

        await build(config).send(email);

        expect(fetchMock).not.toHaveBeenCalled();
        expect(getNotificationOutbox()).toEqual([]);
        expect(logged.warn).toEqual([
          'Notification skipped (email, auth.verification): GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN or EMAIL_FROM is not configured',
        ]);
      },
    );
  });

  describe('AC-4 WhatsApp is reserved', () => {
    const whatsapp: WhatsAppNotification = {
      channel: 'whatsapp',
      kind: 'booking.confirmed',
      to: SECRETS.phone,
      text: SECRETS.text,
    };

    it.each(['production', 'test'] as const)(
      'sends nothing and warns once in %s',
      async (nodeEnv) => {
        await expect(build(configFor({ nodeEnv })).send(whatsapp)).resolves.toBeUndefined();

        expect(fetchMock).not.toHaveBeenCalled();
        expect(getNotificationOutbox()).toEqual([]);
        expect(logged.warn).toEqual([
          'Notification skipped (whatsapp, booking.confirmed): WhatsApp notifications are not set up yet',
        ]);
      },
    );
  });
});
