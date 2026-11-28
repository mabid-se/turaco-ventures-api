/**
 * The M2-14 profile fields: city, preferred contact, emergency contact and date
 * of birth. Pure: no Nest, no Prisma, no I/O. Each reader skips a field that
 * was not sent, clears it on `null`, and otherwise checks and writes it.
 */

import { normalizePhone } from '../common/phone/phone.logic.js';
import type { ProfileStep } from './profile.logic.js';

const MAX_CITY_LENGTH = 100;
const MAX_EMERGENCY_NAME_LENGTH = 100;
const EARLIEST_BIRTH_DATE = '1900-01-01';
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_FORMAT_MESSAGE = 'Date of birth must be a date like 1994-05-12';

export const readCity: ProfileStep = (input, update) => {
  if (input.city === undefined) {
    return null;
  }
  if (input.city === null) {
    update.city = null;
    return null;
  }
  const city = input.city.trim();
  if (city.length === 0) {
    return { field: 'city', message: 'City cannot be empty' };
  }
  if (city.length > MAX_CITY_LENGTH) {
    return {
      field: 'city',
      message: `City must be at most ${String(MAX_CITY_LENGTH)} characters`,
    };
  }
  update.city = city;
  return null;
};

/** The word itself is checked by the DTO (`whatsapp` or `call`). */
export const readPreferredContact: ProfileStep = (input, update) => {
  if (input.preferredContact !== undefined) {
    update.preferredContact = input.preferredContact;
  }
  return null;
};

function hasText(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** Name and phone are one unit: both are required, and `null` clears both. */
export const readEmergencyContact: ProfileStep = (input, update) => {
  const contact = input.emergencyContact;
  if (contact === undefined) {
    return null;
  }
  if (contact === null) {
    update.emergencyContactName = null;
    update.emergencyContactPhone = null;
    return null;
  }

  const name = (contact.name ?? '').trim();
  if (name.length === 0) {
    return { field: 'emergencyContact', message: 'Emergency contact name is required' };
  }
  if (name.length > MAX_EMERGENCY_NAME_LENGTH) {
    return {
      field: 'emergencyContact',
      message: `Emergency contact name must be at most ${String(MAX_EMERGENCY_NAME_LENGTH)} characters`,
    };
  }
  if (!hasText(contact.countryCode) || !hasText(contact.phoneNumber)) {
    return { field: 'emergencyContact', message: 'Emergency contact phone is required' };
  }

  const phone = normalizePhone(contact.countryCode, contact.phoneNumber);
  if (!phone.ok) {
    return { field: 'emergencyContact', message: phone.message };
  }
  update.emergencyContactName = name;
  update.emergencyContactPhone = phone.phone;
  return null;
};

/** `2026-02-30` is not a real day: the date must survive a round trip. */
function isRealDay(value: string): boolean {
  const match = DATE_ONLY.exec(value);
  if (match === null) {
    return false;
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/** A calendar day from 1900 up to today (Pakistan). `YYYY-MM-DD` strings compare in order. */
export const readDateOfBirth: ProfileStep = (input, update, today) => {
  const value = input.dateOfBirth;
  if (value === undefined) {
    return null;
  }
  if (value === null) {
    update.dateOfBirth = null;
    return null;
  }
  if (!isRealDay(value)) {
    return { field: 'dateOfBirth', message: DATE_FORMAT_MESSAGE };
  }
  if (value > today) {
    return { field: 'dateOfBirth', message: 'Date of birth cannot be in the future' };
  }
  if (value < EARLIEST_BIRTH_DATE) {
    return { field: 'dateOfBirth', message: 'Date of birth must be in 1900 or later' };
  }
  update.dateOfBirth = value;
  return null;
};
