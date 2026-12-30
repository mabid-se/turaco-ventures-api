import {
  averagePrice,
  cleanLine,
  copyName,
  COST_LINE_TYPES,
  repeatedCityIssues,
  workOutCost,
  type CostCity,
  type CostInput,
  type CostLine,
  type CostLineType,
} from './trip-costs.logic.js';

function line(overrides: Partial<CostLine> & Pick<CostLine, 'type'>): CostLine {
  return {
    label: 'Line',
    price: null,
    km: null,
    nights: null,
    quantity: null,
    payingGuestsOnly: false,
    ...overrides,
  };
}

const ISLAMABAD: CostCity = {
  city: 'Islamabad',
  extraKm: 0,
  extraAmount: 0,
  sellingPrice: 13_500,
};
const LAHORE: CostCity = {
  city: 'Lahore',
  extraKm: 800,
  extraAmount: 8_000,
  sellingPrice: 15_000,
};

/** The first Neelum version of the owner's sheet (AC-1). */
const NEELUM: CostInput = {
  days: 3,
  payingGuests: 21,
  staff: 0,
  vehicles: 1,
  kmPerLitre: 5,
  petrolPrice: 255,
  lines: [
    line({ type: 'per_day', label: 'Booking', price: 14_000 }),
    line({ type: 'fuel', label: 'Fuel', km: 560 }),
    line({ type: 'fixed', label: 'Tax and tolls', price: 7_500 }),
    line({ type: 'per_person_day', label: 'Food', price: 1_500 }),
    line({ type: 'per_person_night', label: 'Keran hotel', price: 900, nights: 1 }),
    line({ type: 'per_person_night', label: 'Sharda hotel', price: 900, nights: 1 }),
    line({ type: 'per_unit', label: 'Jeeps', price: 3_800, quantity: 5 }),
    line({ type: 'per_person', label: 'BBQ', price: 650 }),
  ],
  cities: [ISLAMABAD, LAHORE],
};

/** One line on its own, for 10 guests and 2 staff, 4 days, 2 vehicles. */
function lineTotal(only: CostLine): number | undefined {
  const input: CostInput = {
    days: 4,
    payingGuests: 10,
    staff: 2,
    vehicles: 2,
    kmPerLitre: 7,
    petrolPrice: 250,
    lines: [only],
    cities: [],
  };
  return workOutCost(input, 4).lineTotals[0];
}

/** A price of 100 without km, nights or quantity: 10 guests, 2 staff, 4 days, 2 vehicles. */
const EMPTY_COUNT_TOTALS: Record<CostLineType, number> = {
  per_day: 800,
  fuel: 0,
  fixed: 100,
  per_person_day: 4_800,
  per_person_night: 0,
  per_unit: 0,
  per_person: 1_200,
};

