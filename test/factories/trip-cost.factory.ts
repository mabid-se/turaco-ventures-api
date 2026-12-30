/**
 * The first Neelum version of the owner's sheet (M9-01 AC-1): PKR 243,010 for
 * 21 guests, so PKR 11,572 a person from Islamabad and 13,896 from Lahore.
 */
export function neelumCost(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    name: 'Summer 2025',
    days: 3,
    payingGuests: 21,
    staff: 0,
    vehicles: 1,
    kmPerLitre: 5,
    petrolPrice: 255,
    lines: [
      { type: 'per_day', label: 'Booking', price: 14_000 },
      { type: 'fuel', label: 'Fuel', km: 560 },
      { type: 'fixed', label: 'Tax and tolls', price: 7_500 },
      { type: 'per_person_day', label: 'Food', price: 1_500 },
      { type: 'per_person_night', label: 'Keran hotel', price: 900, nights: 1 },
      { type: 'per_person_night', label: 'Sharda hotel', price: 900, nights: 1 },
      { type: 'per_unit', label: 'Jeeps', price: 3_800, quantity: 5 },
      { type: 'per_person', label: 'BBQ', price: 650, payingGuestsOnly: true },
    ],
    cities: [
      { city: 'Islamabad', extraKm: 0, extraAmount: 0, sellingPrice: 13_500 },
      { city: 'Lahore', extraKm: 800, extraAmount: 8_000, sellingPrice: 15_000 },
    ],
    ...overrides,
  };
}
