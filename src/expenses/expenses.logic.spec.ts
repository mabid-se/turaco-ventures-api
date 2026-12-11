import {
  DEFAULT_EXPENSE_CATEGORIES,
  EDIT_WINDOW_MESSAGE,
  NOT_ASSIGNED_MESSAGE,
  NOT_YOUR_EXPENSE_MESSAGE,
  checkExpenseEdit,
  checkRunAccess,
  expenseDays,
  expenseEditableUntil,
  isAssignedToRun,
  isSpentAtInFuture,
  pakistanDayEnd,
  pakistanDayStart,
} from './expenses.logic.js';

const BILAL = 'bilal-id';
const SARA = 'sara-id';

describe('M6-02 expense rules', () => {
  it('AC-1 the ten default categories', () => {
    expect([...DEFAULT_EXPENSE_CATEGORIES].sort()).toEqual([
      'Accommodation',
      'Activities',
      'Entry tickets',
      'Fuel',
      'Meals',
      'Miscellaneous',
      'Parking',
      'Tips',
      'Toll',
      'Vehicle rent',
    ]);
  });

  it('AC-7 edit window from the run end date', () => {
    // A run ending November 1st is editable until the end of November 2nd, Pakistan time (UTC+5).
    expect(expenseEditableUntil('2026-11-01').toISOString()).toBe('2026-11-02T19:00:00.000Z');
    expect(expenseEditableUntil('2026-12-31').toISOString()).toBe('2027-01-01T19:00:00.000Z');

    const until = expenseEditableUntil('2026-11-01');
    const own = { canEditAll: false, actorId: BILAL, addedById: BILAL, editableUntil: until };
    expect(checkExpenseEdit({ ...own, now: new Date('2026-11-02T18:59:59.999Z') })).toBeNull();
    expect(checkExpenseEdit({ ...own, now: new Date('2026-11-02T19:00:00.000Z') })).toBe(
      EDIT_WINDOW_MESSAGE,
    );
  });

  it('AC-6 operations edits only its own; accounts edits any row at any time', () => {
    const late = new Date('2027-06-01T00:00:00.000Z');
    const until = expenseEditableUntil('2026-11-01');
    expect(
      checkExpenseEdit({
        canEditAll: false,
        actorId: BILAL,
        addedById: SARA,
        editableUntil: until,
        now: new Date('2026-11-01T10:00:00.000Z'),
      }),
    ).toBe(NOT_YOUR_EXPENSE_MESSAGE);
    expect(
      checkExpenseEdit({
        canEditAll: true,
        actorId: SARA,
        addedById: BILAL,
        editableUntil: until,
        now: late,
      }),
    ).toBeNull();
  });

  it('AC-6 a run is open to its assigned staff, or to roles that see every run', () => {
    const run = { staff: [{ userId: BILAL }] };
    expect(isAssignedToRun(run, BILAL)).toBe(true);
    expect(isAssignedToRun(run, SARA)).toBe(false);
    expect(checkRunAccess({ canSeeAllRuns: false, assigned: true })).toBeNull();
    expect(checkRunAccess({ canSeeAllRuns: true, assigned: false })).toBeNull();
    expect(checkRunAccess({ canSeeAllRuns: false, assigned: false })).toBe(NOT_ASSIGNED_MESSAGE);
  });

  it('M6-01b AC-5 assigned means on the staff list', () => {
    // Bilal created the run but is no longer on its staff list; Sara is.
    const run = { createdById: BILAL, staff: [{ userId: SARA }] };
    expect(isAssignedToRun(run, SARA)).toBe(true);
    expect(isAssignedToRun(run, BILAL)).toBe(false);
    expect(isAssignedToRun({ staff: [] }, BILAL)).toBe(false);
  });

  it('AC-3 spentAt may not be in the future (5 minutes of clock drift allowed)', () => {
    const now = new Date('2026-12-05T10:00:00.000Z');
    expect(isSpentAtInFuture(new Date('2026-12-05T09:00:00.000Z'), now)).toBe(false);
    expect(isSpentAtInFuture(new Date('2026-12-05T10:04:59.000Z'), now)).toBe(false);
    expect(isSpentAtInFuture(new Date('2026-12-05T10:05:01.000Z'), now)).toBe(true);
  });

  it('AC-5 date filters use Pakistan days', () => {
    expect(pakistanDayStart('2026-11-03').toISOString()).toBe('2026-11-02T19:00:00.000Z');
    expect(pakistanDayEnd('2026-11-03').toISOString()).toBe('2026-11-03T19:00:00.000Z');
  });
});

describe('M6-02b expense day totals', () => {
  it('AC-1 count and amount per Pakistan day, newest first', () => {
    const rows = [
      { spentAt: new Date('2026-12-10T07:00:00.000Z'), amount: 12_600 },
      { spentAt: new Date('2026-12-09T05:00:00.000Z'), amount: 9_000 },
      { spentAt: new Date('2026-12-10T04:00:00.000Z'), amount: 20_000 },
      { spentAt: new Date('2026-12-09T10:00:00.000Z'), amount: 6_000 },
      { spentAt: new Date('2026-12-10T12:00:00.000Z'), amount: 7_000 },
    ];
    expect(expenseDays(rows)).toEqual([
      { date: '2026-12-10', count: 3, amount: 39_600 },
      { date: '2026-12-09', count: 2, amount: 15_000 },
    ]);
  });

  it('AC-4 Pakistan day of a spentAt', () => {
    expect(
      expenseDays([
        { spentAt: new Date('2026-12-09T18:59:59.999Z'), amount: 700 },
        { spentAt: new Date('2026-12-09T19:00:00.000Z'), amount: 400 },
      ]),
    ).toEqual([
      { date: '2026-12-10', count: 1, amount: 400 },
      { date: '2026-12-09', count: 1, amount: 700 },
    ]);
  });

  it('AC-7 no rows, no days', () => {
    expect(expenseDays([])).toEqual([]);
  });
});
