import {
  compareLabels,
  countLeads,
  countTeam,
  groupBy,
  type InsightLead,
  pickTop,
  successRate,
} from './insights-groups.logic.js';

/** Counting helpers of the dashboard insights (M4-08), tested on their own (M7-03 AC-4). */

function lead(overrides: Partial<InsightLead> = {}): InsightLead {
  return {
    createdAt: new Date('2026-11-02T08:00:00.000Z'),
    status: 'new',
    source: 'website',
    city: 'Lahore',
    tripId: null,
    tripSlug: null,
    tripTitle: null,
    assignedToId: null,
    quotations: [],
    ...overrides,
  };
}

describe('successRate', () => {
  it('is the confirmed share as a whole percent, or null when nothing was handled', () => {
    expect(successRate(1, 3)).toBe(33);
    expect(successRate(2, 3)).toBe(67);
    expect(successRate(0, 0)).toBeNull();
  });
});

describe('countLeads and countTeam', () => {
  it('counts handled, confirmed, sent and accepted', () => {
    const leads = [
      lead({
        status: 'confirmed',
        quotations: [
          { status: 'accepted', sentAt: new Date('2026-11-03T08:00:00.000Z') },
          { status: 'draft', sentAt: null },
        ],
      }),
      lead({ quotations: [{ status: 'sent', sentAt: new Date('2026-11-04T08:00:00.000Z') }] }),
    ];

    expect(countLeads(leads)).toEqual({ handled: 2, confirmed: 1, successRate: 50 });
    expect(countTeam(leads)).toEqual({
      handled: 2,
      confirmed: 1,
      successRate: 50,
      quotationsSent: 2,
      quotationsAccepted: 1,
    });
  });
});

describe('groupBy', () => {
  it('groups leads by the key, keeping their order', () => {
    const lahore = lead({ city: 'Lahore' });
    const karachi = lead({ city: 'Karachi' });
    const lahoreAgain = lead({ city: 'Lahore', status: 'confirmed' });

    const groups = groupBy([lahore, karachi, lahoreAgain], (item) => item.city ?? '');

    expect([...groups.keys()]).toEqual(['Lahore', 'Karachi']);
    expect(groups.get('Lahore')).toEqual([lahore, lahoreAgain]);
  });
});

describe('compareLabels', () => {
  it('sorts names alphabetically and null after every name', () => {
    expect(compareLabels('Hunza', 'Hunza')).toBe(0);
    expect(compareLabels(null, null)).toBe(0);
    expect(compareLabels(null, 'Hunza')).toBe(1);
    expect(compareLabels('Hunza', null)).toBe(-1);
    expect(compareLabels('Hunza', 'Skardu')).toBeLessThan(0);
  });
});

describe('pickTop', () => {
  const name = (item: { name: string | null }) => item.name;

  it('picks the most confirmed; a tie goes to the first label in order', () => {
    const items = [
      { name: 'Skardu', confirmed: 2 },
      { name: null, confirmed: 2 },
      { name: 'Hunza', confirmed: 2 },
      { name: 'Naran', confirmed: 1 },
    ];

    expect(pickTop(items, name)).toEqual({ name: 'Hunza', confirmed: 2 });
  });

  it('is null when nothing was confirmed', () => {
    expect(pickTop([{ name: 'Hunza', confirmed: 0 }], name)).toBeNull();
    expect(pickTop([], name)).toBeNull();
  });
});
