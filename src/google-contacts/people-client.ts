import {
  isTokenFresh,
  parseTokenResponse,
  readGoogleErrorReason,
} from '../notifications/gmail-message.logic.js';
import {
  parseContact,
  type ContactUpdate,
  type GoogleContact,
  type PersonBody,
} from './google-contacts.logic.js';

/**
 * The HTTPS calls to Google's People API (M9-03). Plain `fetch`, no Google
 * library, as `gmail-client.ts`. A failure is thrown with a short reason that
 * is safe to log: never a name, phone, email or contact number.
 */

export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const PEOPLE_API_URL = 'https://people.googleapis.com/v1/';
const REQUEST_TIMEOUT_MS = 10_000;
const PAGE_SIZE = '1000';
const PERSON_FIELDS = 'names,phoneNumbers,emailAddresses,metadata';

export type PeopleCredentials = { clientId: string; clientSecret: string; refreshToken: string };
export type PeopleClientOptions = { timeoutMs?: number };

export type PeopleClient = {
  /** Every saved contact, one page at a time. */
  pages: () => AsyncGenerator<GoogleContact[]>;
  /** `null` when the contact was deleted. */
  get: (resourceName: string) => Promise<GoogleContact | null>;
  create: (person: PersonBody) => Promise<GoogleContact>;
  /** `changed`: someone edited the contact since it was read. */
  update: (update: ContactUpdate) => Promise<GoogleContact | 'changed' | 'gone'>;
};

type Call = { method?: string; path: string; query?: Record<string, string>; person?: PersonBody };
type Answer = { status: number; ok: boolean; body: unknown };

export class PeopleRequestError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = 'PeopleRequestError';
  }
}

/** The short reason for the log. */
export function describePeopleFailure(error: unknown): string {
  if (error instanceof PeopleRequestError) return error.message;
  return error instanceof Error && error.name === 'TimeoutError' ? 'timeout' : 'network error';
}

async function readAnswer(response: Response): Promise<Answer> {
  const body: unknown = await response.json().catch(() => undefined);
  return { status: response.status, ok: response.ok, body };
}

function refused({ status, body }: Answer): PeopleRequestError {
  return new PeopleRequestError(`request failed (${status} ${readGoogleErrorReason(body)})`);
}

function invalid(status: number): PeopleRequestError {
  return new PeopleRequestError(`request failed (${status} invalid response)`);
}

function toContact(answer: Answer): GoogleContact {
  if (!answer.ok) throw refused(answer);
  const contact = parseContact(answer.body);
  if (contact === null) throw invalid(answer.status);
  return contact;
}

function isStale({ status, body }: Answer): boolean {
  const reason = readGoogleErrorReason(body);
  return status === 400 && (reason === 'failedPrecondition' || reason === 'FAILED_PRECONDITION');
}

/** Gives the short-lived access token, renewed when it runs out. */
function createTokenSource(credentials: PeopleCredentials, timeoutMs: number) {
  let cached: { accessToken: string; expiresAt: number } | undefined;

  async function read(): Promise<string> {
    if (cached !== undefined && isTokenFresh({ expiresAt: cached.expiresAt, now: Date.now() })) {
      return cached.accessToken;
    }
    const answer = await readAnswer(
      await fetch(GOOGLE_TOKEN_URL, {
        method: 'POST',
        body: new URLSearchParams({
          client_id: credentials.clientId,
          client_secret: credentials.clientSecret,
          refresh_token: credentials.refreshToken,
          grant_type: 'refresh_token',
        }),
        signal: AbortSignal.timeout(timeoutMs),
      }),
    );
    const token = answer.ok ? parseTokenResponse(answer.body) : undefined;
    if (token === undefined) {
      const reason = answer.ok ? 'invalid response' : readGoogleErrorReason(answer.body);
      throw new PeopleRequestError(`token refresh failed (${answer.status} ${reason})`);
    }
    cached = {
      accessToken: token.accessToken,
      expiresAt: Date.now() + token.expiresInSeconds * 1000,
    };
    return token.accessToken;
  }

  return {
    read,
    forget: () => {
      cached = undefined;
    },
  };
}

/** Sends one signed request to the People API and reads the answer. */
function createCaller(credentials: PeopleCredentials, timeoutMs: number) {
  const token = createTokenSource(credentials, timeoutMs);

  async function send({ method = 'GET', path, query, person }: Call): Promise<Answer> {
    const url = new URL(path, PEOPLE_API_URL);
    // Saved contacts only, never what a person's own Google profile says.
    url.search = new URLSearchParams({
      personFields: PERSON_FIELDS,
      sources: 'READ_SOURCE_TYPE_CONTACT',
      ...query,
    }).toString();
    const response = await fetch(url, {
      method,
      headers: {
        authorization: `Bearer ${await token.read()}`,
        'content-type': 'application/json',
      },
      ...(person === undefined ? {} : { body: JSON.stringify(person) }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    return readAnswer(response);
  }

  return async function call(request: Call): Promise<Answer> {
    const answer = await send(request);
    if (answer.status !== 401) return answer;
    // The token was revoked or expired early: get a new one and try once more.
    token.forget();
    return send(request);
  };
}

export function createPeopleClient(
  credentials: PeopleCredentials,
  options: PeopleClientOptions = {},
): PeopleClient {
  const call = createCaller(credentials, options.timeoutMs ?? REQUEST_TIMEOUT_MS);

  async function* pages(): AsyncGenerator<GoogleContact[]> {
    let pageToken: string | undefined;
    do {
      const answer = await call({
        path: 'people/me/connections',
        query: { pageSize: PAGE_SIZE, ...(pageToken === undefined ? {} : { pageToken }) },
      });
      if (!answer.ok) throw refused(answer);
      if (typeof answer.body !== 'object' || answer.body === null) throw invalid(answer.status);
      const { connections, nextPageToken } = answer.body as Record<string, unknown>;
      const rows: unknown[] = Array.isArray(connections) ? connections : [];
      yield rows.map(parseContact).filter((contact) => contact !== null);
      pageToken = typeof nextPageToken === 'string' ? nextPageToken : undefined;
    } while (pageToken !== undefined && pageToken !== '');
  }

  return {
    pages,
    get: async (resourceName) => {
      const answer = await call({ path: `./${resourceName}` });
      return answer.status === 404 ? null : toContact(answer);
    },
    create: async (person) =>
      toContact(await call({ method: 'POST', path: './people:createContact', person })),
    update: async ({ fields, person }) => {
      const answer = await call({
        method: 'PATCH',
        path: `./${person.resourceName}:updateContact`,
        query: { updatePersonFields: fields.join(',') },
        person,
      });
      if (answer.status === 404) return 'gone';
      return isStale(answer) ? 'changed' : toContact(answer);
    },
  };
}
