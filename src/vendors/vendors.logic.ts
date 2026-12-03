/**
 * Rules for the staff vendor address book. Pure: no Nest, no Prisma, no I/O.
 *
 * Every value comes in as it arrived from the request, so the tests control the
 * input. Phones are cleaned by the one shared `normalizePhone`, which keeps
 * vendors, leads and profiles in the same E.164 form.
 */

import { normalizePhone } from '../common/phone/phone.logic.js';

/** The vendor types, in the order the API always saves them. */
export const VENDOR_TYPES = [
  'hotel',
  'transport',
  'guide',
  'restaurant',
  'campsite',
  'activity',
  'porter',
  'tour_operator',
  'other',
] as const;

export type VendorTypeValue = (typeof VENDOR_TYPES)[number];

export const VENDOR_NOT_FOUND_MESSAGE = 'Vendor not found';
export const VENDOR_NAME_REQUIRED_MESSAGE = 'Name is required';
export const VENDOR_TYPES_REQUIRED_MESSAGE = 'Choose at least one vendor type';
export const VENDOR_TYPE_UNKNOWN_MESSAGE = 'Unknown vendor type';
export const VENDOR_PHONE_REQUIRED_MESSAGE = 'Phone number is required';
export const VENDOR_PHONE_PAIR_MESSAGE = 'Send both country code and phone number';
export const VENDOR_NO_CHANGES_MESSAGE = 'Send at least one field to change';

/** The text limits from the API contract, in characters. */
export const VENDOR_TEXT_LIMITS = {
  name: 120,
  contactPerson: 120,
  secondaryContactName: 120,
  city: 100,
  address: 300,
  notes: 2000,
} as const;

export type VendorFieldIssue = { field: string; message: string };

const OPTIONAL_TEXT_FIELDS = [
  'contactPerson',
  'secondaryContactName',
  'city',
  'address',
  'notes',
] as const;

type OptionalTextField = (typeof OPTIONAL_TEXT_FIELDS)[number];

/** What the create and update bodies may carry. `null` means "clear this". */
export type VendorWriteInput = {
  name?: string | null;
  types?: string[] | null;
  countryCode?: string | null;
  phoneNumber?: string | null;
  secondaryCountryCode?: string | null;
  secondaryPhoneNumber?: string | null;
} & Partial<Record<OptionalTextField, string | null>>;

/** The row every create writes, and the shape an update is built from. */
export type VendorWriteData = {
  name: string;
  types: VendorTypeValue[];
  phone: string;
  contactPerson: string | null;
  secondaryContactName: string | null;
  secondaryPhone: string | null;
  city: string | null;
  address: string | null;
  notes: string | null;
};

export type VendorUpdateData = Partial<VendorWriteData>;
export type VendorWriteResult<T> =
  { ok: true; data: T } | { ok: false; issues: VendorFieldIssue[] };

type FieldResult<T> = { ok: true; value: T } | { ok: false; issue: VendorFieldIssue };

