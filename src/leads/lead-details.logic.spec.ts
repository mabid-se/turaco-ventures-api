import type { LeadDetails } from './lead-details.logic.js';
import {
  changedDetailLabels,
  emptyLeadDetails,
  mergeLeadDetails,
  toDetailsPatch,
} from './lead-details.logic.js';

function details(overrides: Partial<LeadDetails> = {}): LeadDetails {
  return { ...emptyLeadDetails('Ayesha Khan', '+923001112233'), ...overrides };
}

describe('emptyLeadDetails (M4-01 AC-4)', () => {
  it('uses the website defaults', () => {
    expect(emptyLeadDetails('Ayesha Khan', '+923001112233')).toMatchObject({
      adults: 1,
      children: 0,
      preferredContact: 'whatsapp',
      requestType: 'trip',
      hotels: [],
      vehicles: [],
      days: null,
    });
  });
});

describe('toDetailsPatch (M4-01 AC-5, AC-10)', () => {
  it('trims text, tidies the destination and keeps null as "clear"', () => {
    expect(
      toDetailsPatch({
        name: '  Sara  ',
        email: null,
        city: '  ',
        profession: ' Entrepreneur ',
        destinationText: '  Hunza   Valley ',
        hotels: [{ hotelId: 'hotel-1' }],
      }),
    ).toEqual({
      name: 'Sara',
      email: null,
      city: null,
      profession: 'Entrepreneur',
      destinationText: 'Hunza Valley',
      hotels: [{ hotelId: 'hotel-1', roomTypeId: null, rooms: null }],
    });
  });

  it('leaves out fields that were not sent', () => {
    expect(toDetailsPatch({})).toEqual({});
  });

  it('keeps the other sent fields as they are, with room and vehicle counts', () => {
    expect(
      toDetailsPatch({
        adults: 2,
        days: null,
        travelStartDate: '2027-05-12',
        hotels: [{ hotelId: 'hotel-1', roomTypeId: 'deluxe', rooms: 2 }],
        vehicles: [{ vehicleId: 'prado' }, { vehicleId: 'coaster', vehicles: 2 }],
      }),
    ).toEqual({
      travelStartDate: '2027-05-12',
      days: null,
      adults: 2,
      hotels: [{ hotelId: 'hotel-1', roomTypeId: 'deluxe', rooms: 2 }],
      vehicles: [
        { vehicleId: 'prado', vehicles: null },
        { vehicleId: 'coaster', vehicles: 2 },
      ],
    });
  });
});

describe('mergeLeadDetails (M4-01 AC-5, AC-10)', () => {
  it('changes only the sent fields', () => {
    const merged = mergeLeadDetails(details({ city: 'Lahore', adults: 2 }), { city: null });
    expect(merged.city).toBeNull();
    expect(merged.adults).toBe(2);
  });

  it('works out days from both dates', () => {
    const merged = mergeLeadDetails(details({ days: 3 }), {
      travelStartDate: '2026-12-04',
      travelEndDate: '2026-12-08',
    });
    expect(merged.days).toBe(4);
  });

  it('keeps the sent days when there is only one date', () => {
    expect(mergeLeadDetails(details(), { travelStartDate: '2026-12-04', days: 5 }).days).toBe(5);
  });
});

describe('changedDetailLabels (M4-01 AC-11)', () => {
  it('names each changed field once, in a fixed order', () => {
    const before = details({ travelStartDate: '2026-12-04' });
    const after = details({
      name: 'Ayesha Malik',
      phone: '+923009998877',
      travelStartDate: '2026-12-05',
      travelEndDate: '2026-12-08',
    });
    expect(changedDetailLabels(before, after)).toEqual(['name', 'phone', 'travel dates']);
  });

  it('is empty when nothing really changed', () => {
    expect(changedDetailLabels(details(), details())).toEqual([]);
  });

  it('treats the rooms line as part of hotels', () => {
    expect(
      changedDetailLabels(
        details({ requestType: 'hotel' }),
        details({ requestType: 'hotel', rooms: 2 }),
      ),
    ).toEqual(['hotels']);
  });
});
