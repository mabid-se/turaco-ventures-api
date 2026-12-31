import {
  TOP_GROUPS,
  buildInsights,
  successRate,
  type InsightLead,
  type InsightPerson,
} from './insights.logic.js';

const PERIOD = { from: '2026-10-01', to: '2026-11-30' };

const AYESHA: InsightPerson = { userId: 'u-ayesha', name: 'Ayesha', image: null };
const BILAL: InsightPerson = { userId: 'u-bilal', name: 'Bilal', image: 'https://img/b.png' };

function lead(overrides: Partial<InsightLead> = {}): InsightLead {
  return {
    createdAt: new Date('2026-11-10T06:00:00.000Z'),
    status: 'new',
    source: 'website',
    city: null,
    tripId: null,
    tripSlug: null,
    tripTitle: null,
    assignedToId: null,
    quotations: [],
    ...overrides,
  };
}

function build(leads: InsightLead[], people: InsightPerson[] = [], showTopPerson = true) {
  return buildInsights({ period: PERIOD, leads, people, showTopPerson });
}

describe('successRate (pure)', () => {
  it('AC-2 confirmed out of handled as a whole percent, rounded', () => {
    expect(successRate(4, 20)).toBe(20);
    expect(successRate(1, 3)).toBe(33);
    expect(successRate(2, 3)).toBe(67);
    expect(successRate(1, 8)).toBe(13);
    expect(successRate(0, 5)).toBe(0);
  });

  it('AC-2 null when nothing was handled', () => {
    expect(successRate(0, 0)).toBeNull();
  });
});

