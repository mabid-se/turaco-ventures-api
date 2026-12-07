import {
  buildAddOnNote,
  buildDuplicateNoteText,
  normalizeDestinationText,
  validateLeadDates,
  validateLeadRequestRules,
} from './public-leads.logic.js';

describe('validateLeadDates', () => {
  it('derives trip days from both travel dates', () => {
    expect(
      validateLeadDates({
        requestType: 'trip',
        travelStartDate: '2026-11-10',
        travelEndDate: '2026-11-15',
        today: '2026-11-06',
      }),
    ).toEqual({ ok: true, days: 5 });
  });

  it('counts hotel nights from check-in and check-out', () => {
    expect(
      validateLeadDates({
        requestType: 'hotel',
        travelStartDate: '2026-11-10',
        travelEndDate: '2026-11-13',
        today: '2026-11-06',
      }),
    ).toEqual({ ok: true, days: 3 });
  });

  it('rejects a start date in the past', () => {
    expect(
      validateLeadDates({
        requestType: 'trip',
        travelStartDate: '2026-11-05',
        travelEndDate: null,
        today: '2026-11-06',
      }),
    ).toEqual({
      ok: false,
      field: 'travelStartDate',
      message: 'Travel start date cannot be in the past',
    });
  });

  it('rejects an end date before the start date', () => {
    expect(
      validateLeadDates({
        requestType: 'trip',
        travelStartDate: '2026-11-10',
        travelEndDate: '2026-11-09',
        today: '2026-11-06',
      }),
    ).toEqual({
      ok: false,
      field: 'travelEndDate',
      message: 'Travel end date cannot be before the start date',
    });
  });

  it('rejects a hotel stay with no night', () => {
    expect(
      validateLeadDates({
        requestType: 'hotel',
        travelStartDate: '2026-11-10',
        travelEndDate: '2026-11-10',
        today: '2026-11-06',
      }),
    ).toEqual({
      ok: false,
      field: 'travelEndDate',
      message: 'Check-out date must be after check-in date',
    });
  });

  it('rejects an end date without a start date', () => {
    expect(
      validateLeadDates({
        requestType: 'transport',
        travelStartDate: null,
        travelEndDate: '2026-11-10',
        today: '2026-11-06',
      }),
    ).toEqual({
      ok: false,
      field: 'travelStartDate',
      message: 'Add a start date',
    });
  });

  it('leaves days empty when no dates are sent', () => {
    expect(
      validateLeadDates({
        requestType: 'trip',
        travelStartDate: null,
        travelEndDate: null,
        today: '2026-11-06',
      }),
    ).toEqual({ ok: true, days: null });
  });
});

