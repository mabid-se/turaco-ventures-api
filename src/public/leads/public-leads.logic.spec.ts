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

  it('rejects a trip request without a trip or destination', () => {
    expect(validateLeadRequestRules({ ...base, requestType: 'trip', days: 4 })).toEqual([
      { field: 'tripId', message: 'Choose a trip or destination' },
    ]);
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

  it('rejects a trip request without days or both dates', () => {
    expect(validateLeadRequestRules({ ...base, requestType: 'trip', tripId: 'trip-1' })).toEqual([
      { field: 'days', message: 'Add the number of days or both travel dates' },
    ]);
  });

  it('rejects a hotel request without hotels', () => {
    expect(
      validateLeadRequestRules({
        ...base,
        requestType: 'hotel',
        travelStartDate: '2026-11-10',
        travelEndDate: '2026-11-12',
      }),
    ).toEqual([{ field: 'hotels', message: 'Choose at least one hotel' }]);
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

  it('rejects a hotel item without rooms', () => {
    expect(
      validateLeadRequestRules({
        ...base,
        requestType: 'hotel',
        travelStartDate: '2026-11-10',
        travelEndDate: '2026-11-12',
        hotels: [{ roomTypeId: null, rooms: null }],
      }),
    ).toEqual([{ field: 'hotels.0.rooms', message: 'At least one room is required' }]);
  });

  it('rejects a transport request without vehicles or a start date', () => {
    expect(validateLeadRequestRules({ ...base, requestType: 'transport' })).toEqual([
      { field: 'travelStartDate', message: 'Pick-up date is required' },
      { field: 'days', message: 'Add the number of days or an end date' },
      { field: 'vehicles', message: 'Choose at least one vehicle' },
    ]);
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
  it('returns the add-on note when no hotels and no vehicles are chosen', () => {
    expect(buildAddOnNote({ hotelCount: 0, vehicleCount: 0 })).toBe(
      'This request does not include hotels or vehicles; they are optional add-ons.',
    );
  });

  it('returns no add-on note when a hotel is chosen', () => {
    expect(buildAddOnNote({ hotelCount: 1, vehicleCount: 0 })).toBeNull();
  });

  it('returns no add-on note when a vehicle is chosen', () => {
    expect(buildAddOnNote({ hotelCount: 0, vehicleCount: 1 })).toBeNull();
  });
});
