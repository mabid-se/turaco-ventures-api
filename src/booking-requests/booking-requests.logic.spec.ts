import {
  canCustomerCancel,
  checkBookingDates,
  ONE_ITEM_MESSAGE,
  pickBookingItem,
} from './booking-requests.logic.js';

describe('M5-04 booking request rules', () => {
  it('AC-2 exactly one item', () => {
    expect(pickBookingItem({ tripId: 't1' })).toEqual({ kind: 'trip', id: 't1' });
    expect(pickBookingItem({ hotelId: 'h1' })).toEqual({ kind: 'hotel', id: 'h1' });
    expect(pickBookingItem({ vehicleId: 'v1' })).toEqual({ kind: 'vehicle', id: 'v1' });
    expect(pickBookingItem({})).toBeNull();
    expect(pickBookingItem({ tripId: 't1', hotelId: 'h1' })).toBeNull();
    expect(ONE_ITEM_MESSAGE).toBe('Choose one trip, hotel or vehicle');
  });

  it('AC-4 dates and people rules', () => {
    const today = '2026-12-03';
    expect(
      checkBookingDates({ travelStartDate: '2026-12-03', travelEndDate: null, today }),
    ).toEqual([]);
    expect(
      checkBookingDates({ travelStartDate: '2026-12-02', travelEndDate: null, today }),
    ).toEqual([{ field: 'travelStartDate', message: 'Travel start date cannot be in the past' }]);
    expect(
      checkBookingDates({ travelStartDate: '2026-12-10', travelEndDate: '2026-12-09', today }),
    ).toEqual([
      { field: 'travelEndDate', message: 'Travel end date cannot be before the start date' },
    ]);
    expect(
      checkBookingDates({ travelStartDate: '2026-02-30', travelEndDate: null, today }),
    ).toEqual([{ field: 'travelStartDate', message: 'must be a real date' }]);
  });

  it('AC-7 only pending requests can be cancelled', () => {
    expect(canCustomerCancel('pending')).toBe(true);
    expect(canCustomerCancel('confirmed')).toBe(false);
    expect(canCustomerCancel('cancelled')).toBe(false);
  });
});
