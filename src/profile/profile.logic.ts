/**
 * Rules for a user editing their own profile. Pure: no Nest, no Prisma, no I/O.
 *
 * The session decides *whose* row changes; this file only decides what the
 * update contains. Phone cleaning is delegated to the one shared
 * `normalizePhone`, so users and leads store phones in the same E.164 form.
 */

import { normalizePhone } from '../common/phone/phone.logic.js';

export const PROFILE_AT_LEAST_ONE_MESSAGE = 'Send at least one of name or phone';
export const PROFILE_NAME_REQUIRED_MESSAGE = 'Name is required';
export const MAX_PROFILE_NAME_LENGTH = 100;

export type ProfileUpdateInput = {
  name?: string | null;
  countryCode?: string | null;
  phoneNumber?: string | null;
};

export type ProfileUpdate = {
  name?: string;
  phone?: string | null;
};

export type ProfileField = 'name' | 'phone';

export type ProfileUpdateProblem = {
  field: 'name' | 'countryCode' | 'phoneNumber';
  message: string;
};

export type ProfileUpdateResult =
  { ok: true; update: ProfileUpdate } | { ok: false; problem: ProfileUpdateProblem };

type ReadResult<T> = { ok: true; value: T } | { ok: false; problem: ProfileUpdateProblem };

function hasName(input: ProfileUpdateInput): boolean {
  return input.name !== undefined && input.name !== null;
}

function hasCountryCode(input: ProfileUpdateInput): boolean {
  return input.countryCode !== undefined && input.countryCode !== null;
}

function hasPhoneNumber(input: ProfileUpdateInput): boolean {
  return input.phoneNumber !== undefined;
}

/** Trimmed name length rule: 1 to 100 characters. */
function readName(input: ProfileUpdateInput): ReadResult<string> {
  const name = (input.name ?? '').trim();
  if (name.length === 0) {
    return { ok: false, problem: { field: 'name', message: PROFILE_NAME_REQUIRED_MESSAGE } };
  }
  if (name.length > MAX_PROFILE_NAME_LENGTH) {
    return {
      ok: false,
      problem: {
        field: 'name',
        message: `Name must be at most ${String(MAX_PROFILE_NAME_LENGTH)} characters`,
      },
    };
  }
  return { ok: true, value: name };
}

/** Country code and number travel together, except for the `null` removal form. */
function checkPhonePair(input: ProfileUpdateInput): ProfileUpdateProblem | null {
  if (hasPhoneNumber(input) && !hasCountryCode(input) && input.phoneNumber !== null) {
    return { field: 'countryCode', message: 'Country code is required' };
  }
  if (!hasPhoneNumber(input) && hasCountryCode(input)) {
    return { field: 'phoneNumber', message: 'Phone number is required' };
  }
  return null;
}

function readPhone(input: ProfileUpdateInput): ReadResult<string | null> {
  if (input.phoneNumber === null) {
    return { ok: true, value: null };
  }
  const normalized = normalizePhone(input.countryCode ?? '', input.phoneNumber ?? '');
  return normalized.ok
    ? { ok: true, value: normalized.phone }
    : { ok: false, problem: { field: 'phoneNumber', message: normalized.message } };
}

/** Turn a validated request body into the one-row update, or the first problem. */
export function buildProfileUpdate(input: ProfileUpdateInput): ProfileUpdateResult {
  if (!hasName(input) && !hasPhoneNumber(input) && !hasCountryCode(input)) {
    return {
      ok: false,
      problem: { field: 'name', message: PROFILE_AT_LEAST_ONE_MESSAGE },
    };
  }

  const pairProblem = checkPhonePair(input);
  if (pairProblem !== null) {
    return { ok: false, problem: pairProblem };
  }

  const update: ProfileUpdate = {};

  if (hasName(input)) {
    const name = readName(input);
    if (!name.ok) {
      return { ok: false, problem: name.problem };
    }
    update.name = name.value;
  }

  if (hasPhoneNumber(input)) {
    const phone = readPhone(input);
    if (!phone.ok) {
      return { ok: false, problem: phone.problem };
    }
    update.phone = phone.value;
  }

  return { ok: true, update };
}

/** The field *names* the log line may mention; never the values. */
export function changedProfileFields(input: ProfileUpdateInput): ProfileField[] {
  const fields: ProfileField[] = [];
  if (hasName(input)) {
    fields.push('name');
  }
  if (hasPhoneNumber(input)) {
    fields.push('phone');
  }
  return fields;
}
