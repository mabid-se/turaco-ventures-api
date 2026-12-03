import { checkStaffChange } from './booking-status.logic.js';

describe('M5-05 staff status changes', () => {
  it('AC-4 allowed status changes', () => {
    expect(checkStaffChange('pending', 'confirmed')).toBeNull();
    expect(checkStaffChange('pending', 'cancelled')).toBeNull();
    expect(checkStaffChange('confirmed', 'cancelled')).toBeNull();
    expect(checkStaffChange('confirmed', 'confirmed')).toBe('This request is already confirmed');
    expect(checkStaffChange('cancelled', 'confirmed')).toBe('This request is already cancelled');
    expect(checkStaffChange('cancelled', 'cancelled')).toBe('This request is already cancelled');
  });
});