describe('validateLeadRequestRules', () => {
  const base = {
    tripId: null,
    departureId: null,
    destinationId: null,
    destinationText: null,
    travelStartDate: null,
    travelEndDate: null,
    days: null,
    rooms: null,
    hotels: [],
    vehicles: [],
  } as const;

  it('accepts a trip request with a trip and days', () => {
    expect(
      validateLeadRequestRules({
        ...base,
        requestType: 'trip',
        tripId: 'trip-1',
        days: 4,
      }),
    ).toEqual([]);
  });

  it('AC-1 M4-13 accepts a not-sure trip with no days and no dates', () => {
    expect(validateLeadRequestRules({ ...base, requestType: 'trip' })).toEqual([]);
  });

  it('rejects a departure without a trip', () => {
    expect(
      validateLeadRequestRules({
        ...base,
        requestType: 'trip',
        destinationText: 'Hunza',
        departureId: 'departure-1',
        days: 4,
      }),
    ).toEqual([{ field: 'departureId', message: 'A departure needs a trip' }]);
  });

  it('AC-2 M4-13 accepts a trip with a start date but no days', () => {
    expect(
      validateLeadRequestRules({
        ...base,
        requestType: 'trip',
        tripId: 'trip-1',
        travelStartDate: '2026-11-10',
      }),
    ).toEqual([]);
  });

  it('AC-3 M4-13 accepts a not-sure hotel with no hotel, destination or rooms', () => {
    expect(
      validateLeadRequestRules({
        ...base,
        requestType: 'hotel',
        travelStartDate: '2026-11-10',
        travelEndDate: '2026-11-12',
      }),
    ).toEqual([]);
  });

  it('accepts a hotel request with a destination and rooms and no hotel', () => {
    expect(
      validateLeadRequestRules({
        ...base,
        requestType: 'hotel',
        destinationId: 'destination-1',
        rooms: 2,
        travelStartDate: '2026-11-10',
        travelEndDate: '2026-11-12',
      }),
    ).toEqual([]);
  });

  it('M4-13 accepts a destination-only hotel request with no rooms', () => {
    expect(
      validateLeadRequestRules({
        ...base,
        requestType: 'hotel',
        destinationText: 'Fairy Meadows',
        travelStartDate: '2026-11-10',
        travelEndDate: '2026-11-12',
      }),
    ).toEqual([]);
  });

  it('still refuses a room count below one', () => {
    expect(
      validateLeadRequestRules({
        ...base,
        requestType: 'hotel',
        destinationText: 'Fairy Meadows',
        rooms: 0,
        travelStartDate: '2026-11-10',
        travelEndDate: '2026-11-12',
      }),
    ).toEqual([{ field: 'rooms', message: 'At least one room is required' }]);
  });

  it('refuses top-level rooms with hotels', () => {
    expect(
      validateLeadRequestRules({
        ...base,
        requestType: 'hotel',
        rooms: 2,
        travelStartDate: '2026-11-10',
        travelEndDate: '2026-11-12',
        hotels: [{ roomTypeId: null, rooms: 1 }],
      }),
    ).toEqual([{ field: 'rooms', message: 'Send the rooms with each chosen hotel' }]);
  });

  it('refuses rooms on trip and transport requests', () => {
    expect(
      validateLeadRequestRules({
        ...base,
        requestType: 'trip',
        tripId: 'trip-1',
        days: 4,
        rooms: 1,
      }),
    ).toEqual([{ field: 'rooms', message: 'Rooms are only for a hotel request' }]);

    expect(
      validateLeadRequestRules({
        ...base,
        requestType: 'transport',
        travelStartDate: '2026-11-10',
        days: 2,
        rooms: 1,
        vehicles: [{ vehicles: 1 }],
      }),
    ).toEqual([{ field: 'rooms', message: 'Rooms are only for a hotel request' }]);
  });

  it('accepts a hotel item with no room type when rooms are given', () => {
    expect(
      validateLeadRequestRules({
        ...base,
        requestType: 'hotel',
        travelStartDate: '2026-11-10',
        travelEndDate: '2026-11-12',
        hotels: [{ roomTypeId: null, rooms: 2 }],
      }),
    ).toEqual([]);
  });

  it('AC-4 M4-13 accepts a hotel item without rooms', () => {
    expect(
      validateLeadRequestRules({
        ...base,
        requestType: 'hotel',
        travelStartDate: '2026-11-10',
        travelEndDate: '2026-11-12',
        hotels: [{ roomTypeId: null, rooms: null }],
      }),
    ).toEqual([]);
  });

  it('still refuses a hotel item with zero rooms', () => {
    expect(
      validateLeadRequestRules({
        ...base,
        requestType: 'hotel',
        travelStartDate: '2026-11-10',
        travelEndDate: '2026-11-12',
        hotels: [{ roomTypeId: null, rooms: 0 }],
      }),
    ).toEqual([{ field: 'hotels.0.rooms', message: 'At least one room is required' }]);
  });

  it('rejects a transport request without a start date or days', () => {
    expect(validateLeadRequestRules({ ...base, requestType: 'transport' })).toEqual([
      { field: 'travelStartDate', message: 'Pick-up date is required' },
      { field: 'days', message: 'Add the number of days or an end date' },
    ]);
  });

  it('AC-5 M4-13 accepts a not-sure transport request with no vehicles', () => {
    expect(
      validateLeadRequestRules({
        ...base,
        requestType: 'transport',
        travelStartDate: '2026-11-10',
        days: 2,
      }),
    ).toEqual([]);
  });

  it('AC-6 M4-13 accepts a vehicle item without a count', () => {
    expect(
      validateLeadRequestRules({
        ...base,
        requestType: 'transport',
        travelStartDate: '2026-11-10',
        days: 2,
        vehicles: [{ vehicles: null }],
      }),
    ).toEqual([]);
  });

  it('rejects a vehicle item without a vehicle count', () => {
    expect(
      validateLeadRequestRules({
        ...base,
        requestType: 'transport',
        travelStartDate: '2026-11-10',
        days: 2,
        vehicles: [{ vehicles: 0 }],
      }),
    ).toEqual([{ field: 'vehicles.0.vehicles', message: 'At least one vehicle is required' }]);
  });

  it('rejects mixed hotel and vehicle items', () => {
    expect(
      validateLeadRequestRules({
        ...base,
        requestType: 'hotel',
        travelStartDate: '2026-11-10',
        travelEndDate: '2026-11-12',
        hotels: [{ roomTypeId: 'room-1', rooms: 1 }],
        vehicles: [{ vehicles: 1 }],
      }),
    ).toEqual([{ field: 'vehicles', message: 'Vehicles are not part of a hotel request' }]);
  });
});

describe('normalizeDestinationText', () => {
  it('trims and collapses spaces', () => {
    expect(normalizeDestinationText('  Hunza   Valley  ')).toBe('Hunza Valley');
  });

  it('turns blank text into null', () => {
    expect(normalizeDestinationText('   ')).toBeNull();
  });

  it('keeps a missing value as null', () => {
    expect(normalizeDestinationText(undefined)).toBeNull();
  });
});

describe('buildDuplicateNoteText', () => {
  it('writes the human-readable Pakistan date', () => {
    expect(buildDuplicateNoteText(new Date('2026-11-06T10:00:00.000Z'))).toBe(
      'The customer sent the same request again on November 6th, 2026',
    );
  });
});

describe('buildAddOnNote', () => {
  it('returns the add-on note when a trip has no hotels and no vehicles', () => {
    expect(buildAddOnNote({ requestType: 'trip', hotelCount: 0, vehicleCount: 0 })).toBe(
      'This request does not include hotels or vehicles; they are optional add-ons.',
    );
  });

  it('returns no add-on note when a hotel is chosen', () => {
    expect(buildAddOnNote({ requestType: 'trip', hotelCount: 1, vehicleCount: 0 })).toBeNull();
  });

  it('returns no add-on note when a vehicle is chosen', () => {
    expect(buildAddOnNote({ requestType: 'trip', hotelCount: 0, vehicleCount: 1 })).toBeNull();
  });

  it('AC-8 M4-13 returns no add-on note for a not-sure hotel or transport request', () => {
    expect(buildAddOnNote({ requestType: 'hotel', hotelCount: 0, vehicleCount: 0 })).toBeNull();
    expect(buildAddOnNote({ requestType: 'transport', hotelCount: 0, vehicleCount: 0 })).toBeNull();
  });
});