/** Trimmed text, or `null` when nothing but spaces was sent. */
export function normalizeOptionalText(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

/** Remove duplicate types and put them in the fixed VENDOR_TYPES order. */
export function normalizeVendorTypes(types: readonly string[]): VendorTypeValue[] {
  const seen = new Set(types);
  return VENDOR_TYPES.filter((type) => seen.has(type));
}

/** `TVN-` plus the code number padded to at least three digits (M3-09). */
export function formatVendorCode(codeNumber: number): string {
  return `TVN-${String(codeNumber).padStart(3, '0')}`;
}

/**
 * The code number a search phrase asks for, so `q=TVN-007`, `tvn-7` and `tvn7`
 * all find `TVN-007`. Anything else (a name, a phone, an old `VN-` code) answers `null`.
 */
export function parseVendorCodeSearch(value: string): number | null {
  const codeNumber = Number(/^tvn-?(\d+)$/i.exec(value.trim())?.[1] ?? 0);
  return codeNumber >= 1 ? codeNumber : null;
}

function isBlank(value: string | null | undefined): boolean {
  return value === null || value === undefined || value.trim().length === 0;
}

function tooLong(field: string, value: string): VendorFieldIssue | null {
  const limit = VENDOR_TEXT_LIMITS[field as keyof typeof VENDOR_TEXT_LIMITS];
  return value.length > limit
    ? { field, message: `${field} must be at most ${String(limit)} characters` }
    : null;
}

function readName(value: string | null | undefined): FieldResult<string> {
  if (isBlank(value)) {
    return { ok: false, issue: { field: 'name', message: VENDOR_NAME_REQUIRED_MESSAGE } };
  }
  const name = (value ?? '').trim();
  const issue = tooLong('name', name);
  return issue === null ? { ok: true, value: name } : { ok: false, issue };
}

function readTypes(values: readonly string[] | null | undefined): FieldResult<VendorTypeValue[]> {
  if (values === null || values === undefined || values.length === 0) {
    return { ok: false, issue: { field: 'types', message: VENDOR_TYPES_REQUIRED_MESSAGE } };
  }
  const unknown = values.some((value) => !(VENDOR_TYPES as readonly string[]).includes(value));
  if (unknown) {
    return { ok: false, issue: { field: 'types', message: VENDOR_TYPE_UNKNOWN_MESSAGE } };
  }
  return { ok: true, value: normalizeVendorTypes(values) };
}

function readOptionalText(
  field: OptionalTextField,
  value: string | null | undefined,
): FieldResult<string | null> {
  const text = normalizeOptionalText(value);
  if (text === null) {
    return { ok: true, value: null };
  }
  const issue = tooLong(field, text);
  return issue === null ? { ok: true, value: text } : { ok: false, issue };
}

const PRIMARY = { country: 'countryCode', number: 'phoneNumber' } as const;
const SECONDARY = { country: 'secondaryCountryCode', number: 'secondaryPhoneNumber' } as const;

/** Both halves of a phone, or `null` when neither was sent. */
function readPhonePair(
  countryCode: string | null | undefined,
  phoneNumber: string | null | undefined,
  fields: { country: string; number: string },
): FieldResult<string | null> {
  if (isBlank(countryCode) && isBlank(phoneNumber)) {
    return { ok: true, value: null };
  }
  if (isBlank(countryCode)) {
    return { ok: false, issue: { field: fields.country, message: VENDOR_PHONE_PAIR_MESSAGE } };
  }
  if (isBlank(phoneNumber)) {
    return { ok: false, issue: { field: fields.number, message: VENDOR_PHONE_PAIR_MESSAGE } };
  }

  const normalized = normalizePhone(countryCode ?? '', phoneNumber ?? '');
  return normalized.ok
    ? { ok: true, value: normalized.phone }
    : { ok: false, issue: { field: fields.number, message: normalized.message } };
}

/** The primary phone is required, and a pair that is emptied is not "cleared". */
function readPrimaryPhone(input: VendorWriteInput): FieldResult<string> {
  const pair = readPhonePair(input.countryCode, input.phoneNumber, PRIMARY);
  if (!pair.ok) {
    return pair;
  }
  return pair.value === null
    ? { ok: false, issue: { field: 'phoneNumber', message: VENDOR_PHONE_REQUIRED_MESSAGE } }
    : { ok: true, value: pair.value };
}

/** Keep the value when the field is valid, otherwise collect its field error. */
function applyField<K extends keyof VendorWriteData>(
  data: Partial<VendorWriteData>,
  key: K,
  result: FieldResult<VendorWriteData[K]>,
  issues: VendorFieldIssue[],
): void {
  if (result.ok) {
    data[key] = result.value;
  } else {
    issues.push(result.issue);
  }
}

/** Apply every optional text field the body actually carries. */
function applyOptionalTexts(
  input: VendorWriteInput,
  data: Partial<VendorWriteData>,
  issues: VendorFieldIssue[],
): void {
  for (const field of OPTIONAL_TEXT_FIELDS) {
    if (input[field] !== undefined) {
      applyField(data, field, readOptionalText(field, input[field]), issues);
    }
  }
}

/** Every problem in a create body, in field order; empty when it may be saved. */
export function buildCreateVendorData(input: VendorWriteInput): VendorWriteResult<VendorWriteData> {
  const issues: VendorFieldIssue[] = [];
  const data = {
    contactPerson: null,
    secondaryContactName: null,
    secondaryPhone: null,
    city: null,
    address: null,
    notes: null,
  } as VendorWriteData;

  applyField(data, 'name', readName(input.name), issues);
  applyField(data, 'types', readTypes(input.types), issues);
  applyField(data, 'phone', readPrimaryPhone(input), issues);
  applyField(
    data,
    'secondaryPhone',
    readPhonePair(input.secondaryCountryCode, input.secondaryPhoneNumber, SECONDARY),
    issues,
  );
  applyOptionalTexts(input, data, issues);

  return issues.length > 0 ? { ok: false, issues } : { ok: true, data };
}

/**
 * The one-row update for a PATCH body: only the fields that were sent, with the
 * optional text fields cleared by `null` or empty text. The primary phone, the
 * name and the types may change but never be cleared.
 */
export function buildUpdateVendorData(
  input: VendorWriteInput,
): VendorWriteResult<VendorUpdateData> {
  const issues: VendorFieldIssue[] = [];
  const data: VendorUpdateData = {};

  if (input.name !== undefined) {
    applyField(data, 'name', readName(input.name), issues);
  }
  if (input.types !== undefined) {
    applyField(data, 'types', readTypes(input.types), issues);
  }
  if (input.countryCode !== undefined || input.phoneNumber !== undefined) {
    applyField(data, 'phone', readPrimaryPhone(input), issues);
  }
  if (input.secondaryCountryCode !== undefined || input.secondaryPhoneNumber !== undefined) {
    applyField(
      data,
      'secondaryPhone',
      readPhonePair(input.secondaryCountryCode, input.secondaryPhoneNumber, SECONDARY),
      issues,
    );
  }
  applyOptionalTexts(input, data, issues);

  if (issues.length > 0) {
    return { ok: false, issues };
  }
  if (Object.keys(data).length === 0) {
    return { ok: false, issues: [{ field: 'body', message: VENDOR_NO_CHANGES_MESSAGE }] };
  }
  return { ok: true, data };
}

/** The vendor fields a log line may name, in the API contract order. */
const CHANGE_FIELDS = [
  'name',
  'types',
  'phone',
  'contactPerson',
  'secondaryContactName',
  'secondaryPhone',
  'city',
  'address',
  'notes',
] as const;

/** What `describeVendorChange` compares: a saved row, before and after. */
export type VendorSnapshot = VendorWriteData;

function sameValue(
  field: (typeof CHANGE_FIELDS)[number],
  before: unknown,
  after: unknown,
): boolean {
  if (field !== 'types') {
    return before === after;
  }
  const left = normalizeVendorTypes((before ?? []) as readonly string[]).join(',');
  const right = normalizeVendorTypes((after ?? []) as readonly string[]).join(',');
  return left === right;
}

/** The *names* of the fields that really changed; never a value. */
export function describeVendorChange(before: VendorSnapshot, after: VendorSnapshot): string[] {
  return CHANGE_FIELDS.filter((field) => !sameValue(field, before[field], after[field]));
}
