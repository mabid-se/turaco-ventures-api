import {
  ASSIGNEE_INELIGIBLE_MESSAGE,
  ASSIGN_NOT_ALLOWED_MESSAGE,
  CLOSED_LEAD_STATUSES,
  LEAD_STATUSES,
  OPEN_LEAD_STATUSES,
  checkAssignee,
  checkDateFilters,
  checkDateRange,
  describeLeadChange,
  historyNoteTexts,
  leadScope,
  normalizeNoteText,
  pakistanDayRange,
  resolveAssigneeFilter,
  statusLabel,
  type LeadStatusValue,
} from './leads.logic.js';

const ASSIGNEE = { kind: 'user', userId: '6f1c2f7e-3b7a-4b2c-9f3e-1d2c3b4a5e6f' } as const;

describe('lead inbox logic (pure)', () => {
  it('resolveAssigneeFilter maps me, none and a UUID', () => {
    const cases = [
      { input: undefined, expected: { kind: 'any' } },
      { input: 'me', expected: { kind: 'me' } },
      { input: 'none', expected: { kind: 'none' } },
      { input: '6f1c2f7e-3b7a-4b2c-9f3e-1d2c3b4a5e6f', expected: ASSIGNEE },
      { input: 'not-a-uuid', expected: null },
      { input: '', expected: null },
    ];

    for (const { input, expected } of cases) {
      expect(resolveAssigneeFilter(input)).toEqual(expected);
    }
  });

  it('statusLabel covers all nine statuses', () => {
    const cases: Array<[LeadStatusValue, string]> = [
      ['new', 'New'],
      ['in_discussion', 'In discussion'],
      ['quoted', 'Quoted'],
      ['postponed', 'Postponed'],
      ['confirmed', 'Confirmed'],
      ['no_response', 'No response'],
      ['not_interested', 'Not interested'],
      ['cancelled', 'Cancelled'],
      ['invalid', 'Invalid'],
    ];

    expect(LEAD_STATUSES).toHaveLength(cases.length);
    for (const [status, label] of cases) {
      expect(statusLabel(status)).toBe(label);
    }
  });

  it('historyNoteTexts writes status, assign, reassign and unassign texts; none when nothing changed', () => {
    const bilal = { id: 'user-bilal', name: 'Bilal Ahmed' };
    const sara = { id: 'user-sara', name: 'Sara Malik' };

    expect(
      historyNoteTexts({
        beforeStatus: 'new',
        afterStatus: 'in_discussion',
        beforeAssignee: null,
        afterAssignee: null,
      }),
    ).toEqual(['Status changed from New to In discussion']);

    expect(
      historyNoteTexts({
        beforeStatus: 'new',
        afterStatus: 'new',
        beforeAssignee: null,
        afterAssignee: bilal,
      }),
    ).toEqual(['Assigned to Bilal Ahmed']);

    expect(
      historyNoteTexts({
        beforeStatus: 'new',
        afterStatus: 'new',
        beforeAssignee: bilal,
        afterAssignee: sara,
      }),
    ).toEqual(['Reassigned from Bilal Ahmed to Sara Malik']);

    expect(
      historyNoteTexts({
        beforeStatus: 'new',
        afterStatus: 'new',
        beforeAssignee: bilal,
        afterAssignee: null,
      }),
    ).toEqual(['Unassigned from Bilal Ahmed']);

    expect(
      historyNoteTexts({
        beforeStatus: 'new',
        afterStatus: 'new',
        beforeAssignee: bilal,
        afterAssignee: bilal,
      }),
    ).toEqual([]);

    expect(
      historyNoteTexts({
        beforeStatus: 'quoted',
        afterStatus: 'confirmed',
        beforeAssignee: bilal,
        afterAssignee: sara,
      }),
    ).toEqual([
      'Status changed from Quoted to Confirmed',
      'Reassigned from Bilal Ahmed to Sara Malik',
    ]);
  });

  it('checkAssignee accepts active sales, admin and super admin; refuses customer, operations, accounts and inactive users', () => {
    expect(checkAssignee({ role: 'sales', isActive: true })).toBe(true);
    expect(checkAssignee({ role: 'admin', isActive: true })).toBe(true);
    expect(checkAssignee({ role: 'super_admin', isActive: true })).toBe(true);
    expect(checkAssignee({ role: 'customer', isActive: true })).toBe(false);
    expect(checkAssignee({ role: 'operations', isActive: true })).toBe(false);
    expect(checkAssignee({ role: 'accounts', isActive: true })).toBe(false);
    expect(checkAssignee({ role: 'sales', isActive: false })).toBe(false);
    expect(checkAssignee({ role: 'admin', isActive: false })).toBe(false);
    expect(checkAssignee(null)).toBe(false);
  });

  it('leadScope returns all for leads:read:all and assigned-to-self otherwise', () => {
    expect(leadScope({ id: 'user-1', role: 'super_admin' })).toEqual({ kind: 'all' });
    expect(leadScope({ id: 'user-1', role: 'admin' })).toEqual({ kind: 'all' });
    expect(leadScope({ id: 'user-1', role: 'sales' })).toEqual({
      kind: 'assigned',
      userId: 'user-1',
    });
    // Roles without lead access are still scoped to themselves; the guard refuses them first.
    expect(leadScope({ id: 'user-1', role: 'operations' })).toEqual({
      kind: 'assigned',
      userId: 'user-1',
    });
    expect(leadScope({ id: 'user-1', role: null })).toEqual({ kind: 'assigned', userId: 'user-1' });
  });

  it('the open and closed lists together cover every lead status', () => {
    expect(OPEN_LEAD_STATUSES).toEqual([
      'new',
      'in_discussion',
      'quoted',
      'postponed',
      'no_response',
    ]);
    expect(CLOSED_LEAD_STATUSES).toEqual(['confirmed', 'not_interested', 'cancelled', 'invalid']);
    expect([...OPEN_LEAD_STATUSES, ...CLOSED_LEAD_STATUSES].sort()).toEqual(
      [...LEAD_STATUSES].sort(),
    );
  });

  it('keeps the fixed assignee messages the API documents', () => {
    expect(ASSIGNEE_INELIGIBLE_MESSAGE).toBe('Choose an active sales, admin or super admin user');
    expect(ASSIGN_NOT_ALLOWED_MESSAGE).toBe(
      'You do not have permission to change who a lead is assigned to',
    );
  });

  it('normalizeNoteText trims and rejects empty text', () => {
    expect(normalizeNoteText('  Called, will confirm dates tomorrow.  ')).toBe(
      'Called, will confirm dates tomorrow.',
    );
    expect(normalizeNoteText('   ')).toBeNull();
    expect(normalizeNoteText('')).toBeNull();
  });

  it('describeLeadChange lists only the changed status and assignee', () => {
    expect(
      describeLeadChange({
        beforeStatus: 'new',
        afterStatus: 'in_discussion',
        beforeAssigneeId: null,
        afterAssigneeId: null,
      }),
    ).toEqual(['status=new->in_discussion']);

    expect(
      describeLeadChange({
        beforeStatus: 'new',
        afterStatus: 'new',
        beforeAssigneeId: null,
        afterAssigneeId: 'user-bilal',
      }),
    ).toEqual(['assignedTo=none->user-bilal']);

    expect(
      describeLeadChange({
        beforeStatus: 'quoted',
        afterStatus: 'confirmed',
        beforeAssigneeId: 'user-bilal',
        afterAssigneeId: null,
      }),
    ).toEqual(['status=quoted->confirmed', 'assignedTo=user-bilal->none']);

    expect(
      describeLeadChange({
        beforeStatus: 'new',
        afterStatus: 'new',
        beforeAssigneeId: 'user-bilal',
        afterAssigneeId: 'user-bilal',
      }),
    ).toEqual([]);
  });

  it('pakistanDayRange turns YYYY-MM-DD into UTC start and end', () => {
    const range = pakistanDayRange('2026-11-30');

    expect(range.startUtc.toISOString()).toBe('2026-11-29T19:00:00.000Z');
    expect(range.endUtc.toISOString()).toBe('2026-11-30T18:59:59.999Z');
  });

  it('checkDateRange refuses from after to', () => {
    expect(checkDateRange({ label: 'created', from: '2026-11-01', to: '2026-11-30' })).toBeNull();
    expect(checkDateRange({ label: 'created', from: '2026-11-30', to: '2026-11-30' })).toBeNull();
    expect(checkDateRange({ label: 'created', from: '2026-12-01', to: '2026-11-30' })).toEqual({
      field: 'createdFrom',
      message: 'createdFrom must be on or before createdTo',
    });
  });

  it('checkDateFilters rejects a value that is not a real calendar day', () => {
    expect(checkDateFilters({})).toEqual([]);
    expect(checkDateFilters({ createdFrom: '2026-11-01' })).toEqual([]);

    expect(checkDateFilters({ createdFrom: '2026-13-01' })).toEqual([
      { field: 'createdFrom', message: 'Must be a date like 2026-11-30' },
    ]);
    expect(checkDateFilters({ travelTo: '30-11-2026' })).toEqual([
      { field: 'travelTo', message: 'Must be a date like 2026-11-30' },
    ]);
    expect(checkDateFilters({ travelFrom: '2026-12-01', travelTo: '2026-11-30' })).toEqual([
      {
        field: 'travelFrom',
        message: 'travelFrom must be on or before travelTo',
      },
    ]);
  });
});
