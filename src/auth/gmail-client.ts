import {
  GmailRequestError,
  isTokenFresh,
  parseTokenResponse,
  readGoogleErrorReason,
  type TokenResponse,
} from './gmail-message.logic.js';

/**
 * The two HTTPS calls to Google that send one email (spec M2-11): swap the
 * long-lived refresh token for a short-lived access token, then send the
 * message. Plain `fetch`, no Google library. Errors are thrown as
 * `GmailRequestError` with a short reason that is safe to log.
 */

export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const GMAIL_SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
/** Better Auth waits for the email before it answers sign-up, so each call is capped. */
export const GMAIL_REQUEST_TIMEOUT_MS = 10_000;

export type GmailCredentials = {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
};

export type GmailClientOptions = {
  /** Tests use a short limit; production keeps the default. */
  timeoutMs?: number;
  /** Tests pass a fake clock to check when the token is renewed. */
  now?: () => number;
};

export type GmailClient = {
  /** Sends one base64url MIME message (see `buildGmailRaw`). */
  send: (raw: string) => Promise<void>;
};

type CachedToken = { accessToken: string; expiresAt: number };

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

/** Swaps the refresh token for a short-lived access token. */
async function requestAccessToken(
  credentials: GmailCredentials,
  timeoutMs: number,
): Promise<TokenResponse> {
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      client_id: credentials.clientId,
      client_secret: credentials.clientSecret,
      refresh_token: credentials.refreshToken,
      grant_type: 'refresh_token',
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const body = await readJson(response);
  if (!response.ok) {
    throw new GmailRequestError(
      `token refresh failed (${response.status} ${readGoogleErrorReason(body)})`,
    );
  }
  const token = parseTokenResponse(body);
  if (token === undefined) {
    throw new GmailRequestError(`token refresh failed (${response.status} invalid response)`);
  }
  return token;
}

function postMessage(raw: string, accessToken: string, timeoutMs: number): Promise<Response> {
  return fetch(GMAIL_SEND_URL, {
    method: 'POST',
    headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
    body: JSON.stringify({ raw }),
    signal: AbortSignal.timeout(timeoutMs),
  });
}

export function createGmailClient(
  credentials: GmailCredentials,
  options: GmailClientOptions = {},
): GmailClient {
  const timeoutMs = options.timeoutMs ?? GMAIL_REQUEST_TIMEOUT_MS;
  const now = options.now ?? Date.now;
  // Lives only in memory: lost on restart, then fetched again.
  let cached: CachedToken | undefined;

  async function accessToken(): Promise<string> {
    if (cached !== undefined && isTokenFresh({ expiresAt: cached.expiresAt, now: now() })) {
      return cached.accessToken;
    }
    const token = await requestAccessToken(credentials, timeoutMs);
    cached = { accessToken: token.accessToken, expiresAt: now() + token.expiresInSeconds * 1000 };
    return token.accessToken;
  }

  async function send(raw: string): Promise<void> {
    let response = await postMessage(raw, await accessToken(), timeoutMs);
    if (response.status === 401) {
      // The token was revoked or expired early: get a new one and try once more.
      cached = undefined;
      response = await postMessage(raw, await accessToken(), timeoutMs);
    }
    if (!response.ok) {
      const reason = readGoogleErrorReason(await readJson(response));
      throw new GmailRequestError(`gmail send failed (${response.status} ${reason})`);
    }
  }

  return { send };
}