describe('buildInsights (pure)', () => {
  it('AC-2 and AC-3 team counts: handled, confirmed, rate, quotations sent and accepted', () => {
    const result = build([
      lead({ status: 'confirmed', quotations: [{ status: 'accepted', sentAt: new Date() }] }),
      lead({
        status: 'quoted',
        quotations: [
          { status: 'sent', sentAt: new Date() },
          { status: 'draft', sentAt: null },
          { status: 'expired', sentAt: new Date() },
        ],
      }),
      lead({ status: 'new' }),
      lead({ status: 'not_interested', quotations: [{ status: 'rejected', sentAt: new Date() }] }),
    ]);

    expect(result.team).toEqual({
      handled: 4,
      confirmed: 1,
      successRate: 25,
      quotationsSent: 4,
      quotationsAccepted: 1,
    });
    expect(result.period).toEqual(PERIOD);
  });

  it('AC-5 one row per person, A to Z, with zeros for people without leads', () => {
    const result = build(
      [
        lead({ assignedToId: 'u-bilal', status: 'confirmed' }),
        lead({ assignedToId: 'u-bilal' }),
        lead({ assignedToId: null }),
      ],
      [BILAL, AYESHA],
    );

    expect(result.people).toEqual([
      {
        ...AYESHA,
        handled: 0,
        confirmed: 0,
        successRate: null,
        quotationsSent: 0,
        quotationsAccepted: 0,
      },
      {
        ...BILAL,
        handled: 2,
        confirmed: 1,
        successRate: 50,
        quotationsSent: 0,
        quotationsAccepted: 0,
      },
    ]);
    expect(result.team.handled).toBe(3);
  });

  it('AC-7 byMonth lists every month of the period, zeros too', () => {
    const result = build([
      lead({ createdAt: new Date('2026-11-02T06:00:00.000Z'), status: 'confirmed' }),
      lead({ createdAt: new Date('2026-11-03T06:00:00.000Z') }),
    ]);

    expect(result.byMonth).toEqual([
      { month: '2026-10', handled: 0, confirmed: 0, successRate: null },
      { month: '2026-11', handled: 2, confirmed: 1, successRate: 50 },
    ]);
  });

  it('AC-7 bySource lists every source in a fixed order', () => {
    const result = build([lead({ source: 'call' }), lead({ source: 'call', status: 'confirmed' })]);

    expect(result.bySource.map((row) => row.source)).toEqual([
      'website',
      'whatsapp',
      'call',
      'walk_in',
      'facebook',
      'instagram',
    ]);
    expect(result.bySource[2]).toEqual({
      source: 'call',
      handled: 2,
      confirmed: 1,
      successRate: 50,
    });
    expect(result.bySource[0].handled).toBe(0);
  });

  it('AC-7 byTrip: most handled first, then A to Z, leads without a trip as one row', () => {
    const result = build([
      lead({ tripId: 't-hunza', tripSlug: 'hunza', tripTitle: 'Hunza' }),
      lead({ tripId: 't-hunza', tripSlug: 'hunza', tripTitle: 'Hunza', status: 'confirmed' }),
      lead({ tripId: 't-naran', tripSlug: 'naran', tripTitle: 'Naran' }),
      lead(),
    ]);

    expect(result.byTrip).toEqual([
      {
        tripId: 't-hunza',
        tripSlug: 'hunza',
        title: 'Hunza',
        isOther: false,
        handled: 2,
        confirmed: 1,
        successRate: 50,
      },
      {
        tripId: 't-naran',
        tripSlug: 'naran',
        title: 'Naran',
        isOther: false,
        handled: 1,
        confirmed: 0,
        successRate: 0,
      },
      {
        tripId: null,
        tripSlug: null,
        title: null,
        isOther: false,
        handled: 1,
        confirmed: 0,
        successRate: 0,
      },
    ]);
  });

  it('AC-7 byTrip keeps the top 10 and sums the rest in one other row', () => {
    const leads: InsightLead[] = [];
    for (let index = 1; index <= 12; index += 1) {
      const title = `Trip ${String(index).padStart(2, '0')}`;
      // Trip 01 has 12 leads, Trip 12 has 1.
      for (let count = 0; count < 13 - index; count += 1) {
        leads.push(
          lead({
            tripId: `t-${index}`,
            tripSlug: `trip-${index}`,
            tripTitle: title,
            status: 'confirmed',
          }),
        );
      }
    }

    const result = build(leads);

    expect(TOP_GROUPS).toBe(10);
    expect(result.byTrip).toHaveLength(11);
    expect(result.byTrip[0].title).toBe('Trip 01');
    expect(result.byTrip[9].title).toBe('Trip 10');
    expect(result.byTrip[10]).toEqual({
      tripId: null,
      tripSlug: null,
      title: null,
      isOther: true,
      handled: 3,
      confirmed: 3,
      successRate: 100,
    });
  });

  it('AC-7 byCity groups trimmed, any case, shown as the most common spelling', () => {
    const result = build([
      lead({ city: 'Lahore' }),
      lead({ city: ' lahore ' }),
      lead({ city: 'Lahore', status: 'confirmed' }),
      lead({ city: 'Karachi' }),
      lead({ city: '  ' }),
      lead({ city: null }),
    ]);

    expect(result.byCity).toEqual([
      { city: 'Lahore', isOther: false, handled: 3, confirmed: 1, successRate: 33 },
      { city: null, isOther: false, handled: 2, confirmed: 0, successRate: 0 },
      { city: 'Karachi', isOther: false, handled: 1, confirmed: 0, successRate: 0 },
    ]);
  });

  it('AC-8 highlights by confirmed leads', () => {
    const result = build(
      [
        lead({
          createdAt: new Date('2026-10-05T06:00:00.000Z'),
          status: 'confirmed',
          source: 'call',
          tripId: 't-naran',
          tripSlug: 'naran',
          tripTitle: 'Naran',
          assignedToId: 'u-ayesha',
        }),
        lead({
          createdAt: new Date('2026-10-06T06:00:00.000Z'),
          status: 'confirmed',
          source: 'call',
          tripId: 't-naran',
          tripSlug: 'naran',
          tripTitle: 'Naran',
          assignedToId: 'u-ayesha',
        }),
        lead({
          createdAt: new Date('2026-11-05T06:00:00.000Z'),
          status: 'confirmed',
          source: 'website',
          tripId: 't-hunza',
          tripSlug: 'hunza',
          tripTitle: 'Hunza',
          assignedToId: 'u-bilal',
        }),
      ],
      [AYESHA, BILAL],
    );

    expect(result.highlights).toEqual({
      bestMonth: { month: '2026-10', confirmed: 2 },
      topTrip: { tripId: 't-naran', tripSlug: 'naran', title: 'Naran', confirmed: 2 },
      topSource: { source: 'call', confirmed: 2 },
      topPerson: { userId: 'u-ayesha', name: 'Ayesha', confirmed: 2 },
    });
  });

  it('AC-8 ties go to the earliest month or the first name A to Z', () => {
    const result = build(
      [
        lead({
          createdAt: new Date('2026-11-05T06:00:00.000Z'),
          status: 'confirmed',
          source: 'whatsapp',
          tripId: 't-naran',
          tripSlug: 'naran',
          tripTitle: 'Naran',
          assignedToId: 'u-bilal',
        }),
        lead({
          createdAt: new Date('2026-10-05T06:00:00.000Z'),
          status: 'confirmed',
          source: 'call',
          tripId: 't-hunza',
          tripSlug: 'hunza',
          tripTitle: 'Hunza',
          assignedToId: 'u-ayesha',
        }),
      ],
      [BILAL, AYESHA],
    );

    expect(result.highlights).toEqual({
      bestMonth: { month: '2026-10', confirmed: 1 },
      topTrip: { tripId: 't-hunza', tripSlug: 'hunza', title: 'Hunza', confirmed: 1 },
      topSource: { source: 'call', confirmed: 1 },
      topPerson: { userId: 'u-ayesha', name: 'Ayesha', confirmed: 1 },
    });
  });

  it('AC-8 no highlights without confirmed leads; no top person for sales', () => {
    expect(build([lead()], [AYESHA]).highlights).toEqual({
      bestMonth: null,
      topTrip: null,
      topSource: null,
      topPerson: null,
    });

    const own = build([lead({ status: 'confirmed', assignedToId: 'u-ayesha' })], [AYESHA], false);
    expect(own.highlights.topPerson).toBeNull();
    expect(own.highlights.bestMonth).toEqual({ month: '2026-11', confirmed: 1 });
  });
});
