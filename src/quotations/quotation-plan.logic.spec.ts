import { describe, expect, it } from 'vitest';
import {
  htmlToPlainText,
  planChange,
  planFromTrip,
  type PlanDay,
  type TripPlanSource,
} from './quotation-plan.logic.js';

function trip(overrides: Partial<TripPlanSource> = {}): TripPlanSource {
  return {
    title: 'Shogran and Naran',
    departureCities: ['Islamabad', 'Lahore'],
    days: [
      {
        dayNumber: 1,
        title: 'Islamabad to Shogran',
        details: '<p>Drive along the <strong>Kunhar River</strong>.</p>',
        meals: ['dinner'],
        overnightPlace: 'Shogran',
        travelTime: 'About 7 hours',
        stops: [
          { time: '07:00', label: 'pickup in Islamabad' },
          { time: '12:30', label: 'lunch in Balakot' },
          { time: '00:05', label: 'arrival' },
        ],
      },
    ],
    inclusions: [
      { kind: 'included', text: 'Transport' },
      { kind: 'excluded', text: 'Lunches' },
    ],
    ...overrides,
  };
}

function day(title: string): PlanDay {
  return { title, details: '', meals: [], overnightPlace: null, travelTime: null };
}

describe('M9-10 formatted text as plain text (AC-2)', () => {
  it('keeps paragraphs, headings and line breaks as lines', () => {
    expect(
      htmlToPlainText('<h2>Morning</h2><p>First <em>line</em><br>second line</p><p>Third</p>'),
    ).toBe('Morning\nFirst line\nsecond line\nThird');
  });

  it('turns list items into "- " bullets, also the way the editor nests them', () => {
    expect(htmlToPlainText('<ul><li><p>One</p></li><li>Two<ul><li>Inner</li></ul></li></ul>')).toBe(
      '- One\n- Two\n- Inner',
    );
  });

  it('numbers an ordered list', () => {
    expect(htmlToPlainText('<ol><li>Jeep</li><li><p>Walk</p></li></ol><p>End</p>')).toBe(
      '1. Jeep\n2. Walk\nEnd',
    );
  });

  it('writes a table row as one line and leaves photos and rules out', () => {
    expect(
      htmlToPlainText(
        '<table><tbody><tr><th>Stop</th><th>Time</th></tr><tr><td><p>Kiwai</p></td><td>1 hour</td></tr></tbody></table>' +
          '<hr><img src="https://x.example/a.jpg" alt="Lake">',
      ),
    ).toBe('Stop | Time\nKiwai | 1 hour');
  });

  it('decodes characters once and leaves plain text alone', () => {
    expect(htmlToPlainText('<p>Tea &amp; snacks &lt;b&gt;&nbsp;&#39;now&#39; &amp;lt;</p>')).toBe(
      "Tea & snacks <b> 'now' &lt;",
    );
    expect(htmlToPlainText('Just words')).toBe('Just words');
    expect(htmlToPlainText('')).toBe('');
  });
});

describe('M9-10 a plan copied from a trip (AC-2)', () => {
  it('copies title, main city, days and lists, with timed stops as bullets', () => {
    expect(planFromTrip(trip())).toEqual({
      title: 'Shogran and Naran',
      departureCity: 'Islamabad',
      startsNightBefore: false,
      days: [
        {
          title: 'Islamabad to Shogran',
          details:
            'Drive along the Kunhar River.\n- 7:00 AM: pickup in Islamabad\n- 12:30 PM: lunch in Balakot\n- 12:05 AM: arrival',
          meals: ['dinner'],
          overnightPlace: 'Shogran',
          travelTime: 'About 7 hours',
        },
      ],
      inclusions: [
        { kind: 'included', text: 'Transport' },
        { kind: 'excluded', text: 'Lunches' },
      ],
    });
  });

  it('keeps Day 0, and answers empty lists for a trip without content', () => {
    const [first] = trip().days;
    expect(planFromTrip(trip({ days: [{ ...first, dayNumber: 0 }] })).startsNightBefore).toBe(true);
    expect(planFromTrip(trip({ departureCities: [], days: [], inclusions: [] }))).toEqual({
      title: 'Shogran and Naran',
      departureCity: null,
      startsNightBefore: false,
      days: [],
      inclusions: [],
    });
  });
});

describe('M9-10 the days a change saves (AC-1)', () => {
  const saved = [
    { ...day('A'), dayNumber: 1 },
    { ...day('B'), dayNumber: 2 },
  ];

  it('changes nothing when neither the days nor Day 0 are sent', () => {
    expect(planChange(saved, {})).toBeNull();
  });

  it('numbers new days in the order sent, from 1 or from 0', () => {
    const days = [day('X'), day('Y')];
    expect(planChange([], { days })?.map((row) => row.dayNumber)).toEqual([1, 2]);
    expect(planChange([], { days, startsNightBefore: true })?.map((row) => row.dayNumber)).toEqual([
      0, 1,
    ]);
  });

  it('keeps the saved Day 0 choice for new days, and an empty list clears them', () => {
    const fromZero = [{ ...day('A'), dayNumber: 0 }];
    expect(planChange(fromZero, { days: [day('X')] })?.[0].dayNumber).toBe(0);
    expect(planChange(saved, { days: [] })).toEqual([]);
  });

  it('renumbers the saved days when only Day 0 changes', () => {
    expect(
      planChange(saved, { startsNightBefore: true })?.map((row) => [row.title, row.dayNumber]),
    ).toEqual([
      ['A', 0],
      ['B', 1],
    ]);
  });
});
