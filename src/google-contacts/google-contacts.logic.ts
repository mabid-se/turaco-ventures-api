import { normalizePhone } from '../common/phone/phone.logic.js';

/**
 * Pure rules of M9-03: reading a Google contact, matching it by phone and
 * comparing it with a lead. No Nest, no database, no network.
 */

export const GOOGLE_NOT_ANSWERING_MESSAGE =
  'Google Contacts is not answering. The lead is saved; try again later';
export const GOOGLE_NOT_SET_UP_MESSAGE = 'Google Contacts is not set up';
export const CONTACT_GONE_MESSAGE = 'This contact is no longer in Google. Add it again';
export const CONTACT_ADDED_NOTE = 'Added to Google Contacts';
export const CONTACT_UPDATED_NOTE = 'Google contact updated';

/** A number without a country code is read as Pakistani. */
const HOME_COUNTRY = '92';

export type ContactValue = { value: string; type?: string };

export type GoogleContact = {
  /** Google's contact number, `people/c123`. */
  resourceName: string;
  etag: string | undefined;
  /** Google's own record of the saved contact; an update must send it back. */
  source: unknown;
  name: string | null;
  phones: ContactValue[];
  emails: ContactValue[];
};

export type LeadContact = { name: string; phone: string; email: string | null };

export const DIFFERENCE_FIELDS = ['name', 'phone', 'email'] as const;
export type Difference = {
  field: (typeof DIFFERENCE_FIELDS)[number];
  leadValue: string;
  googleValue: string | null;
};

/** What Google's `createContact` and `updateContact` take. */
export type PersonBody = {
  resourceName?: string;
  etag?: string;
  metadata?: { sources: unknown[] };
  names?: Array<{ unstructuredName: string }>;
  phoneNumbers?: ContactValue[];
  emailAddresses?: ContactValue[];
};
export type ContactUpdate = { fields: string[]; person: PersonBody };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function records(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function readValues(value: unknown): ContactValue[] {
  return records(value).flatMap((row) => {
    if (typeof row.value !== 'string') return [];
    return [{ value: row.value, ...(typeof row.type === 'string' ? { type: row.type } : {}) }];
  });
}

/** A saved contact from Google's answer; `null` for anything else. */
export function parseContact(body: unknown): GoogleContact | null {
  if (!isRecord(body) || typeof body.resourceName !== 'string') return null;
  const metadata = isRecord(body.metadata) ? body.metadata : {};
  const source = records(metadata.sources).find((row) => row.type === 'CONTACT');
  if (source === undefined) return null;
  const name = records(body.names)[0]?.displayName;
  return {
    resourceName: body.resourceName,
    etag: typeof body.etag === 'string' ? body.etag : undefined,
    source,
    name: typeof name === 'string' ? name : null,
    phones: readValues(body.phoneNumbers),
    emails: readValues(body.emailAddresses),
  };
}

/** One form for a number typed in any way (`+923001234567`), or `null`. */
export function phoneKey(typed: string): string | null {
  const text = typed.trim();
  const digits = text.replace(/\D/g, '');
  const international = text.startsWith('+') || digits.startsWith('00');
  const bare = digits.replace(/^0+/, '');
  if (international && !bare.startsWith(HOME_COUNTRY)) {
    return bare.length >= 8 && bare.length <= 15 ? `+${bare}` : null;
  }
  const result = normalizePhone(HOME_COUNTRY, bare);
  return result.ok ? result.phone : null;
}

function hasPhone(contact: GoogleContact, phone: string): boolean {
  const wanted = phoneKey(phone);
  return wanted !== null && contact.phones.some((row) => phoneKey(row.value) === wanted);
}

/** The first contact with this number, in Google's order. */
export function findByPhone(contacts: GoogleContact[], phone: string): GoogleContact | null {
  return contacts.find((contact) => hasPhone(contact, phone)) ?? null;
}

/** Letter case and extra spaces do not count (AC-5). */
function plain(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

function joined(values: ContactValue[]): string | null {
  return values.length === 0 ? null : values.map((row) => row.value).join(', ');
}

/** What the lead has and the contact does not (AC-5). An empty lead field is no difference. */
export function findDifferences(lead: LeadContact, contact: GoogleContact): Difference[] {
  const differences: Difference[] = [];
  if (plain(lead.name) !== plain(contact.name ?? '')) {
    differences.push({ field: 'name', leadValue: lead.name, googleValue: contact.name });
  }
  if (!hasPhone(contact, lead.phone)) {
    differences.push({
      field: 'phone',
      leadValue: lead.phone,
      googleValue: joined(contact.phones),
    });
  }
  const email = lead.email?.trim() ?? '';
  if (email !== '' && !contact.emails.some((row) => plain(row.value) === plain(email))) {
    differences.push({ field: 'email', leadValue: email, googleValue: joined(contact.emails) });
  }
  return differences;
}

/** A new contact has the name, phone and email only (Q3 A). */
export function buildNewContact(lead: LeadContact): PersonBody {
  const email = lead.email?.trim() ?? '';
  return {
    names: [{ unstructuredName: lead.name.trim() }],
    phoneNumbers: [{ value: lead.phone, type: 'mobile' }],
    ...(email === '' ? {} : { emailAddresses: [{ value: email }] }),
  };
}

/**
 * Q2 A: the name is replaced; a new phone or email goes beside the old ones.
 * Google replaces every field an update names, so the old values are sent back.
 */
export function buildContactUpdate(lead: LeadContact, contact: GoogleContact): ContactUpdate {
  const fields: string[] = [];
  const person: PersonBody = {
    resourceName: contact.resourceName,
    etag: contact.etag,
    metadata: { sources: [contact.source] },
  };
  for (const { field, leadValue } of findDifferences(lead, contact)) {
    if (field === 'name') {
      fields.push('names');
      person.names = [{ unstructuredName: leadValue.trim() }];
    } else if (field === 'phone') {
      fields.push('phoneNumbers');
      person.phoneNumbers = [...contact.phones, { value: leadValue }];
    } else {
      fields.push('emailAddresses');
      person.emailAddresses = [...contact.emails, { value: leadValue }];
    }
  }
  return { fields, person };
}

export function contactLink(resourceName: string): string {
  return `https://contacts.google.com/person/${resourceName.replace(/^people\//, '')}`;
}
