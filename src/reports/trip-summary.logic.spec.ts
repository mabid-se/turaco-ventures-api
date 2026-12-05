import { tripSummary, type SummaryExpense } from './trip-summary.logic.js';

const FUEL = { id: 'c-fuel', name: 'Fuel', isActive: true };
const ROOMS = { id: 'c-rooms', name: 'Accommodation', isActive: true };
const MEALS = { id: 'c-meals', name: 'Meals', isActive: true };
const TIPS = { id: 'c-tips', name: 'Tips', isActive: false };

function expense(category: SummaryExpense['category'], amount: number): SummaryExpense {
  return { amount, category };
}

describe('M6-05 tripSummary', () => {
  it('AC-1 received, spent, balance and both profits', () => {
    const summary = tripSummary({
      expected: 120_000,
      paymentAmounts: [50_000, 30_000],
      expenses: [expense(FUEL, 20_000), expense(ROOMS, 15_000)],
      canSeePayments: true,
    });

    expect(summary).toMatchObject({
      expected: 120_000,
      received: 80_000,
      balanceDue: 40_000,
      paymentCount: 2,
      spent: 35_000,
      expenseCount: 2,
      profit: 45_000,
      expectedProfit: 85_000,
    });
  });

  it('AC-2 groups by category, sorted by amount then name', () => {
    const summary = tripSummary({
      expected: null,
      paymentAmounts: [],
      expenses: [
        expense(FUEL, 12_000),
        expense(MEALS, 5_000),
        expense(ROOMS, 5_000),
        expense(FUEL, 8_000),
        expense(TIPS, 500),
      ],
      canSeePayments: true,
    });

    expect(summary.spentByCategory).toEqual([
      { category: FUEL, amount: 20_000, count: 2 },
      { category: ROOMS, amount: 5_000, count: 1 },
      { category: MEALS, amount: 5_000, count: 1 },
      { category: TIPS, amount: 500, count: 1 },
    ]);
    expect(summary.spent).toBe(30_500);
  });

  it('AC-4 negative profit is a loss', () => {
    const summary = tripSummary({
      expected: 20_000,
      paymentAmounts: [10_000],
      expenses: [expense(FUEL, 22_000)],
      canSeePayments: true,
    });

    expect(summary.profit).toBe(-12_000);
    expect(summary.expectedProfit).toBe(-2_000);
  });

  it('AC-5 no quotation and no rows: nulls and zeros', () => {
    expect(
      tripSummary({ expected: null, paymentAmounts: [], expenses: [], canSeePayments: true }),
    ).toEqual({
      expected: null,
      received: 0,
      balanceDue: null,
      paymentCount: 0,
      spent: 0,
      expenseCount: 0,
      profit: 0,
      expectedProfit: null,
      spentByCategory: [],
    });
  });

  it('AC-7 without payment access every payment figure and both profits are null', () => {
    const summary = tripSummary({
      expected: 120_000,
      paymentAmounts: [50_000],
      expenses: [expense(FUEL, 20_000)],
      canSeePayments: false,
    });

    expect(summary).toEqual({
      expected: null,
      received: null,
      balanceDue: null,
      paymentCount: null,
      spent: 20_000,
      expenseCount: 1,
      profit: null,
      expectedProfit: null,
      spentByCategory: [{ category: FUEL, amount: 20_000, count: 1 }],
    });
  });
});
