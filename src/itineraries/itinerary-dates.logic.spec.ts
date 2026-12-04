import { addDays, itineraryDates, sortItineraries } from './itinerary-dates.logic.js';

describe('M5-02 itinerary dates', () => {
  it('AC-3 days dated from the start', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(itineraryDates('2026-12-20', 3, [1, 2, 3])).toEqual({
      startDate: '2026-12-20',
      endDate: '2026-12-22',
      dayDates: ['2026-12-20', '2026-12-21', '2026-12-22'],
    });
  });

  it('M3-10 AC-8 Day 0 falls on the start date and the end moves one day later', () => {
    expect(itineraryDates('2026-10-29', 3, [0, 1, 2, 3])).toEqual({
      startDate: '2026-10-29',
      endDate: '2026-11-01',
      dayDates: ['2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01'],
    });
  });

  it('AC-5 no start date gives null dates', () => {
    expect(itineraryDates(null, 3, [1, 2])).toEqual({
      startDate: null,
      endDate: null,
      dayDates: [null, null],
    });
  });

  it('AC-6 upcoming, past, undated order', () => {
    const today = '2026-12-03';
    const rows = [
      { id: 'past-old', startDate: '2026-01-01' },
      { id: 'undated', startDate: null },
      { id: 'later', startDate: '2027-03-01' },
      { id: 'past-recent', startDate: '2026-11-01' },
      { id: 'soon', startDate: '2026-12-03' },
    ];
    expect(sortItineraries(rows, today).map((row) => row.id)).toEqual([
      'soon',
      'later',
      'past-recent',
      'past-old',
      'undated',
    ]);
  });
});
