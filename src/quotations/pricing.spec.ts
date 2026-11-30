import { describe, expect, it } from 'vitest';
import {
  pickRate,
  priceQuotation,
  type LineInput,
  type PricedRate,
  type PricingResult,
  type QuotationInput,
  type QuotationPrice,
} from './pricing.js';

const always = (price: number, costPrice: number | null = null): PricedRate => ({
  validFrom: null,
  validTo: null,
  price,
  costPrice,
});

const dated = (
  validFrom: string,
  validTo: string,
  price: number,
  costPrice: number | null = null,
): PricedRate => ({ validFrom, validTo, price, costPrice });

function input(lines: LineInput[], extra: Partial<QuotationInput> = {}): QuotationInput {
  return {
    lines,
    discount: 0,
    travelStartDate: '2026-07-05',
    quotationDate: '2026-06-01',
    ...extra,
  };
}

function priced(result: PricingResult): QuotationPrice {
  if (!result.ok) throw new Error(`expected a price, got ${JSON.stringify(result.issue)}`);
  return result.price;
}

function refused(result: PricingResult) {
  if (result.ok) throw new Error('expected a refusal, got a price');
  return result.issue;
}

const hotel = (rates: PricedRate[], extra: Partial<LineInput> = {}): LineInput =>
  ({ kind: 'hotel', name: 'Deluxe Room', rooms: 3, nights: 4, rates, ...extra }) as LineInput;
const coaster = (rates: PricedRate[], extra: Partial<LineInput> = {}): LineInput =>
  ({ kind: 'vehicle', name: 'Coaster', vehicles: 1, days: 5, rates, ...extra }) as LineInput;
const guide = (unitPrice = 10_000): LineInput => ({
  kind: 'extra',
  name: 'Guide',
  quantity: 1,
  unitPrice,
});
const trip = (extra: Partial<LineInput> = {}): LineInput =>
  ({
    kind: 'trip',
    name: 'Hunza 5 days',
    adults: 2,
    children: 2,
    basePrice: 45_000,
    departurePrice: null,
    ...extra,
  }) as LineInput;

