import { checkStaffChange, readCancelReason } from './booking-status.logic.js';

describe('M5-05 staff status changes', () => {
  it('AC-4 allowed status changes', () => {
    expect(checkStaffChange('pending', 'confirmed')).toBeNull();
    expect(checkStaffChange('pending', 'cancelled')).toBeNull();
    expect(checkStaffChange('confirmed', 'cancelled')).toBeNull();
    expect(checkStaffChange('confirmed', 'confirmed')).toBe('This request is already confirmed');
    expect(checkStaffChange('cancelled', 'confirmed')).toBe('This request is already cancelled');
    expect(checkStaffChange('cancelled', 'cancelled')).toBe('This request is already cancelled');
  });

  it('AC-5 cancel reason is trimmed and 5 to 300 characters', () => {
    const issue = {
      field: 'cancelReason',
      message: 'Give a reason of 5 to 300 characters',
    };
    expect(readCancelReason('  Hotel full  ')).toEqual({ ok: true, reason: 'Hotel full' });
    expect(readCancelReason('a'.repeat(300))).toEqual({ ok: true, reason: 'a'.repeat(300) });
    expect(readCancelReason('  no  ')).toEqual({ ok: false, issue });
    expect(readCancelReason('a'.repeat(301))).toEqual({ ok: false, issue });
    expect(readCancelReason(undefined)).toEqual({ ok: false, issue });
  });
});
