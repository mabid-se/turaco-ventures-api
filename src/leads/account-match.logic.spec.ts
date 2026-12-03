import {
  decideLeadLink,
  linkedNoteText,
  matchedOn,
  sortAccountMatches,
} from './account-match.logic.js';

describe('M5-06 account match logic', () => {
  const lead = { phone: '+923001112233', email: 'Ayesha@Example.com' };

  it('AC-1 matches on phone, email or both', () => {
    expect(matchedOn(lead, { phone: '+923001112233', email: 'other@example.com' })).toEqual([
      'phone',
    ]);
    expect(matchedOn(lead, { phone: null, email: 'ayesha@example.com' })).toEqual(['email']);
    expect(matchedOn(lead, { phone: '+923001112233', email: 'AYESHA@example.com' })).toEqual([
      'phone',
      'email',
    ]);
    expect(matchedOn(lead, { phone: '+923009999999', email: 'x@example.com' })).toEqual([]);
  });

  it('AC-1 a lead without an email only matches on phone', () => {
    const noEmail = { phone: '+923001112233', email: null };
    expect(matchedOn(noEmail, { phone: null, email: 'ayesha@example.com' })).toEqual([]);
  });

  it('AC-2 best match first, then newest account, at most 10', () => {
    const older = new Date('2026-01-01T00:00:00Z');
    const newer = new Date('2026-06-01T00:00:00Z');
    const rows = [
      { id: 'a', matchedOn: ['email' as const], createdAt: newer },
      { id: 'b', matchedOn: ['phone' as const, 'email' as const], createdAt: older },
      { id: 'c', matchedOn: ['phone' as const], createdAt: older },
      ...Array.from({ length: 10 }, (_, index) => ({
        id: `z${index}`,
        matchedOn: ['phone' as const],
        createdAt: older,
      })),
    ];
    const sorted = sortAccountMatches(rows);
    expect(sorted).toHaveLength(10);
    expect(sorted.slice(0, 2).map((row) => row.id)).toEqual(['b', 'a']);
  });

  it('AC-5 same account is unchanged, another account is a conflict', () => {
    expect(decideLeadLink(null, 'u1')).toBe('link');
    expect(decideLeadLink('u1', 'u1')).toBe('unchanged');
    expect(decideLeadLink('u2', 'u1')).toBe('conflict');
  });

  it('AC-4 history note text', () => {
    expect(linkedNoteText('Ayesha Khan')).toBe('Linked to customer account Ayesha Khan');
  });
});
