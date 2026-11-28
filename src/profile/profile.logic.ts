/**
 * Rules for a user editing their own profile. Pure: no Nest, no Prisma, no I/O.
 *
 * The session decides *whose* row changes; this file only decides what the
 * update contains. Phone cleaning is delegated to the one shared
 * `normalizePhone`, so users and leads store phones in the same E.164 form.
 * The M2-14 fields (city, emergency contact, date of birth...) are read in
 * `profile-fields.logic.ts`; this file puts every field together.
 */

import { normalizePhone } from '../common/phone/phone.logic.js';
import {
  readCity,
  readDateOfBirth,
  readEmergencyContact,
  readPreferredContact,
} from './profile-fields.logic.js';

export const PROFILE_AT_LEAST_ONE_MESSAGE = 'Send at least one profile field';
export const PROFILE_NAME_REQUIRED_MESSAGE = 'Name is required';
export const MAX_PROFILE_NAME_LENGTH = 100;

export const PREFERRED_CONTACTS = ['whatsapp', 'call'] as const;
export type PreferredContactValue = (typeof PREFERRED_CONTACTS)[number];

export type EmergencyContactInput = {
  name?: string | null;
  countryCode?: string | null;
  phoneNumber?: string | null;
};

export type ProfileUpdateInput = {
  name?: string | null;
  countryCode?: string | null;
  phoneNumber?: string | null;
  secondCountryCode?: string | null;
  secondPhoneNumber?: string | null;
  city?: string | null;
  preferredContact?: PreferredContactValue | null;
  emergencyContact?: EmergencyContactInput | null;
  /** `YYYY-MM-DD` */
  dateOfBirth?: string | null;
};

export type ProfileUpdate = {
  name?: string;
  phone?: string | null;
  secondPhone?: string | null;
  city?: string | null;
  preferredContact?: PreferredContactValue | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  /** `YYYY-MM-DD`; the service stores it as a date with no time. */
  dateOfBirth?: string | null;
};

export type ProfileField =
  | 'name'
  | 'phone'
  | 'secondPhone'
  | 'city'
  | 'preferredContact'
  | 'emergencyContact'
  | 'dateOfBirth';

export type ProfileUpdateProblem = {
  field:
    | 'name'
    | 'countryCode'
    | 'phoneNumber'
    | 'secondCountryCode'
    | 'secondPhoneNumber'
    | 'city'
    | 'emergencyContact'
    | 'dateOfBirth';
  message: string;
};

export type ProfileUpdateResult =
  { ok: true; update: ProfileUpdate } | { ok: false; problem: ProfileUpdateProblem };

/** One field's rule: writes into the update, or returns the problem. */
export type ProfileStep = (
  input: ProfileUpdateInput,
  update: ProfileUpdate,
  today: string,
) => ProfileUpdateProblem | null;

type PhoneFieldNames = {
  code: ProfileUpdateProblem['field'];
  number: ProfileUpdateProblem['field'];
};

function isSent(value: unknown): boolean {
  return value !== undefined && value !== null;
}

/** Each field and whether the body sent it (`null` counts where it clears). */
function sentFields(input: ProfileUpdateInput): Record<ProfileField, boolean> {
  return {
    name: isSent(input.name),
    phone: input.phoneNumber !== undefined,
    secondPhone: input.secondPhoneNumber !== undefined,
    city: input.city !== undefined,
    preferredContact: input.preferredContact !== undefined,
    emergencyContact: input.emergencyContact !== undefined,
    dateOfBirth: input.dateOfBirth !== undefined,
  };
}

/** Trimmed name length rule: 1 to 100 characters. */
const readName: ProfileStep = (input, update) => {
  if (!isSent(input.name)) {
    return null;
  }
  const name = (input.name ?? '').trim();
  if (name.length === 0) {
    return { field: 'name', message: PROFILE_NAME_REQUIRED_MESSAGE };
  }
  if (name.length > MAX_PROFILE_NAME_LENGTH) {
    return {
      field: 'name',
      message: `Name must be at most ${String(MAX_PROFILE_NAME_LENGTH)} characters`,
    };
  }
  update.name = name;
  return null;
};

