/**
 * Reads the id in an address (M9-02): a long id, a slug or a number. Pure: each
 * reader gives the value as it is saved in the database, or `null` when the
 * text cannot be one. Capital and small letters are the same.
 */

import { formatLeadNumber } from '../../leads/lead-number.logic.js';
import { formatVendorCode } from '../../vendors/vendors.logic.js';
import { isValidSlug } from '../slug/slug.logic.js';

const LONG_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The biggest whole number the `code_number` column holds. */
const MAX_CODE_NUMBER = 2_147_483_647;

/** The long id no row has: an unknown address is looked up as this one. */
export const NO_ITEM_ID = '00000000-0000-0000-0000-000000000000';

export function isLongId(value: string): boolean {
  return LONG_ID.test(value);
}

export function readSlugAddress(value: string): string | null {
  const slug = value.toLowerCase();
  return isValidSlug(slug) ? slug : null;
}

/** `QT-2026-0001` and the other numbers that start again each year. */
export function readNumberAddress(prefix: string): (value: string) => string | null {
  const pattern = new RegExp(`^${prefix}-\\d{4}-\\d{4,}$`);
  return (value) => {
    const number = value.toUpperCase();
    return pattern.test(number) ? number : null;
  };
}

/** `TV-2611-58` in an address is the lead saved and shown as `TV 2611.58`. */
export function readLeadAddress(value: string): string | null {
  const match = /^TV-(\d{4})-(\d{1,9})$/i.exec(value);
  return match === null ? null : formatLeadNumber(match[1], Number(match[2]));
}

/** `TVN-001` is the vendor whose saved code number is 1. */
export function readVendorAddress(value: string): number | null {
  const code = value.toUpperCase();
  const codeNumber = Number(/^TVN-(\d+)$/.exec(code)?.[1]);
  return codeNumber <= MAX_CODE_NUMBER && formatVendorCode(codeNumber) === code ? codeNumber : null;
}
