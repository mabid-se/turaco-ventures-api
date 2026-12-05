import {
  checkStatusChange,
  departureDefaults,
  quotationDefaults,
  resolveTripRunFields,
  tripEndDate,
} from './trip-runs.logic.js';

const THREE_DAYS = { title: 'Hunza Valley', durationDays: 3, dayNumbers: [1, 2, 3] };
const NIGHT_BEFORE = { title: 'Naran by bus', durationDays: 3, dayNumbers: [0, 1, 2, 3] };

describe('M6-01 trip run rules', () => {
  it('AC-4 end date with and without Day 0', () => {
    expect(tripEndDate('2026-10-29', THREE_DAYS)).toBe('2026-10-31');
    expect(tripEndDate('2026-10-29', NIGHT_BEFORE)).toBe('2026-11-01');
    expect(tripEndDate('2026-12-31', { ...THREE_DAYS, dayNumbers: [] })).toBe('2027-01-02');
  });

  it('AC-7 allowed status changes', () => {
    expect(checkStatusChange('planned', 'ongoing')).toBeNull();
    expect(checkStatusChange('planned', 'cancelled')).toBeNull();
    expect(checkStatusChange('ongoing', 'completed')).toBeNull();
    expect(checkStatusChange('ongoing', 'cancelled')).toBeNull();
    expect(checkStatusChange('planned', 'planned')).toBeNull();
    expect(checkStatusChange('planned', 'completed')).toBe(
      'A trip run that is planned cannot become completed',
    );
    expect(checkStatusChange('ongoing', 'planned')).toBe(
      'A trip run that is ongoing cannot become planned',
    );
    expect(checkStatusChange('completed', 'ongoing')).toBe(
      'A trip run that is completed cannot become ongoing',
    );
    expect(checkStatusChange('cancelled', 'planned')).toBe(
      'A trip run that is cancelled cannot become planned',
    );
  });

  it('AC-1 from scratch needs every field and a sensible date order', () => {
    const fields = {
      title: 'Skardu family trip',
      startDate: '2027-01-10',
      endDate: '2027-01-14',
      customerName: 'Ayesha Khan',
      peopleCount: 4,
    };
    expect(resolveTripRunFields(fields, { fields: {}, trip: null })).toEqual({
      ok: true,
      fields,
    });
    expect(
      resolveTripRunFields({ ...fields, title: undefined }, { fields: {}, trip: null }),
    ).toEqual({ ok: false, issue: { field: 'title', message: 'title is required' } });
    expect(
      resolveTripRunFields({ ...fields, endDate: '2027-01-09' }, { fields: {}, trip: null }),
    ).toEqual({
      ok: false,
      issue: { field: 'endDate', message: 'The end date must be on or after the start date' },
    });
  });

  it('AC-2 quotation defaults; sent fields win and the end date follows the start', () => {
    const source = quotationDefaults({
      number: 'QT-2026-0012',
      travelStartDate: '2027-02-01',
      leadName: 'Ayesha Khan',
      leadPeople: 3,
      tripLine: { trip: THREE_DAYS, people: 5 },
    });
    expect(resolveTripRunFields({}, source)).toEqual({
      ok: true,
      fields: {
        title: 'Hunza Valley',
        startDate: '2027-02-01',
        endDate: '2027-02-03',
        customerName: 'Ayesha Khan',
        peopleCount: 5,
      },
    });
    const moved = resolveTripRunFields({ startDate: '2027-02-10', title: 'Hunza (Khans)' }, source);
    expect(moved).toMatchObject({
      ok: true,
      fields: { title: 'Hunza (Khans)', startDate: '2027-02-10', endDate: '2027-02-12' },
    });
  });

  it('AC-2 a quotation with no trip line uses its number and the lead people', () => {
    const source = quotationDefaults({
      number: 'QT-2026-0013',
      travelStartDate: null,
      leadName: 'Bilal Ahmed',
      leadPeople: 2,
      tripLine: null,
    });
    expect(source.fields).toEqual({
      title: 'QT-2026-0013',
      customerName: 'Bilal Ahmed',
      peopleCount: 2,
    });
    expect(resolveTripRunFields({}, source)).toEqual({
      ok: false,
      issue: { field: 'startDate', message: 'startDate is required' },
    });
  });

  it('AC-3 departure defaults: title, dates and the seats taken', () => {
    const source = departureDefaults({
      startDate: '2027-01-09',
      seatsTaken: 12,
      trip: NIGHT_BEFORE,
    });
    expect(resolveTripRunFields({ customerName: 'Naran group, January' }, source)).toEqual({
      ok: true,
      fields: {
        title: 'Naran by bus',
        startDate: '2027-01-09',
        endDate: '2027-01-12',
        customerName: 'Naran group, January',
        peopleCount: 12,
      },
    });
    const empty = departureDefaults({ startDate: '2027-01-09', seatsTaken: 0, trip: NIGHT_BEFORE });
    expect(resolveTripRunFields({ customerName: 'Naran group' }, empty)).toEqual({
      ok: false,
      issue: { field: 'peopleCount', message: 'peopleCount is required' },
    });
  });
});
