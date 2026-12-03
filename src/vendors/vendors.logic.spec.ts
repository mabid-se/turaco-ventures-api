import {
  VENDOR_NO_CHANGES_MESSAGE,
  VENDOR_PHONE_PAIR_MESSAGE,
  buildCreateVendorData,
  buildUpdateVendorData,
  describeVendorChange,
  formatVendorCode,
  normalizeOptionalText,
  normalizeVendorTypes,
  parseVendorCodeSearch,
  type VendorSnapshot,
  type VendorWriteResult,
} from './vendors.logic.js';

const BASE_CREATE = {
  name: 'Karim Hotel Skardu',
  types: ['hotel'],
  countryCode: '+92',
  phoneNumber: '0300 1234567',
};

const SNAPSHOT: VendorSnapshot = {
  name: 'Karim Hotel Skardu',
  types: ['hotel', 'restaurant'],
  phone: '+923001234567',
  contactPerson: 'Karim Baig',
  secondaryContactName: null,
  secondaryPhone: null,
  city: 'Skardu',
  address: null,
  notes: null,
};

/** Reads the `field` of the first issue, or `null` when the write was accepted. */
function firstIssueField(result: VendorWriteResult<unknown>): string | null {
  return result.ok ? null : (result.issues[0]?.field ?? null);
}

function firstIssueMessage(result: VendorWriteResult<unknown>): string | null {
  return result.ok ? null : (result.issues[0]?.message ?? null);
}

