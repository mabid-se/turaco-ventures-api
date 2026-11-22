import { describe, expect, it } from 'vitest';
import {
  ALWAYS_VALID_RATE_CONFLICT_MESSAGE,
  buildCreateHotelData,
  costPriceForbidden,
  NO_CHANGES_MESSAGE,
  pickChanges,
  presentRate,
  rateClashMessage,
  roomTypeNameConflictMessage,
} from './hotels.logic.js';

const RATE_ROW = {
  id: 'rate-1',
  pricePerNight: 18_000,
  costPrice: 14_000,
  validFrom: new Date('2026-06-01T00:00:00.000Z'),
  validTo: new Date('2026-08-31T00:00:00.000Z'),
  seasonLabel: 'Summer peak',
  deletedAt: null,
  updatedAt: new Date('2026-11-23T09:30:00.000Z'),
};

describe('hotel write rules', () => {
  it('trims text and applies the documented defaults on create', () => {
    expect(
      buildCreateHotelData({
        destinationId: 'dest-1',
        name: '  Serena Gilgit ',
        address: ' Jutial, Gilgit ',
        amenities: [' Wi-Fi ', 'Parking'],
      }),
    ).toEqual({
      destinationId: 'dest-1',
      vendorId: null,
      name: 'Serena Gilgit',
      address: 'Jutial, Gilgit',
      starRating: null,
      amenities: ['Wi-Fi', 'Parking'],
      isPublished: false,
      isPricePublic: false,
    });
  });

  it('keeps only the fields that were sent and lets null clear a field', () => {
    const result = pickChanges({ name: 'New name', starRating: null, vendorId: undefined }, [
      'name',
      'starRating',
      'vendorId',
    ]);
    expect(result).toEqual({
      ok: true,
      data: { name: 'New name', starRating: null },
      fields: ['name', 'starRating'],
    });
  });

  it('refuses an update with nothing to change', () => {
    expect(pickChanges({ other: 'ignored' }, ['name'])).toEqual({
      ok: false,
      message: NO_CHANGES_MESSAGE,
    });
  });
});

describe('cost price visibility', () => {
  it('shows the cost price to the super admin only', () => {
    expect(presentRate(RATE_ROW, true)).toEqual({
      id: 'rate-1',
      pricePerNight: 18_000,
      costPrice: 14_000,
      validFrom: '2026-06-01',
      validTo: '2026-08-31',
      seasonLabel: 'Summer peak',
      archivedAt: null,
      updatedAt: '2026-11-23T09:30:00.000Z',
    });
    const hidden = presentRate(RATE_ROW, false);
    expect(Object.keys(hidden)).not.toContain('costPrice');
  });

  it('forbids a cost price in the body for every role but the super admin', () => {
    for (const role of ['admin', 'sales', 'operations', 'accounts', 'customer']) {
      expect(costPriceForbidden(role, { costPrice: null })).toBe(true);
      expect(costPriceForbidden(role, { pricePerNight: 1 })).toBe(false);
    }
    expect(costPriceForbidden('super_admin', { costPrice: 14_000 })).toBe(false);
  });
});

describe('hotel conflict messages', () => {
  it('names the clashing dates in words and the duplicate room type', () => {
    expect(
      rateClashMessage({ kind: 'overlap', validFrom: '2026-06-01', validTo: '2026-08-31' }),
    ).toBe('These dates overlap the rate from June 1st, 2026 to August 31st, 2026');
    expect(rateClashMessage({ kind: 'always-valid' })).toBe(ALWAYS_VALID_RATE_CONFLICT_MESSAGE);
    expect(roomTypeNameConflictMessage('Deluxe')).toBe(
      'This hotel already has a room type named Deluxe',
    );
  });
});
