import {
  buildContactUpdate,
  contactLink,
  findByPhone,
  findDifferences,
  parseContact,
  phoneKey,
  type GoogleContact,
} from './google-contacts.logic.js';

const SOURCE = { type: 'CONTACT', id: 'a1', etag: 'source-tag' };

function contact(overrides: Partial<GoogleContact> = {}): GoogleContact {
  return {
    resourceName: 'people/c1',
    etag: 'tag',
    source: SOURCE,
    name: 'Ayesha Khan',
    phones: [{ value: '0300 1234567', type: 'mobile' }],
    emails: [{ value: 'ayesha@old.com', type: 'home' }],
    ...overrides,
  };
}

const LEAD = { name: 'Ayesha Khan', phone: '+923001234567', email: null };

describe('phoneKey (M9-03 AC-2)', () => {
  it.each([
    ['0300 1234567'],
    ['+92 300 1234567'],
    ['+92 (0) 300-1234567'],
    ['0092 300 1234567'],
    ['923001234567'],
    ['300 1234567'],
  ])('reads %s as the same Pakistani number', (typed) => {
    expect(phoneKey(typed)).toBe('+923001234567');
  });

  it('keeps another country and refuses what is not a number', () => {
    expect(phoneKey('+44 7700 900123')).toBe('+447700900123');
    expect(phoneKey('call me')).toBeNull();
    expect(phoneKey('+12')).toBeNull();
  });
});

describe('parseContact', () => {
  it('reads the saved contact only', () => {
    expect(
      parseContact({
        resourceName: 'people/c1',
        etag: 'tag',
        metadata: { sources: [{ type: 'PROFILE', id: 'p' }, SOURCE] },
        names: [{ displayName: 'Ayesha Khan', givenName: 'Ayesha' }],
        phoneNumbers: [{ value: '0300 1234567', type: 'mobile', canonicalForm: '+923001234567' }],
        emailAddresses: [{ value: 'ayesha@old.com', type: 'home', formattedType: 'Home' }, {}],
      }),
    ).toEqual(contact());
  });

  it('accepts a contact with nothing in it', () => {
    expect(
      parseContact({ resourceName: 'people/c1', etag: 'tag', metadata: { sources: [SOURCE] } }),
    ).toEqual(contact({ name: null, phones: [], emails: [] }));
  });

  it('is null for a person who is not a saved contact, and for anything else', () => {
    expect(parseContact({ resourceName: 'people/c1', metadata: { sources: [] } })).toBeNull();
    expect(parseContact({ metadata: { sources: [SOURCE] } })).toBeNull();
    expect(parseContact('nope')).toBeNull();
  });
});

describe('findByPhone (AC-2)', () => {
  it('finds any of the numbers, and the first contact that has it', () => {
    const other = contact({ resourceName: 'people/c0', phones: [{ value: '0321 7654321' }] });
    const second = contact({
      resourceName: 'people/c2',
      phones: [{ value: '042 111' }, { value: '+923001234567' }],
    });
    const third = contact({ resourceName: 'people/c3' });
    expect(findByPhone([other, second, third], LEAD.phone)?.resourceName).toBe('people/c2');
    expect(findByPhone([other], LEAD.phone)).toBeNull();
  });
});

describe('findDifferences (AC-5)', () => {
  it('ignores letter case, extra spaces, number format and empty lead fields', () => {
    expect(findDifferences({ ...LEAD, name: ' ayesha   KHAN ', email: '  ' }, contact())).toEqual(
      [],
    );
    expect(findDifferences({ ...LEAD, email: 'Ayesha@Old.com ' }, contact())).toEqual([]);
  });

  it('lists each difference with both values', () => {
    const google = contact({ emails: [{ value: 'a@x.pk' }, { value: 'b@x.pk' }] });
    expect(
      findDifferences({ name: 'Ayesha Malik', phone: '+923217654321', email: 'new@x.pk' }, google),
    ).toEqual([
      { field: 'name', leadValue: 'Ayesha Malik', googleValue: 'Ayesha Khan' },
      { field: 'phone', leadValue: '+923217654321', googleValue: '0300 1234567' },
      { field: 'email', leadValue: 'new@x.pk', googleValue: 'a@x.pk, b@x.pk' },
    ]);
  });

  it('gives null for what Google does not have', () => {
    expect(
      findDifferences(
        { ...LEAD, email: 'new@x.pk' },
        contact({ name: null, phones: [], emails: [] }),
      ),
    ).toEqual([
      { field: 'name', leadValue: 'Ayesha Khan', googleValue: null },
      { field: 'phone', leadValue: '+923001234567', googleValue: null },
      { field: 'email', leadValue: 'new@x.pk', googleValue: null },
    ]);
  });
});

describe('buildContactUpdate (AC-6)', () => {
  it('replaces the name and adds the new email and phone beside the old ones', () => {
    const lead = { name: 'Ayesha Malik', phone: '+923217654321', email: 'new@x.pk' };
    expect(buildContactUpdate(lead, contact())).toEqual({
      fields: ['names', 'phoneNumbers', 'emailAddresses'],
      person: {
        resourceName: 'people/c1',
        etag: 'tag',
        metadata: { sources: [SOURCE] },
        names: [{ unstructuredName: 'Ayesha Malik' }],
        phoneNumbers: [{ value: '0300 1234567', type: 'mobile' }, { value: '+923217654321' }],
        emailAddresses: [{ value: 'ayesha@old.com', type: 'home' }, { value: 'new@x.pk' }],
      },
    });
  });

  it('sends only what differs', () => {
    const update = buildContactUpdate({ ...LEAD, email: 'new@x.pk' }, contact());
    expect(update.fields).toEqual(['emailAddresses']);
    expect(update.person).not.toHaveProperty('names');
    expect(update.person).not.toHaveProperty('phoneNumbers');
  });
});

it('contactLink opens the contact in Google Contacts (AC-7)', () => {
  expect(contactLink('people/c123')).toBe('https://contacts.google.com/person/c123');
});
