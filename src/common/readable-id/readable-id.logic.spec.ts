import {
  isLongId,
  readLeadAddress,
  readNumberAddress,
  readSlugAddress,
  readVendorAddress,
} from './readable-id.logic.js';

describe('readable ids in addresses (M9-02)', () => {
  it('AC-3 knows a long id, in any letter case', () => {
    expect(isLongId('6124bc8a-1f0e-4c55-9d2b-0a1b2c3d4e5f')).toBe(true);
    expect(isLongId('6124BC8A-1F0E-4C55-9D2B-0A1B2C3D4E5F')).toBe(true);
    for (const value of [
      '',
      'hunza',
      '6124bc8a',
      'QT-2026-0001',
      'x6124bc8a-1f0e-4c55-9d2b-0a1b',
    ]) {
      expect(isLongId(value)).toBe(false);
    }
  });

  it('AC-1 reads a slug in any letter case and refuses anything else', () => {
    expect(readSlugAddress('Pine-Park-Shogran')).toBe('pine-park-shogran');
    for (const value of ['', 'pine park', 'pine--park', '../pine', 'pine%00', 'a'.repeat(81)]) {
      expect(readSlugAddress(value)).toBeNull();
    }
  });

  it('AC-1 reads a yearly number in any letter case, only with its own prefix', () => {
    const quotation = readNumberAddress('QT');
    expect(quotation('qt-2026-0001')).toBe('QT-2026-0001');
    expect(quotation('QT-2026-12345')).toBe('QT-2026-12345');
    for (const value of ['TR-2026-0001', 'QT-2026-1', 'QT-26-0001', 'QT-2026-0001 ', '2026-0001']) {
      expect(quotation(value)).toBeNull();
    }
  });

  it('AC-1 reads the dashed lead address as the saved lead number', () => {
    expect(readLeadAddress('TV-2611-58')).toBe('TV 2611.58');
    expect(readLeadAddress('tv-2611-58')).toBe('TV 2611.58');
    for (const value of ['TV 2611.58', 'TV-2611.58', 'TV-261158', 'QT-2611-58']) {
      expect(readLeadAddress(value)).toBeNull();
    }
  });

  it('AC-1 reads a vendor code as its saved number', () => {
    expect(readVendorAddress('TVN-001')).toBe(1);
    expect(readVendorAddress('tvn-1204')).toBe(1204);
    // Not how a code is written, or too big for the database column.
    for (const value of ['TVN-1', 'TVN-0001', 'TVN-', 'TV-001', 'TVN-99999999999']) {
      expect(readVendorAddress(value)).toBeNull();
    }
  });
});