describe('vendor logic (pure)', () => {
  it('trims optional text and turns empty text into null', () => {
    expect(normalizeOptionalText('  Skardu  ')).toBe('Skardu');
    expect(normalizeOptionalText('   ')).toBeNull();
    expect(normalizeOptionalText('')).toBeNull();
    expect(normalizeOptionalText(null)).toBeNull();
    expect(normalizeOptionalText(undefined)).toBeNull();
  });

  it('removes duplicate types and saves them in the fixed order', () => {
    expect(normalizeVendorTypes(['restaurant', 'hotel', 'hotel'])).toEqual(['hotel', 'restaurant']);
    expect(normalizeVendorTypes(['other', 'porter', 'guide'])).toEqual([
      'guide',
      'porter',
      'other',
    ]);
    expect(normalizeVendorTypes([])).toEqual([]);
  });

  it('formats TVN-007, TVN-999 and TVN-1000 from the code number (M3-09 AC-1)', () => {
    expect(formatVendorCode(1)).toBe('TVN-001');
    expect(formatVendorCode(7)).toBe('TVN-007');
    expect(formatVendorCode(999)).toBe('TVN-999');
    expect(formatVendorCode(1000)).toBe('TVN-1000');
  });

  it('parses TVN-007, tvn-7 and tvn7 as the same code; null for other text (M3-09 AC-2)', () => {
    const cases: Array<[string, number | null]> = [
      ['TVN-007', 7],
      ['tvn-7', 7],
      ['tvn7', 7],
      ['  TVN-1000  ', 1000],
      ['karim', null],
      ['tvn-', null],
      ['tvn-0', null],
      ['VN-0007', null],
      ['vn7', null],
      ['TVN-007 Hotel', null],
    ];

    for (const [input, expected] of cases) {
      expect(parseVendorCodeSearch(input)).toBe(expected);
    }
  });

  it('builds create data with E.164 phones, trimmed text and sorted types', () => {
    const result = buildCreateVendorData({
      name: '  Karim Hotel Skardu  ',
      types: ['restaurant', 'hotel', 'hotel'],
      contactPerson: '  Karim Baig ',
      countryCode: '+92',
      phoneNumber: '0300 1234567',
      secondaryContactName: '   ',
      secondaryCountryCode: '+92',
      secondaryPhoneNumber: '0345 1234567',
      city: ' Skardu ',
      address: '',
      notes: ' Prefers WhatsApp. ',
    });

    expect(result).toEqual({
      ok: true,
      data: {
        name: 'Karim Hotel Skardu',
        types: ['hotel', 'restaurant'],
        phone: '+923001234567',
        contactPerson: 'Karim Baig',
        secondaryContactName: null,
        secondaryPhone: '+923451234567',
        city: 'Skardu',
        address: null,
        notes: 'Prefers WhatsApp.',
      },
    });
  });

  it('refuses a create without a name, types or primary phone', () => {
    const noName = buildCreateVendorData({ ...BASE_CREATE, name: '   ' });
    expect(firstIssueField(noName)).toBe('name');

    const noTypes = buildCreateVendorData({ ...BASE_CREATE, types: [] });
    expect(firstIssueField(noTypes)).toBe('types');

    const noPhone = buildCreateVendorData({
      name: BASE_CREATE.name,
      types: BASE_CREATE.types,
    });
    expect(firstIssueField(noPhone)).toBe('phoneNumber');
    expect(firstIssueMessage(noPhone)).toBe('Phone number is required');
  });

  it('refuses only half of a phone pair', () => {
    const noNumber = buildCreateVendorData({ ...BASE_CREATE, phoneNumber: undefined });
    expect(firstIssueField(noNumber)).toBe('phoneNumber');
    expect(firstIssueMessage(noNumber)).toBe(VENDOR_PHONE_PAIR_MESSAGE);

    const noCountry = buildCreateVendorData({ ...BASE_CREATE, countryCode: undefined });
    expect(firstIssueField(noCountry)).toBe('countryCode');
    expect(firstIssueMessage(noCountry)).toBe(VENDOR_PHONE_PAIR_MESSAGE);

    const halfSecondary = buildCreateVendorData({
      ...BASE_CREATE,
      secondaryPhoneNumber: '0345 1234567',
    });
    expect(firstIssueField(halfSecondary)).toBe('secondaryCountryCode');
    expect(firstIssueMessage(halfSecondary)).toBe(VENDOR_PHONE_PAIR_MESSAGE);
  });

  it('passes normalizePhone errors through for both phones', () => {
    const primary = buildCreateVendorData({ ...BASE_CREATE, phoneNumber: '1234' });
    expect(firstIssueField(primary)).toBe('phoneNumber');
    expect(firstIssueMessage(primary)).toBe('Phone number is too short');

    const secondary = buildCreateVendorData({
      ...BASE_CREATE,
      secondaryCountryCode: '+92',
      secondaryPhoneNumber: '1234',
    });
    expect(firstIssueField(secondary)).toBe('secondaryPhoneNumber');
    expect(firstIssueMessage(secondary)).toBe('Phone number is too short');
  });

  it('refuses text longer than its limit', () => {
    const longName = buildCreateVendorData({ ...BASE_CREATE, name: 'a'.repeat(121) });
    expect(firstIssueField(longName)).toBe('name');

    const longNotes = buildCreateVendorData({ ...BASE_CREATE, notes: 'a'.repeat(2001) });
    expect(firstIssueField(longNotes)).toBe('notes');

    expect(buildCreateVendorData({ ...BASE_CREATE, notes: 'a'.repeat(2000) }).ok).toBe(true);
  });

  it('builds update data from a partial body and clears optional fields', () => {
    expect(buildUpdateVendorData({ city: 'Gilgit', address: null })).toEqual({
      ok: true,
      data: { city: 'Gilgit', address: null },
    });

    expect(
      buildUpdateVendorData({ secondaryCountryCode: null, secondaryPhoneNumber: null }),
    ).toEqual({ ok: true, data: { secondaryPhone: null } });

    expect(
      buildUpdateVendorData({
        name: ' Karim ',
        types: ['guide', 'guide'],
        countryCode: '+92',
        phoneNumber: '0300 1234567',
      }),
    ).toEqual({
      ok: true,
      data: { name: 'Karim', types: ['guide'], phone: '+923001234567' },
    });

    expect(buildUpdateVendorData({ contactPerson: '', notes: '   ' })).toEqual({
      ok: true,
      data: { contactPerson: null, notes: null },
    });
  });

  it('refuses clearing name, types or the primary phone on update', () => {
    const name = buildUpdateVendorData({ name: null });
    expect(firstIssueField(name)).toBe('name');

    const types = buildUpdateVendorData({ types: null });
    expect(firstIssueField(types)).toBe('types');

    const phone = buildUpdateVendorData({ countryCode: null, phoneNumber: null });
    expect(firstIssueField(phone)).toBe('phoneNumber');
    expect(firstIssueMessage(phone)).toBe('Phone number is required');
  });

  it('refuses an update body with nothing to change', () => {
    const result = buildUpdateVendorData({});
    expect(firstIssueField(result)).toBe('body');
    expect(firstIssueMessage(result)).toBe(VENDOR_NO_CHANGES_MESSAGE);
  });

  it('lists changed field names only, never values', () => {
    const changed = describeVendorChange(SNAPSHOT, {
      ...SNAPSHOT,
      name: 'Karim Hotel Skardu (new)',
      types: ['guide', 'hotel'],
      city: 'Gilgit',
    });

    expect(changed).toEqual(['name', 'types', 'city']);
    expect(changed.join(',')).not.toContain('Karim');
    expect(describeVendorChange(SNAPSHOT, { ...SNAPSHOT })).toEqual([]);
    // The same types in another order are not a change.
    expect(describeVendorChange(SNAPSHOT, { ...SNAPSHOT, types: ['restaurant', 'hotel'] })).toEqual(
      [],
    );
  });
});
