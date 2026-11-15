import { normalizePhone, phoneSearchDigits } from './phone.logic.js';

describe('normalizePhone (pure E.164 normalization)', () => {
  it('turns a Pakistani local number into one E.164 value', () => {
    expect(normalizePhone('+92', '0300 1234567')).toEqual({
      ok: true,
      phone: '+923001234567',
    });
  });

  it('accepts a national number that already starts with the country code', () => {
    expect(normalizePhone('92', '923001234567')).toEqual({
      ok: true,
      phone: '+923001234567',
    });
  });

  it('keeps numbers from other countries intact', () => {
    expect(normalizePhone('1', '(555) 123-4567')).toEqual({
      ok: true,
      phone: '+15551234567',
    });
  });

  it('rejects an empty country code', () => {
    expect(normalizePhone('', '03001234567')).toEqual({
      ok: false,
      message: 'Country code is required',
    });
  });

  it('rejects a number that is too short after normalization', () => {
    expect(normalizePhone('92', '1234')).toEqual({
      ok: false,
      message: 'Phone number is too short',
    });
  });

  it('rejects a number that would exceed the E.164 maximum', () => {
    expect(normalizePhone('92', '12345678901234567890')).toEqual({
      ok: false,
      message: 'Phone number is too long',
    });
  });
});

describe('phoneSearchDigits (search over stored E.164 numbers)', () => {
  it('strips spaces, plus and leading zeros; null below 4 digits', () => {
    const cases: Array<[string, string | null]> = [
      ['0300 1234567', '3001234567'],
      ['+923001234567', '923001234567'],
      ['0300-123-4567', '3001234567'],
      ['3001234', '3001234'],
      ['123', null],
      ['no digits here', null],
    ];

    for (const [input, expected] of cases) {
      expect(phoneSearchDigits(input)).toBe(expected);
    }
  });
});