describe('workOutCost', () => {
  it('AC-1 gives the sheet result for Neelum, from Islamabad and from Lahore', () => {
    const cost = workOutCost(NEELUM, 3);

    expect(cost.lineTotals).toEqual([
      42_000, 28_560, 7_500, 94_500, 18_900, 18_900, 19_000, 13_650,
    ]);
    expect(cost.totalCost).toBe(243_010);
    expect(cost.costPerPerson).toBe(11_572);
    expect(cost.cities[0]).toMatchObject({
      extraCost: 0,
      totalCost: 243_010,
      costPerPerson: 11_572,
    });
    expect(cost.cities[1]).toMatchObject({
      extraCost: 48_800,
      totalCost: 291_810,
      costPerPerson: 13_896,
    });
    expect(cost.warnings).toEqual([]);
  });

  it.each([
    ['per_day', { price: 1_000 }, 1_000 * 2 * 4],
    ['fuel', { km: 100 }, 7_143], // 100 / 7 x 250 x 2 = 7,142.86
    ['fixed', { price: 1_000 }, 1_000],
    ['per_person_day', { price: 100 }, 100 * 12 * 4],
    ['per_person_night', { price: 100, nights: 3 }, 100 * 12 * 3],
    ['per_unit', { price: 100, quantity: 6 }, 600],
    ['per_person', { price: 100 }, 1_200],
  ] as const)('works out a %s line', (type, fields, total) => {
    expect(lineTotal(line({ type, ...fields }))).toBe(total);
  });

  it.each([
    ['per_person_day', { price: 100 }, 100 * 10 * 4],
    ['per_person_night', { price: 100, nights: 3 }, 100 * 10 * 3],
    ['per_person', { price: 100 }, 1_000],
  ] as const)('Q3 counts only paying guests on a %s line that says so', (type, fields, total) => {
    expect(lineTotal(line({ type, ...fields, payingGuestsOnly: true }))).toBe(total);
  });

  it('AC-2 feeds staff but divides by the paying guests', () => {
    const food = line({ type: 'per_person_day', label: 'Food', price: 1_850 });
    const cost = workOutCost({ ...NEELUM, days: 5, staff: 3, lines: [food], cities: [] }, 5);

    expect(cost.people).toBe(24);
    expect(cost.lineTotals).toEqual([222_000]);
    expect(cost.costPerPerson).toBe(Math.round(222_000 / 21));
  });

  it('AC-3 shows the profit, a loss below cost, and nothing without a price', () => {
    const cities = [
      ISLAMABAD,
      LAHORE,
      { ...ISLAMABAD, city: 'Murree', sellingPrice: 11_000 },
      { ...ISLAMABAD, city: 'Multan', sellingPrice: null },
    ];
    const cost = workOutCost({ ...NEELUM, cities }, 3);

    expect(cost.cities.map((city) => city.profitPerPerson)).toEqual([1_928, 1_104, -572, null]);
  });

  it('uses every vehicle for the extra km of a city', () => {
    const cost = workOutCost({ ...NEELUM, vehicles: 2, lines: [], cities: [LAHORE] }, 3);

    expect(cost.cities[0]?.extraCost).toBe(2 * 40_800 + 8_000);
  });

  it('costs nothing without lines', () => {
    const cost = workOutCost({ ...NEELUM, lines: [], cities: [] }, 3);

    expect(cost).toMatchObject({ totalCost: 0, costPerPerson: 0, lineTotals: [], cities: [] });
  });

  it.each(COST_LINE_TYPES)('counts an empty %s line as 0', (type) => {
    expect(lineTotal(line({ type }))).toBe(0);
    expect(lineTotal(line({ type, price: 100 }))).toBe(EMPTY_COUNT_TOTALS[type]);
  });

  it('AC-6 warns when hotel nights do not add up', () => {
    const nights = [4, 5].map((count) =>
      line({ type: 'per_person_night', price: 100, nights: count }),
    );

    expect(workOutCost({ ...NEELUM, days: 7, lines: nights }, 7).warnings).toEqual([
      'Hotel nights add up to 9; a 7-day trip has 6',
    ]);
  });

  it("AC-6 warns when the days differ from the trip's", () => {
    expect(workOutCost(NEELUM, 5).warnings).toEqual(['This version is for 3 days; the trip has 5']);
    expect(workOutCost({ ...NEELUM, days: 1, lines: [] }, 2).warnings).toEqual([
      'This version is for 1 day; the trip has 2',
    ]);
  });
});

describe('cleanLine', () => {
  it('keeps only the fields its type uses', () => {
    const sent = {
      label: 'X',
      price: 5,
      km: 6,
      nights: 7,
      quantity: 8,
      payingGuestsOnly: true,
    };

    expect(cleanLine({ ...sent, type: 'fuel' })).toEqual(line({ type: 'fuel', label: 'X', km: 6 }));
    expect(cleanLine({ ...sent, type: 'per_unit' })).toEqual(
      line({ type: 'per_unit', label: 'X', price: 5, quantity: 8 }),
    );
    expect(cleanLine({ ...sent, type: 'per_person_night' })).toEqual(
      line({
        type: 'per_person_night',
        label: 'X',
        price: 5,
        nights: 7,
        payingGuestsOnly: true,
      }),
    );
  });

  it.each(COST_LINE_TYPES)('leaves the numbers of a %s line empty when none are sent', (type) => {
    expect(cleanLine({ type, label: 'X' })).toEqual(line({ type, label: 'X' }));
  });

  it('counts everyone unless the line says otherwise', () => {
    expect(cleanLine({ type: 'per_person', label: 'BBQ', price: 650 })).toEqual(
      line({ type: 'per_person', label: 'BBQ', price: 650 }),
    );
  });
});

describe('repeatedCityIssues', () => {
  it('names each repeat, however it is written', () => {
    const cities = [{ city: 'Lahore' }, { city: 'Islamabad' }, { city: 'LAHORE' }];

    expect(repeatedCityIssues(cities)).toEqual([
      { field: 'cities.2.city', message: 'List each city once' },
    ]);
    expect(repeatedCityIssues(cities.slice(0, 2))).toEqual([]);
  });
});

describe('averagePrice', () => {
  it('AC-8 is a whole rupee, or empty without prices', () => {
    expect(averagePrice([14_000, 15_000, 15_500])).toBe(14_833);
    expect(averagePrice([])).toBeNull();
  });
});

describe('copyName', () => {
  it('AC-5 adds (copy), within the longest name', () => {
    expect(copyName('Summer 2025')).toBe('Summer 2025 (copy)');
    expect(copyName('x'.repeat(100))).toBe(`${'x'.repeat(93)} (copy)`);
  });
});
