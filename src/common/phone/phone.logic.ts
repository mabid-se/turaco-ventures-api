/**
 * Phone numbers are stored in one canonical E.164 form so the same customer
 * always matches during the duplicate check. Pure: no Nest, no database.
 */

export type PhoneNormalizationResult = { ok: true; phone: string } | { ok: false; message: string };

const MIN_E164_DIGITS = 8;
const MAX_E164_DIGITS = 15;
const MAX_COUNTRY_CODE_DIGITS = 3;

function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

/**
 * Build `+<country><national>` from the two fields the website form sends.
 * Leading zeros on the national number are local trunk prefixes (for example
 * Pakistan's `0300...`) and are not part of E.164.
 */
export function normalizePhone(countryCode: string, phoneNumber: string): PhoneNormalizationResult {
  const country = digitsOnly(countryCode).replace(/^0+/, '');

  if (country.length === 0) {
    return { ok: false, message: 'Country code is required' };
  }
  if (country.length > MAX_COUNTRY_CODE_DIGITS) {
    return { ok: false, message: 'Country code is too long' };
  }

  let national = digitsOnly(phoneNumber).replace(/^0+/, '');

  if (national.startsWith(country)) {
    national = national.slice(country.length);
  }
  national = national.replace(/^0+/, '');

  if (national.length === 0) {
    return { ok: false, message: 'Phone number is required' };
  }

  const totalDigits = country.length + national.length;
  if (totalDigits < MIN_E164_DIGITS) {
    return { ok: false, message: 'Phone number is too short' };
  }
  if (totalDigits > MAX_E164_DIGITS) {
    return { ok: false, message: 'Phone number is too long' };
  }

  return { ok: true, phone: `+${country}${national}` };
}

/**
 * The digits a phone search looks for: spaces, dashes, `+` and the leading zero
 * are dropped. Fewer than four digits would match almost every row, so those
 * searches only look at the other fields (`null` means "not a phone search").
 */
export function phoneSearchDigits(value: string): string | null {
  const digits = value.replace(/\D/g, '').replace(/^0+/, '');
  return digits.length >= 4 ? digits : null;
}