/**
 * Country code and number travel together, except for the `null` removal form.
 * `undefined` means the phone was not sent; otherwise the E.164 phone or `null`.
 */
function readPhonePair(
  countryCode: string | null | undefined,
  phoneNumber: string | null | undefined,
  fields: PhoneFieldNames,
): { problem: ProfileUpdateProblem } | { phone: string | null } | undefined {
  if (phoneNumber === undefined) {
    return isSent(countryCode)
      ? { problem: { field: fields.number, message: 'Phone number is required' } }
      : undefined;
  }
  if (phoneNumber === null) {
    return { phone: null };
  }
  if (!isSent(countryCode)) {
    return { problem: { field: fields.code, message: 'Country code is required' } };
  }
  const normalized = normalizePhone(countryCode ?? '', phoneNumber);
  return normalized.ok
    ? { phone: normalized.phone }
    : { problem: { field: fields.number, message: normalized.message } };
}

const readMainPhone: ProfileStep = (input, update) => {
  const result = readPhonePair(input.countryCode, input.phoneNumber, {
    code: 'countryCode',
    number: 'phoneNumber',
  });
  if (result === undefined) {
    return null;
  }
  if ('problem' in result) {
    return result.problem;
  }
  update.phone = result.phone;
  return null;
};

const readSecondPhone: ProfileStep = (input, update) => {
  const result = readPhonePair(input.secondCountryCode, input.secondPhoneNumber, {
    code: 'secondCountryCode',
    number: 'secondPhoneNumber',
  });
  if (result === undefined) {
    return null;
  }
  if ('problem' in result) {
    return result.problem;
  }
  update.secondPhone = result.phone;
  return null;
};

const STEPS: readonly ProfileStep[] = [
  readMainPhone,
  readName,
  readSecondPhone,
  readCity,
  readPreferredContact,
  readEmergencyContact,
  readDateOfBirth,
];

/**
 * Turn a validated request body into the one-row update, or the first problem.
 * `today` is the Pakistan calendar day (`YYYY-MM-DD`), for the date-of-birth rule.
 */
export function buildProfileUpdate(input: ProfileUpdateInput, today: string): ProfileUpdateResult {
  // A lone country code is "sent" too, so it gets the "number is required" answer.
  const anySent =
    Object.values(sentFields(input)).some(Boolean) ||
    isSent(input.countryCode) ||
    isSent(input.secondCountryCode);
  if (!anySent) {
    return { ok: false, problem: { field: 'name', message: PROFILE_AT_LEAST_ONE_MESSAGE } };
  }

  const update: ProfileUpdate = {};
  for (const step of STEPS) {
    const problem = step(input, update, today);
    if (problem !== null) {
      return { ok: false, problem };
    }
  }
  return { ok: true, update };
}

/** The field *names* the log line may mention; never the values. */
export function changedProfileFields(input: ProfileUpdateInput): ProfileField[] {
  const sent = sentFields(input);
  return (Object.keys(sent) as ProfileField[]).filter((field) => sent[field]);
}

export const SIGN_IN_METHODS = ['email', 'google', 'facebook'] as const;
export type SignInMethod = (typeof SIGN_IN_METHODS)[number];

/** Better Auth calls an email-and-password login `credential`. */
const PROVIDER_FOR_METHOD: Record<SignInMethod, string> = {
  email: 'credential',
  google: 'google',
  facebook: 'facebook',
};

/** The person's sign-in methods from their account rows, in a fixed order. */
export function signInMethods(providerIds: readonly string[]): SignInMethod[] {
  return SIGN_IN_METHODS.filter((method) => providerIds.includes(PROVIDER_FOR_METHOD[method]));
}
