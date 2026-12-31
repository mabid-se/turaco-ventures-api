import { Logger } from '@nestjs/common';
import { AppConfigService } from '../src/config/app-config.service.js';
import { createLead } from './factories/public-content.factory.js';
import { FakeGoogleContacts } from './helpers/fake-google-contacts.js';
import { startRoleApp } from './helpers/role-app.js';

vi.hoisted(() => {
  process.env.GOOGLE_CONTACTS_CLIENT_ID = 'test-contacts-id';
  process.env.GOOGLE_CONTACTS_CLIENT_SECRET = 'test-contacts-secret';
  process.env.GOOGLE_CONTACTS_REFRESH_TOKEN = 'test-contacts-refresh';
});
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

const PHONE = '+923001234567';
const BUSY = 'Google Contacts is not answering. The lead is saved; try again later';

describe('M9-03 Google Contacts (e2e)', () => {
  const google = new FakeGoogleContacts();
  let started: Awaited<ReturnType<typeof startRoleApp<'owner' | 'admin'>>>;

  beforeAll(async () => {
    started = await startRoleApp({ owner: 'super_admin', admin: 'admin' });
  });
  afterAll(async () => {
    await started?.stop();
  });
  beforeEach(async () => {
    google.clear();
    await started.prisma.leadNote.deleteMany();
    await started.prisma.lead.deleteMany();
    await started.prisma.$executeRaw`DELETE FROM google_contact`;
    vi.spyOn(globalThis, 'fetch').mockImplementation(google.fetch);
  });
  afterEach(() => vi.restoreAllMocks());

  const path = (id: string) => `/api/v1/admin/leads/${id}/google-contact`;
  const agent = () => started.people.owner.agent;
  const open = (id: string) => agent().get(path(id));
  const add = (id: string) => agent().post(path(id));
  const update = (id: string) => agent().patch(path(id));
  const lead = (overrides: Parameters<typeof createLead>[1] = {}) =>
    createLead(started.prisma, {
      name: 'Ayesha Khan',
      phone: PHONE,
      email: 'ayesha@new.com',
      ...overrides,
    });
  const history = async (leadId: string) =>
    (await started.prisma.leadNote.findMany({ where: { leadId, kind: 'history' } })).map(
      ({ text, authorId }) => ({ text, authorId }),
    );
  const note = (text: string) => ({ text, authorId: started.people.owner.id });
  const creates = () => google.requests.filter((row) => row.endsWith(':createContact'));

  it('AC-1 AC-3 adds one contact and remembers it for every lead with that phone', async () => {
    google.save('Someone Else', ['0321 7654321']);
    const first = await lead();
    expect((await open(first.id).expect(200)).body).toEqual({
      status: 'not_added',
      contact: null,
      differences: [],
      openUrl: null,
    });

    const card = {
      status: 'saved',
      contact: { name: 'Ayesha Khan', phones: [PHONE], emails: ['ayesha@new.com'] },
      differences: [],
      openUrl: expect.stringMatching(/^https:\/\/contacts\.google\.com\/person\/c\d+$/),
    };
    const added = await add(first.leadNumber.replace(/[ .]/g, '-')).expect(200);
    expect(added.body).toEqual({ ...card, added: true });
    expect(google.contacts).toHaveLength(2);
    expect(await history(first.id)).toEqual([note('Added to Google Contacts')]);

    const second = await lead({ email: null });
    expect((await open(second.id).expect(200)).body).toEqual(card);
    expect((await add(second.id).expect(200)).body).toMatchObject({ added: false });
    expect(google.contacts).toHaveLength(2);
    expect(await history(second.id)).toEqual([]);
  });

  it('AC-1 a lead without an email gives a contact without one', async () => {
    await add((await lead({ email: null })).id).expect(200);
    expect(google.contacts).toEqual([{ name: 'Ayesha Khan', phones: [PHONE], emails: [] }]);
  });

  it('AC-2 AC-5 a contact already there is shown, also from a later page', async () => {
    for (const phone of ['0321 1111111', '0321 2222222', '0321 3333333']) google.save('X', [phone]);
    google.save('Ayesha', ['0300 1234567'], ['ayesha@old.com']);
    const row = await lead();
    const { body } = await add(row.id).expect(200);
    expect(body).toMatchObject({
      status: 'saved',
      added: false,
      contact: { name: 'Ayesha', phones: ['0300 1234567'], emails: ['ayesha@old.com'] },
      differences: [
        { field: 'name', leadValue: 'Ayesha Khan', googleValue: 'Ayesha' },
        { field: 'email', leadValue: 'ayesha@new.com', googleValue: 'ayesha@old.com' },
      ],
    });
    expect(creates()).toEqual([]);
    expect(await history(row.id)).toEqual([]);
  });

  it('AC-4 the card shows Google as it is now, and forgets a deleted contact', async () => {
    const saved = google.save('Ayesha Khan', [PHONE], ['ayesha@new.com']);
    const row = await lead();
    await add(row.id).expect(200);
    google.rename(saved, 'Ayesha Malik');
    expect((await open(row.id).expect(200)).body.contact.name).toBe('Ayesha Malik');

    google.delete(saved);
    expect((await open(row.id).expect(200)).body.status).toBe('not_added');
    const asked = google.requests.length;
    expect((await open(row.id).expect(200)).body.status).toBe('not_added');
    expect(google.requests).toHaveLength(asked);
    expect((await add(row.id).expect(200)).body.added).toBe(true);
  });

  it('AC-1 AC-4 pressing the button for a contact deleted meanwhile adds it again', async () => {
    const saved = google.save('Ayesha Khan', [PHONE]);
    const row = await lead();
    await add(row.id).expect(200);
    google.delete(saved);
    expect((await add(row.id).expect(200)).body.added).toBe(true);
    expect(google.contacts).toHaveLength(1);
  });

  it('the card follows an edited phone number', async () => {
    const row = await lead();
    await add(row.id).expect(200);
    await started.prisma.lead.update({ where: { id: row.id }, data: { phone: '+923217654321' } });
    expect((await open(row.id).expect(200)).body.status).toBe('not_added');
  });

  it('AC-6 Update contact replaces the name and keeps the old email', async () => {
    google.save('Ayesha', ['0300 1234567'], ['ayesha@old.com']);
    const row = await lead();
    await add(row.id).expect(200);
    expect(google.contacts[0].name).toBe('Ayesha');

    const { body } = await update(row.id).expect(200);
    const contact = {
      name: 'Ayesha Khan',
      phones: ['0300 1234567'],
      emails: ['ayesha@old.com', 'ayesha@new.com'],
    };
    expect(body).toMatchObject({ status: 'saved', contact, differences: [] });
    expect(body).not.toHaveProperty('added');
    expect(google.contacts).toEqual([contact]);
    expect(await history(row.id)).toEqual([note('Google contact updated')]);

    // Nothing left to change: Google is not written to, and no second note.
    await update(row.id).expect(200);
    expect(google.requests.filter((line) => line.startsWith('PATCH'))).toHaveLength(1);
    expect(await history(row.id)).toHaveLength(1);
  });

  it('AC-6 reads the contact again when it changed at the same moment', async () => {
    const saved = google.save('Ayesha', [PHONE], ['ayesha@old.com']);
    const row = await lead();
    await add(row.id).expect(200);
    google.beforeUpdate = () => google.rename(saved, 'Ayesha K');
    expect((await update(row.id).expect(200)).body.contact.name).toBe('Ayesha Khan');
    expect(google.requests.filter((line) => line.startsWith('PATCH'))).toHaveLength(2);
  });

  it('AC-6 update without a contact, or one that is gone, is 409', async () => {
    const message = 'This contact is no longer in Google. Add it again';
    const row = await lead();
    expect((await update(row.id).expect(409)).body.message).toBe(message);

    const saved = google.save('Ayesha', [PHONE]);
    await add(row.id).expect(200);
    google.delete(saved);
    expect((await update(row.id).expect(409)).body.message).toBe(message);

    const again = google.save('Ayesha', [PHONE]);
    await add(row.id).expect(200);
    google.beforeUpdate = () => google.delete(again);
    expect((await update(row.id).expect(409)).body.message).toBe(message);
    expect((await open(row.id).expect(200)).body.status).toBe('not_added');
    expect(await history(row.id)).toEqual([]);
  });

  it('AC-8 two presses at the same moment add one contact', async () => {
    google.createDelayMs = 300;
    const [one, two] = [await lead(), await lead()];
    const answers = await Promise.all([
      add(one.id),
      started.people.admin.agent.post(path(two.id)),
      add(one.id),
    ]);
    expect(answers.map((answer) => answer.status)).toEqual([200, 200, 200]);
    expect(answers.filter((answer) => answer.body.added === true)).toHaveLength(1);
    expect(google.contacts).toHaveLength(1);
  });

  it('AC-8 a reservation left by a crash runs out after a minute', async () => {
    const row = await lead();
    await started.prisma.googleContact.create({
      data: { phone: PHONE, reservedAt: new Date(Date.now() - 61_000) },
    });
    expect((await add(row.id).expect(200)).body.added).toBe(true);
  });

  it('AC-9 a clear 503, a safe log line, and the next press works', async () => {
    const lines: string[] = [];
    vi.spyOn(Logger.prototype, 'error').mockImplementation((line: unknown) => {
      lines.push(String(line));
    });
    const row = await lead();
    for (const mode of ['key refused', 'offline'] as const) {
      google.mode = mode;
      expect((await add(row.id).expect(503)).body.message).toBe(BUSY);
    }
    expect(lines.join('\n')).toContain('invalid_grant');
    expect(lines.join('\n')).not.toMatch(/Ayesha|3001234567|secret|refresh-|people\//);
    await agent().get(`/api/v1/admin/leads/${row.id}`).expect(200);

    google.mode = 'ok';
    expect((await add(row.id).expect(200)).body.added).toBe(true);
    google.mode = 'offline';
    expect((await open(row.id).expect(503)).body.message).toBe(BUSY);
    expect((await update(row.id).expect(503)).body.message).toBe(BUSY);
    google.mode = 'ok';
    expect((await open(row.id).expect(200)).body.status).toBe('saved');
  });

  it('logs the lead and the staff member, never personal details', async () => {
    const lines: string[] = [];
    vi.spyOn(Logger.prototype, 'log').mockImplementation((line: unknown) => {
      lines.push(String(line));
    });
    google.save('Ayesha', [PHONE]);
    const row = await lead();
    await add(row.id).expect(200);
    await update(row.id).expect(200);
    const other = await lead({ phone: '+923217654321' });
    await add(other.id).expect(200);
    const by = `by=${started.people.owner.id}`;
    expect(lines).toContain(`Google contact updated leadId=${row.id} ${by}`);
    expect(lines).toContain(`Google contact added leadId=${other.id} ${by}`);
    expect(lines.join('\n')).not.toMatch(/Ayesha|300123|321765|people\/c/);
  });

  it('AC-10 not set up: the card is off, the buttons are 503', async () => {
    vi.spyOn(started.app.get(AppConfigService), 'googleContacts', 'get').mockReturnValue(undefined);
    const row = await lead();
    expect((await open(row.id).expect(200)).body).toEqual({
      status: 'off',
      contact: null,
      differences: [],
      openUrl: null,
    });
    for (const press of [add, update]) {
      expect((await press(row.id).expect(503)).body.message).toBe('Google Contacts is not set up');
    }
    expect(google.requests).toEqual([]);
  });
});
