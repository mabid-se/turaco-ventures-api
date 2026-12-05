/**
 * The money of one trip run (spec M6-05). Pure: no Nest, no Prisma, no I/O.
 * All amounts are whole PKR.
 */
import { paymentTotals } from '../payments/payments.logic.js';

export type SummaryCategory = { id: string; name: string; isActive: boolean };
export type SummaryExpense = { amount: number; category: SummaryCategory };

export type CategorySpend = { category: SummaryCategory; amount: number; count: number };

export type TripSummaryInput = {
  /** The linked quotation's total; null when the run has none. */
  expected: number | null;
  /** The run's live payments. */
  paymentAmounts: number[];
  /** The run's live expenses. */
  expenses: SummaryExpense[];
  /** Q1 A: false for operations (decision 29), so no payment figure leaves the API. */
  canSeePayments: boolean;
};

export type TripSummaryFigures = {
  expected: number | null;
  received: number | null;
  balanceDue: number | null;
  paymentCount: number | null;
  spent: number;
  expenseCount: number;
  profit: number | null;
  expectedProfit: number | null;
  spentByCategory: CategorySpend[];
};

/** Highest amount first, then by name (M6-05 AC-2; the M6-06 range report too). */
export function byAmountThenName(a: CategorySpend, b: CategorySpend): number {
  return b.amount - a.amount || a.category.name.localeCompare(b.category.name);
}

/** AC-2: one row per category used, highest amount first, then by name. */
export function spendByCategory(expenses: SummaryExpense[]): CategorySpend[] {
  const rows = new Map<string, CategorySpend>();
  for (const { amount, category } of expenses) {
    const row = rows.get(category.id) ?? { category, amount: 0, count: 0 };
    row.amount += amount;
    row.count += 1;
    rows.set(category.id, row);
  }
  return [...rows.values()].sort(byAmountThenName);
}

/**
 * AC-1 to AC-7: profit = received minus spent; expectedProfit (Q2 B) =
 * expected minus spent. Without payment access (Q1 A) every payment figure
 * and both profits are null.
 */
export function tripSummary(input: TripSummaryInput): TripSummaryFigures {
  const spentByCategory = spendByCategory(input.expenses);
  const spent = spentByCategory.reduce((sum, row) => sum + row.amount, 0);
  const expenseCount = input.expenses.length;
  if (!input.canSeePayments) {
    return {
      expected: null,
      received: null,
      balanceDue: null,
      paymentCount: null,
      spent,
      expenseCount,
      profit: null,
      expectedProfit: null,
      spentByCategory,
    };
  }
  const totals = paymentTotals(input.expected, input.paymentAmounts);
  return {
    ...runMoney({ expected: totals.expected, received: totals.received, spent }),
    paymentCount: input.paymentAmounts.length,
    expenseCount,
    spentByCategory,
  };
}

export type RunMoney = {
  expected: number | null;
  received: number;
  balanceDue: number | null;
  spent: number;
  profit: number;
  expectedProfit: number | null;
};

/**
 * One run's money from its sums: balance due as the payments list (M6-03),
 * profit = received minus spent, expectedProfit (Q2 B) = expected minus spent.
 * The M6-06 range report uses it too, so a report row equals its summary.
 */
export function runMoney(sums: {
  expected: number | null;
  received: number;
  spent: number;
}): RunMoney {
  const { expected, received, spent } = sums;
  return {
    ...paymentTotals(expected, [received]),
    spent,
    profit: received - spent,
    expectedProfit: expected === null ? null : expected - spent,
  };
}
