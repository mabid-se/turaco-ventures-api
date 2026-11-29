import type { LeadDetails } from './lead-details.logic.js';
import { emptyLeadDetails } from './lead-details.logic.js';
import {
  checkLeadDetails,
  checkSourceChange,
  creationNoteTexts,
  detailsChangedNoteText,
  sourceLabel,
} from './manual-lead.logic.js';

const TODAY = '2026-11-29';

function details(overrides: Partial<LeadDetails> = {}): LeadDetails {
  return { ...emptyLeadDetails('Ayesha Khan', '+923001112233'), ...overrides };
}

const HOTEL = { hotelId: 'hotel-1', roomTypeId: null, rooms: null };
const VEHICLE = { vehicleId: 'vehicle-1', vehicles: null };

describe('checkLeadDetails (M4-01 AC-4, AC-6)', () => {
  it('accepts a lead with only the four required things', () => {
    expect(checkLeadDetails(details(), { today: TODAY, checkPastStart: true })).toEqual([]);
  });

  it('accepts a hotel chosen by staff without a room type or rooms', () => {
    const input = details({ requestType: 'hotel', hotels: [HOTEL] });
    expect(checkLeadDetails(input, { today: TODAY, checkPastStart: true })).toEqual([]);
  });

  it('checks dates and request-type combinations', () => {
    const cases: Array<[Partial<LeadDetails>, string, string]> = [
      [
        { travelStartDate: '2026-11-28' },
        'travelStartDate',
        'Travel start date cannot be in the past',
      ],
      [
        { travelStartDate: '2026-12-10', travelEndDate: '2026-12-08' },
        'travelEndDate',
        'Travel end date cannot be before the start date',
      ],
      [{ travelEndDate: '2026-12-08' }, 'travelStartDate', 'Add a start date'],
      [
        { requestType: 'hotel', travelStartDate: '2026-12-10', travelEndDate: '2026-12-10' },
        'travelEndDate',
        'Check-out date must be after check-in date',
      ],
      [{ departureId: 'departure-1' }, 'departureId', 'A departure needs a trip'],
      [{ rooms: 2 }, 'rooms', 'Rooms are only for a hotel request'],
      [
        { requestType: 'hotel', rooms: 2, hotels: [HOTEL] },
        'rooms',
        'Send the rooms with each chosen hotel',
      ],
      [
        { requestType: 'transport', hotels: [HOTEL] },
        'hotels',
        'Hotels are not part of a transport request',
      ],
      [
        { requestType: 'hotel', vehicles: [VEHICLE] },
        'vehicles',
        'Vehicles are not part of a hotel request',
      ],
    ];

    for (const [overrides, field, message] of cases) {
      expect(checkLeadDetails(details(overrides), { today: TODAY, checkPastStart: true })).toEqual([
        { field, message },
      ]);
    }
  });

  it('skips the past-date rule when the dates were not sent in an edit', () => {
    const input = details({ travelStartDate: '2026-01-10', travelEndDate: '2026-01-12' });
    expect(checkLeadDetails(input, { today: TODAY, checkPastStart: false })).toEqual([]);
  });
});

describe('checkSourceChange (M4-01 AC-10)', () => {
  it('keeps a website lead on website', () => {
    expect(checkSourceChange('website', 'call')).toEqual({
      field: 'source',
      message: 'A website lead keeps its source',
    });
    expect(checkSourceChange('website', 'website')).toBeNull();
  });

  it('lets a staff lead move between staff channels', () => {
    expect(checkSourceChange('call', 'whatsapp')).toBeNull();
  });
});

describe('history note texts (M4-01 AC-9, AC-11)', () => {
  it('labels every source', () => {
    expect(
      (['website', 'whatsapp', 'call', 'walk_in', 'facebook', 'instagram'] as const).map(
        sourceLabel,
      ),
    ).toEqual(['Website', 'WhatsApp', 'Call', 'Walk-in', 'Facebook', 'Instagram']);
  });

  it('creation notes name the creator, the source label and the assignee', () => {
    expect(
      creationNoteTexts({ creatorName: 'Sara Khan', source: 'call', assigneeName: 'Bilal Ahmed' }),
    ).toEqual(['Lead added by Sara Khan from Call', 'Assigned to Bilal Ahmed']);
    expect(
      creationNoteTexts({ creatorName: 'Sara Khan', source: 'walk_in', assigneeName: null }),
    ).toEqual(['Lead added by Sara Khan from Walk-in']);
  });

  it('the details note lists the changed fields', () => {
    expect(detailsChangedNoteText(['name', 'phone', 'travel dates'])).toBe(
      'Details changed: name, phone, travel dates',
    );
  });
});