describe('priceQuotation', () => {
  it('AC-1 worked example totals 250,000', () => {
    const price = priced(
      priceQuotation(
        input([hotel([always(8_000)]), coaster([always(30_000)]), guide()], { discount: 6_000 }),
      ),
    );
    expect(price.lines.map((line) => line.lineTotal)).toEqual([96_000, 150_000, 10_000]);
    expect(price.subtotal).toBe(256_000);
    expect(price.discount).toBe(6_000);
    expect(price.total).toBe(250_000);
  });

  it('AC-2 quantity per line kind', () => {
    const price = priced(
      priceQuotation(
        input([
          hotel([always(8_000)], { rooms: 2, nights: 3 } as Partial<LineInput>),
          coaster([always(30_000)], { vehicles: 2, days: 4 } as Partial<LineInput>),
          trip({ adults: 3, children: 1 } as Partial<LineInput>),
          { kind: 'extra', name: 'Bonfire', quantity: 2, unitPrice: 5_000 },
        ]),
      ),
    );
    expect(price.lines.map((line) => line.quantity)).toEqual([6, 8, 4, 2]);
  });

  it('AC-3 picks the rate valid on the travel or quote date', () => {
    const rates = [
      dated('2026-07-01', '2026-07-31', 9_000),
      dated('2026-06-01', '2026-06-30', 7_000),
    ];
    const onTravel = priced(priceQuotation(input([hotel(rates)])));
    expect(onTravel.lines[0]?.unitPrice).toBe(9_000);
    const onQuoteDate = priced(priceQuotation(input([hotel(rates)], { travelStartDate: null })));
    expect(onQuoteDate.lines[0]?.unitPrice).toBe(7_000);
  });

  it('AC-3 uses both range ends and never a range that misses the day', () => {
    expect(pickRate([dated('2026-07-05', '2026-07-10', 1)], '2026-07-05')?.price).toBe(1);
    expect(pickRate([dated('2026-07-01', '2026-07-05', 2)], '2026-07-05')?.price).toBe(2);
    expect(pickRate([dated('2026-07-06', '2026-07-10', 3)], '2026-07-05')).toBeNull();
    expect(pickRate([always(4)], '2030-01-01')?.price).toBe(4);
  });

  it('AC-3 the dated rate wins over the always-valid rate (Q3 A)', () => {
    const rates = [always(12_000), dated('2026-06-01', '2026-08-31', 18_000)];
    expect(pickRate(rates, '2026-07-05')?.price).toBe(18_000);
    expect(pickRate(rates, '2026-09-01')?.price).toBe(12_000);
  });

  it('AC-4 trip uses departure override, else base price', () => {
    const base = priced(priceQuotation(input([trip()])));
    expect(base.lines[0]?.unitPrice).toBe(45_000);
    const departure = priced(
      priceQuotation(input([trip({ departurePrice: 40_000 } as Partial<LineInput>)])),
    );
    expect(departure.lines[0]?.unitPrice).toBe(40_000);
  });

  it('AC-5 staff unit price replaces the looked-up price', () => {
    const override = { unitPrice: 7_500 } as Partial<LineInput>;
    const price = priced(
      priceQuotation(
        input([
          hotel([always(8_000)], override),
          hotel([dated('2025-01-01', '2025-01-31', 8_000)], override),
          trip(override),
        ]),
      ),
    );
    expect(price.lines.map((line) => line.unitPrice)).toEqual([7_500, 7_500, 7_500]);
    expect(price.lines[0]?.lineTotal).toBe(90_000);
  });

  it('AC-6 each line carries its snapshot', () => {
    const rates = [always(8_000)];
    const price = priced(priceQuotation(input([hotel(rates)])));
    rates[0]!.price = 99_000;
    expect(price.lines[0]).toEqual({
      kind: 'hotel',
      description: 'Deluxe Room',
      quantity: 12,
      unitPrice: 8_000,
      lineTotal: 96_000,
      unitCost: null,
    });
  });

  it('AC-7 discount up to subtotal; above is refused', () => {
    const zero = priced(priceQuotation(input([guide()])));
    expect(zero.total).toBe(10_000);
    const full = priced(priceQuotation(input([guide()], { discount: 10_000 })));
    expect(full.total).toBe(0);
    expect(refused(priceQuotation(input([guide()], { discount: 10_001 })))).toEqual({
      field: 'discount',
      message: 'The discount cannot be more than the subtotal',
    });
    expect(refused(priceQuotation(input([guide()], { discount: -1 }))).field).toBe('discount');
  });

  it('AC-8 no lines gives zero totals', () => {
    const price = priced(priceQuotation(input([])));
    expect(price).toMatchObject({ lines: [], subtotal: 0, discount: 0, total: 0 });
  });

  it('AC-8 a missing rate is refused with the line number and date', () => {
    const issue = refused(
      priceQuotation(input([guide(), hotel([dated('2026-01-01', '2026-01-31', 8_000)])])),
    );
    expect(issue).toEqual({
      field: 'items.1',
      message: 'No rate for Deluxe Room on July 5th, 2026',
    });
  });

  it('AC-8 bad quantities and prices are refused', () => {
    const cases: Array<[LineInput, string, string]> = [
      [
        hotel([always(1)], { rooms: 0 } as Partial<LineInput>),
        'items.0.rooms',
        'Use a whole number of 1 or more',
      ],
      [
        hotel([always(1)], { nights: 1.5 } as Partial<LineInput>),
        'items.0.nights',
        'Use a whole number of 1 or more',
      ],
      [
        coaster([always(1)], { days: -2 } as Partial<LineInput>),
        'items.0.days',
        'Use a whole number of 1 or more',
      ],
      [
        trip({ children: -1 } as Partial<LineInput>),
        'items.0.children',
        'Use a whole number of 0 or more',
      ],
      [
        { kind: 'extra', name: 'Guide', quantity: 1, unitPrice: -5 },
        'items.0.unitPrice',
        'Use a whole number of 0 or more',
      ],
      [
        hotel([always(1)], { unitPrice: 10.5 } as Partial<LineInput>),
        'items.0.unitPrice',
        'Use a whole number of 0 or more',
      ],
    ];
    for (const [line, field, message] of cases) {
      expect(refused(priceQuotation(input([line])))).toEqual({ field, message });
    }
  });

  it('AC-9 same inputs give the same result', () => {
    const rates = [always(12_000, 9_000), dated('2026-06-01', '2026-08-31', 18_000, 15_000)];
    const first = priceQuotation(input([hotel(rates), guide()], { discount: 1_000 }));
    const reversed = priceQuotation(
      input([hotel([...rates].reverse()), guide()], { discount: 1_000 }),
    );
    expect(reversed).toEqual(first);
  });

  it('AC-10 cost total and margin after discount', () => {
    const price = priced(
      priceQuotation(
        input([hotel([always(8_000, 6_500)]), coaster([always(30_000, 25_000)])], {
          discount: 6_000,
        }),
      ),
    );
    expect(price.lines.map((line) => line.unitCost)).toEqual([6_500, 25_000]);
    expect(price.total).toBe(240_000);
    expect(price.costTotal).toBe(78_000 + 125_000);
    expect(price.margin).toBe(240_000 - 203_000);
  });

  it('AC-10 a staff price keeps the rate cost', () => {
    const price = priced(
      priceQuotation(
        input([hotel([always(8_000, 6_500)], { unitPrice: 6_000 } as Partial<LineInput>)]),
      ),
    );
    expect(price.costTotal).toBe(78_000);
    expect(price.margin).toBe(72_000 - 78_000);
  });

  it('AC-11 one uncosted line makes the margin unknown', () => {
    const uncosted: LineInput[][] = [
      [hotel([always(8_000, 6_500)]), guide()],
      [hotel([always(8_000, 6_500)]), trip()],
      [hotel([always(8_000, 6_500)]), coaster([always(30_000)])],
    ];
    for (const lines of uncosted) {
      const price = priced(priceQuotation(input(lines)));
      expect(price.costTotal).toBeNull();
      expect(price.margin).toBeNull();
    }
  });

  it('AC-12 child price splits the trip into two lines', () => {
    const split = priced(
      priceQuotation(input([trip({ childUnitPrice: 30_000 } as Partial<LineInput>)])),
    );
    expect(split.lines).toEqual([
      expect.objectContaining({
        description: 'Hunza 5 days (adults)',
        quantity: 2,
        unitPrice: 45_000,
        lineTotal: 90_000,
      }),
      expect.objectContaining({
        description: 'Hunza 5 days (children)',
        quantity: 2,
        unitPrice: 30_000,
        lineTotal: 60_000,
      }),
    ]);
    expect(split.subtotal).toBe(150_000);
    const single = priced(priceQuotation(input([trip()])));
    expect(single.lines).toEqual([
      expect.objectContaining({ description: 'Hunza 5 days', quantity: 4, lineTotal: 180_000 }),
    ]);
  });
});
