import {
  createPeopleClient,
  describePeopleFailure,
  GOOGLE_TOKEN_URL,
  PEOPLE_API_URL,
  type PeopleClient,
} from './people-client.js';

const CREDENTIALS = { clientId: 'id', clientSecret: 'secret', refreshToken: 'refresh' };
const SOURCES = { metadata: { sources: [{ type: 'CONTACT', id: 'a', etag: 't' }] } };
const PERSON = { resourceName: 'people/c1', etag: 't', ...SOURCES };

type Answer = { status?: number; body: unknown };
type Call = { method: string; url: URL; authorization: string | null };

describe('createPeopleClient (M9-03)', () => {
  const calls: Call[] = [];
  let answers: Answer[] = [];
  let tokenAnswer: Answer;

  beforeEach(() => {
    calls.length = 0;
    answers = [];
    tokenAnswer = { body: { access_token: 'token', expires_in: 3600 } };
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input));
      const authorization = new Headers(init?.headers).get('authorization');
      calls.push({ method: init?.method ?? 'GET', url, authorization });
      const answer = String(input) === GOOGLE_TOKEN_URL ? tokenAnswer : answers.shift();
      if (answer === undefined) {
        // Google never answers: only the client's own time limit ends the wait.
        return new Promise((_, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason as Error));
        });
      }
      return Response.json(answer.body, { status: answer.status ?? 200 });
    });
  });

  afterEach(() => vi.restoreAllMocks());

  const google = () => calls.filter((call) => call.url.href.startsWith(PEOPLE_API_URL));
  const failure = async (run: (client: PeopleClient) => Promise<unknown>, timeoutMs = 1_000) => {
    const error = await run(createPeopleClient(CREDENTIALS, { timeoutMs })).catch(
      (reason: unknown) => reason,
    );
    return describePeopleFailure(error);
  };

  it('reads every page, saved contacts only, with one token', async () => {
    const second = { ...PERSON, resourceName: 'people/c2' };
    answers = [
      { body: { connections: [PERSON], nextPageToken: 'next' } },
      { body: { connections: [second] } },
    ];
    const pages: string[][] = [];
    for await (const page of createPeopleClient(CREDENTIALS).pages()) {
      pages.push(page.map((contact) => contact.resourceName));
    }
    expect(pages).toEqual([['people/c1'], ['people/c2']]);
    expect(google()).toHaveLength(2);
    expect(calls).toHaveLength(3);
    const { searchParams, pathname } = google()[1].url;
    expect(pathname).toBe('/v1/people/me/connections');
    expect(searchParams.get('pageToken')).toBe('next');
    expect(searchParams.get('pageSize')).toBe('1000');
    expect(searchParams.get('sources')).toBe('READ_SOURCE_TYPE_CONTACT');
    expect(searchParams.get('personFields')).toBe('names,phoneNumbers,emailAddresses,metadata');
    expect(google()[1].authorization).toBe('Bearer token');
  });

  it('an account without contacts has one empty page', async () => {
    answers = [{ body: {} }];
    const pages: unknown[] = [];
    for await (const page of createPeopleClient(CREDENTIALS).pages()) pages.push(page);
    expect(pages).toEqual([[]]);
  });

  it('a deleted contact is null', async () => {
    answers = [{ status: 404, body: { error: { status: 'NOT_FOUND' } } }];
    expect(await createPeopleClient(CREDENTIALS).get('people/c1')).toBeNull();
  });

  it('asks for a new token once when Google says 401', async () => {
    answers = [{ status: 401, body: {} }, { body: PERSON }];
    const found = await createPeopleClient(CREDENTIALS).get('people/c1');
    expect(found?.resourceName).toBe('people/c1');
    expect(calls).toHaveLength(4);
  });

  it('a contact that changed meanwhile is "changed", a deleted one "gone"', async () => {
    const update = { fields: ['names'], person: { resourceName: 'people/c1' } };
    answers = [
      { status: 400, body: { error: { errors: [{ reason: 'failedPrecondition' }] } } },
      { status: 400, body: { error: { status: 'FAILED_PRECONDITION' } } },
      { status: 404, body: {} },
    ];
    const client = createPeopleClient(CREDENTIALS);
    expect(await client.update(update)).toBe('changed');
    expect(await client.update(update)).toBe('changed');
    expect(await client.update(update)).toBe('gone');
    expect(google()[0].method).toBe('PATCH');
    expect(google()[0].url.pathname).toBe('/v1/people/c1:updateContact');
    expect(google()[0].url.searchParams.get('updatePersonFields')).toBe('names');
  });

  it('AC-9 names a refusal with the short reason only', async () => {
    answers = [{ status: 403, body: { error: { status: 'PERMISSION_DENIED', message: 'long' } } }];
    expect(await failure((client) => client.get('people/c1'))).toBe(
      'request failed (403 PERMISSION_DENIED)',
    );
    tokenAnswer = { status: 400, body: { error: 'invalid_grant' } };
    expect(await failure((client) => client.get('people/c1'))).toBe(
      'token refresh failed (400 invalid_grant)',
    );
  });

  it('AC-9 stops waiting after the time limit', async () => {
    expect(await failure((client) => client.get('people/c1'), 30)).toBe('timeout');
  });

  it('AC-9 an answer that is not a contact is a failure', async () => {
    answers = [{ body: { hello: true } }];
    expect(await failure((client) => client.get('people/c1'))).toBe(
      'request failed (200 invalid response)',
    );
    expect(describePeopleFailure(new TypeError('fetch failed'))).toBe('network error');
  });
});
