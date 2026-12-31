import { GOOGLE_TOKEN_URL, PEOPLE_API_URL } from '../../src/google-contacts/people-client.js';

type Value = { value: string; type?: string };
type Person = {
  resourceName: string;
  version: number;
  name: string | null;
  phoneNumbers: Value[];
  emailAddresses: Value[];
};
type SentPerson = {
  names?: Array<{ unstructuredName?: string }>;
  phoneNumbers?: Value[];
  emailAddresses?: Value[];
  metadata?: { sources?: Array<{ type?: string; etag?: string }> };
};

const refusal = (status: number, name: string) =>
  Response.json({ error: { code: status, status: name, message: 'secret detail' } }, { status });

/**
 * M9-03: a stand-in for Google's People API, put in place of `fetch`. It keeps
 * Google's rules that matter here: an update replaces the fields it names, needs
 * the contact's source, and is refused when the contact changed since it was read.
 */
export class FakeGoogleContacts {
  mode: 'ok' | 'key refused' | 'offline' = 'ok';
  /** `GET /v1/people/c1`, one entry a request; token requests are left out. */
  readonly requests: string[] = [];
  /** Runs once, just before the next update is judged. */
  beforeUpdate: (() => void) | undefined;
  /** How long creating a contact takes. */
  createDelayMs = 0;
  private people: Person[] = [];
  private serial = 0;

  clear(): void {
    this.mode = 'ok';
    this.people = [];
    this.requests.length = 0;
    this.beforeUpdate = undefined;
    this.createDelayMs = 0;
  }

  /** Someone saves a contact in Google itself. */
  save(name: string | null, phones: string[], emails: string[] = []): string {
    const resourceName = `people/c${++this.serial}`;
    this.people.push({
      resourceName,
      version: 1,
      name,
      phoneNumbers: phones.map((value) => ({ value, type: 'mobile' })),
      emailAddresses: emails.map((value) => ({ value, type: 'home' })),
    });
    return resourceName;
  }

  get contacts() {
    return this.people.map(({ name, phoneNumbers, emailAddresses }) => ({
      name,
      phones: phoneNumbers.map((row) => row.value),
      emails: emailAddresses.map((row) => row.value),
    }));
  }

  rename(resourceName: string, name: string): void {
    const person = this.find(resourceName) as Person;
    person.name = name;
    person.version += 1;
  }

  delete(resourceName: string): void {
    this.people = this.people.filter((person) => person.resourceName !== resourceName);
  }

  readonly fetch = async (
    input: string | URL | Request,
    init: RequestInit = {},
  ): Promise<Response> => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (this.mode === 'offline') throw new TypeError('fetch failed');
    if (url.href === GOOGLE_TOKEN_URL) {
      return this.mode === 'key refused'
        ? Response.json({ error: 'invalid_grant' }, { status: 400 })
        : Response.json({ access_token: 'fake-token', expires_in: 0 });
    }
    if (!url.href.startsWith(PEOPLE_API_URL)) throw new Error(`Unexpected request to ${url.host}`);
    this.requests.push(`${init.method ?? 'GET'} ${url.pathname}`);
    if (!url.searchParams.has('personFields')) return refusal(400, 'INVALID_ARGUMENT');
    const sent = JSON.parse(String(init.body ?? '{}')) as SentPerson;
    return this.answer(url, sent);
  };

  private async answer(url: URL, sent: SentPerson): Promise<Response> {
    if (url.pathname === '/v1/people/me/connections') return this.list(url);
    if (url.pathname === '/v1/people:createContact') return this.create(sent);
    const [resourceName, action] = url.pathname.replace('/v1/', '').split(':');
    if (action === 'updateContact') this.beforeUpdate?.();
    this.beforeUpdate = action === undefined ? this.beforeUpdate : undefined;
    const person = this.find(resourceName);
    if (person === undefined) return refusal(404, 'NOT_FOUND');
    if (action === undefined) return Response.json(this.present(person));
    return this.update(person, sent, url.searchParams.get('updatePersonFields') ?? '');
  }

  /** Two a page, so the tests cover more than one page. */
  private list(url: URL): Response {
    const start = Number(url.searchParams.get('pageToken') ?? 0);
    const next = start + 2;
    return Response.json({
      connections: this.people.slice(start, next).map((person) => this.present(person)),
      ...(next < this.people.length ? { nextPageToken: String(next) } : {}),
    });
  }

  private async create(sent: SentPerson): Promise<Response> {
    await new Promise((resolve) => setTimeout(resolve, this.createDelayMs));
    const resourceName = this.save(sent.names?.[0]?.unstructuredName ?? null, []);
    const person = this.find(resourceName) as Person;
    person.phoneNumbers = sent.phoneNumbers ?? [];
    person.emailAddresses = sent.emailAddresses ?? [];
    return Response.json(this.present(person));
  }

  private update(person: Person, sent: SentPerson, fields: string): Response {
    const source = sent.metadata?.sources?.find((row) => row.type === 'CONTACT');
    if (source === undefined) return refusal(400, 'INVALID_ARGUMENT');
    if (source.etag !== String(person.version)) return refusal(400, 'FAILED_PRECONDITION');
    this.replace(person, sent, fields.split(','));
    person.version += 1;
    return Response.json(this.present(person));
  }

  /** Google replaces the whole of each field the update names. */
  private replace(person: Person, sent: SentPerson, named: string[]): void {
    const { names = [], phoneNumbers = [], emailAddresses = [] } = sent;
    if (named.includes('names')) person.name = names[0]?.unstructuredName ?? null;
    if (named.includes('phoneNumbers')) person.phoneNumbers = phoneNumbers;
    if (named.includes('emailAddresses')) person.emailAddresses = emailAddresses;
  }

  private find(resourceName: string): Person | undefined {
    return this.people.find((person) => person.resourceName === resourceName);
  }

  private present(person: Person) {
    const { resourceName, version, name, phoneNumbers, emailAddresses } = person;
    return {
      resourceName,
      etag: `person-${version}`,
      metadata: { sources: [{ type: 'CONTACT', id: resourceName, etag: String(version) }] },
      ...(name === null ? {} : { names: [{ displayName: name, unstructuredName: name }] }),
      phoneNumbers,
      emailAddresses,
    };
  }
}
