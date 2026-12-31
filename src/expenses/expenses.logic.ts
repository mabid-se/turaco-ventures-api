/**
 * Rules for trip run expenses and their categories (spec M6-02). Pure: no Nest,
 * no Prisma, no clock; the caller passes the time in.
 */

export const EXPENSE_PAYMENT_METHODS = ['cash', 'transaction'] as const;
export type ExpensePaymentMethodValue = (typeof EXPENSE_PAYMENT_METHODS)[number];

/** Database reference 6.5; the migration inserts the same ten names. */
export const DEFAULT_EXPENSE_CATEGORIES = [
  'Accommodation',
  'Fuel',
  'Meals',
  'Toll',
  'Parking',
  'Entry tickets',
  'Activities',
  'Vehicle rent',
  'Tips',
  'Miscellaneous',
] as const;

export const AMOUNT_MIN = 1;
export const AMOUNT_MAX = 10_000_000;
export const NOTE_MAX = 500;
export const CATEGORY_NAME_MIN = 2;
export const CATEGORY_NAME_MAX = 40;

export const TRIP_RUN_NOT_FOUND_MESSAGE = 'Trip run not found';
export const EXPENSE_NOT_FOUND_MESSAGE = 'Expense not found';
export const CATEGORY_NOT_FOUND_MESSAGE = 'Expense category not found';
export const INACTIVE_CATEGORY_MESSAGE = 'Choose an active expense category';
export const NO_RECEIPT_MESSAGE = 'This expense has no receipt photo';
export const RECEIPT_URL_MESSAGE = 'Upload the receipt photo first';
export const FUTURE_SPENT_AT_MESSAGE = 'spentAt cannot be in the future';
export const NOTHING_TO_CHANGE_MESSAGE = 'Send at least one field to change';
export const CATEGORY_NAME_TAKEN_MESSAGE = 'An expense category with this name already exists';
export const NOT_ASSIGNED_MESSAGE = 'You are not assigned to this trip run';
export const NOT_YOUR_EXPENSE_MESSAGE = 'You can edit only the expenses you added';
export const EDIT_WINDOW_MESSAGE = 'Expenses can be edited until 24 hours after the trip ends';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Pakistan is UTC+5 all year (no daylight saving). */
const PAKISTAN_OFFSET_MS = 5 * 60 * 60 * 1000;
/** A phone clock a little ahead of the server is not "the future". */
const SPENT_AT_DRIFT_MS = 5 * 60 * 1000;

/** The moment a `YYYY-MM-DD` Pakistan day starts, as a UTC instant. */
export function pakistanDayStart(day: string): Date {
  return new Date(Date.parse(`${day}T00:00:00.000Z`) - PAKISTAN_OFFSET_MS);
}

/** The moment the next Pakistan day starts (the exclusive end of `day`). */
export function pakistanDayEnd(day: string): Date {
  return new Date(pakistanDayStart(day).getTime() + DAY_MS);
}

/**
 * Q2: operations may edit until 24 hours after the trip ends. The trip ends
 * when its last day (Pakistan time) ends, so the window closes one day later.
 */
export function expenseEditableUntil(runEndDate: string): Date {
  return new Date(pakistanDayEnd(runEndDate).getTime() + DAY_MS);
}

/**
 * Q1: who is assigned to a run: the people on its live staff list (M6-01b).
 * Creating a run no longer counts on its own.
 */
export function isAssignedToRun(
  run: { staff: ReadonlyArray<{ userId: string }> },
  userId: string,
): boolean {
  return run.staff.some((member) => member.userId === userId);
}

/** Roles that see every run pass; others (operations) need to be assigned. */
export function checkRunAccess(input: {
  canSeeAllRuns: boolean;
  assigned: boolean;
}): string | null {
  return input.canSeeAllRuns || input.assigned ? null : NOT_ASSIGNED_MESSAGE;
}

export type ExpenseEditInput = {
  canEditAll: boolean;
  actorId: string;
  addedById: string;
  editableUntil: Date;
  now: Date;
};

/** Accounts and the super admin edit any expense; operations only its own, within the window. */
export function checkExpenseEdit(input: ExpenseEditInput): string | null {
  if (input.canEditAll) {
    return null;
  }
  if (input.addedById !== input.actorId) {
    return NOT_YOUR_EXPENSE_MESSAGE;
  }
  return input.now.getTime() < input.editableUntil.getTime() ? null : EDIT_WINDOW_MESSAGE;
}

export function isSpentAtInFuture(spentAt: Date, now: Date): boolean {
  return spentAt.getTime() > now.getTime() + SPENT_AT_DRIFT_MS;
}

export type ExpenseDay = { date: string; count: number; amount: number };

/** The `YYYY-MM-DD` Pakistan day an instant falls on. */
function pakistanDayOf(instant: Date): string {
  return new Date(instant.getTime() + PAKISTAN_OFFSET_MS).toISOString().slice(0, 10);
}

/** M6-02b: each Pakistan day's expense count and amount, newest day first. */
export function expenseDays(rows: ReadonlyArray<{ spentAt: Date; amount: number }>): ExpenseDay[] {
  const days = new Map<string, ExpenseDay>();
  for (const row of rows) {
    const date = pakistanDayOf(row.spentAt);
    const day = days.get(date) ?? { date, count: 0, amount: 0 };
    days.set(date, { date, count: day.count + 1, amount: day.amount + row.amount });
  }
  return [...days.values()].sort((a, b) => b.date.localeCompare(a.date));
}
