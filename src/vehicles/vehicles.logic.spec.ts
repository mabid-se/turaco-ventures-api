import { describe, expect, it } from 'vitest';
import {
  ALWAYS_VALID_VEHICLE_RATE_MESSAGE,
  buildCreateVehicleData,
  NO_CHANGES_MESSAGE,
  pickChanges,
  presentVehicleRate,
  vehicleRateClashMessage,
} from './vehicles.logic.js';

const RATE_ROW = {
  id: 'rate-1',
  pricePerDay: 25_000,
  costPrice: 20_000,
  validFrom: new Date('2026-06-01T00:00:00.000Z'),
  validTo: new Date('2026-08-31T00:00:00.000Z'),
  seasonLabel: 'Summer peak',
  deletedAt: null,
  updatedAt: new Date('2026-11-25T09:30:00.000Z'),
};

describe('vehicle write rules', () => {
  it('trims text and applies the documented defaults on create', () => {
    expect(
      buildCreateVehicleData({
        name: '  Toyota Prado ',
        type: 'jeep',
        capacity: 6,
        description: ' Four by four for the north ',
      }),
    ).toEqual({
      vendorId: null,
      name: 'Toyota Prado',
      type: 'jeep',
      capacity: 6,
      description: 'Four by four for the north',
      features: [],
      isPublished: false,
      isPricePublic: false,
    });
    expect(
      buildCreateVehicleData({
        name: 'Hiace',
        type: 'van',
        capacity: 12,
        description: 'Van',
        features: [' AC ', 'Roof rack'],
        vendorId: 'vendor-1',
        isPublished: true,
      }),
    ).toMatchObject({ features: ['AC', 'Roof rack'], vendorId: 'vendor-1', isPublished: true });
  });

  it('keeps only the fields that were sent and lets null clear a field', () => {
    expect(
      pickChanges({ name: 'Prado', vendorId: null, type: undefined }, ['name', 'vendorId', 'type']),
    ).toEqual({
      ok: true,
      data: { name: 'Prado', vendorId: null },
      fields: ['name', 'vendorId'],
    });
    expect(pickChanges({ other: 'ignored' }, ['name'])).toEqual({
      ok: false,
      message: NO_CHANGES_MESSAGE,
    });
  });
});

describe('vehicle rate view and messages', () => {
  it('shows the cost price only when allowed, and dates as plain days', () => {
    expect(presentVehicleRate(RATE_ROW, true)).toEqual({
      id: 'rate-1',
      pricePerDay: 25_000,
      costPrice: 20_000,
      validFrom: '2026-06-01',
      validTo: '2026-08-31',
      seasonLabel: 'Summer peak',
      archivedAt: null,
      updatedAt: '2026-11-25T09:30:00.000Z',
    });
    expect(Object.keys(presentVehicleRate(RATE_ROW, false))).not.toContain('costPrice');
  });

  it('names the clashing dates in words', () => {
    expect(
      vehicleRateClashMessage({ kind: 'overlap', validFrom: '2026-06-01', validTo: '2026-08-31' }),
    ).toBe('These dates overlap the rate from June 1st, 2026 to August 31st, 2026');
    expect(vehicleRateClashMessage({ kind: 'always-valid' })).toBe(
      ALWAYS_VALID_VEHICLE_RATE_MESSAGE,
    );
    expect(ALWAYS_VALID_VEHICLE_RATE_MESSAGE).toBe('This vehicle already has an always-valid rate');
  });
});
