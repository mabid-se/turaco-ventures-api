import request from 'supertest';
import { createLead } from './factories/public-content.factory.js';
import { FakeGoogleContacts } from './helpers/fake-google-contacts.js';
import { startRoleApp } from './helpers/role-app.js';

vi.hoisted(() => {
  process.env.GOOGLE_CONTACTS_CLIENT_ID = 'test-contacts-id';
  process.env.GOOGLE_CONTACTS_CLIENT_SECRET = 'test-contacts-secret';
  process.env.GOOGLE_CONTACTS_REFRESH_TOKEN = 'test-contacts-refresh';
});
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

const ROLES = {
  owner: 'super_admin',
  admin: 'admin',
  bilal: 'sales',
  sana: 'sales',
  operations: 'operations',
  accounts: 'accounts',
  customer: 'customer',
} as const;
type Who = keyof typeof ROLES;

describe('M9-03 Google Contacts by role (e2e)', () => {
  const google = new FakeGoogleContacts();
  let started: Awaited<ReturnType<typeof startRoleApp<Who>>>;
  let url: string;

  beforeAll(async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(google.fetch);
    started = await startRoleApp(ROLES);
    const lead = await createLead(started.prisma, { assignedToId: started.people.bilal.id });
    google.save('Another Name', [lead.phone]);
    url = `/api/v1/admin/leads/${lead.id}/google-contact`;
  });
  afterAll(async () => {
    vi.restoreAllMocks();
    await started?.stop();
  });

  it('AC-7 three roles add, read and update; only the super admin gets the link', async () => {
    for (const who of ['bilal', 'admin', 'owner'] as Who[]) {
      const { agent } = started.people[who];
      const answers = [await agent.post(url), await agent.get(url), await agent.patch(url)];
      for (const { status, body } of answers) {
        expect(status, `${who}`).toBe(200);
        expect(body.status).toBe('saved');
        if (who === 'owner') expect(body.openUrl).toContain('https://contacts.google.com/person/c');
        else expect(body.openUrl).toBeNull();
      }
    }
  });

  it("sales get the same 404 for another person's lead as for a missing one", async () => {
    const { agent } = started.people.sana;
    const missing = '/api/v1/admin/leads/TV-0001-999999/google-contact';
    const asked = google.requests.length;
    for (const target of [url, missing]) {
      for (const method of ['get', 'post', 'patch'] as const) {
        expect((await agent[method](target).expect(404)).body.message).toBe('Lead not found');
      }
    }
    expect(google.requests).toHaveLength(asked);
  });

  it('others are refused before Google is asked', async () => {
    const asked = google.requests.length;
    for (const method of ['get', 'post', 'patch'] as const) {
      for (const who of ['operations', 'accounts', 'customer'] as Who[]) {
        await started.people[who].agent[method](url).expect(403);
      }
      await request(started.app.getHttpServer())[method](url).expect(401);
    }
    expect(google.requests).toHaveLength(asked);
  });
});
