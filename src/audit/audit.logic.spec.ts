import {
  MASKED_VALUE,
  auditSummary,
  buildAuditEntry,
  changedSides,
  checkAuditRange,
  staffAuditAction,
} from './audit.logic.js';

describe('changedSides (AC-5)', () => {
  it('keeps only the fields that changed', () => {
    expect(
      changedSides(
        { amount: 50_000, method: 'cash', paidAt: '2026-12-01T06:00:00.000Z' },
        { amount: 60_000, method: 'cash', paidAt: '2026-12-01T06:00:00.000Z' },
      ),
    ).toEqual({ before: { amount: 50_000 }, after: { amount: 60_000 } });
  });

  it('returns null when nothing changed', () => {
    expect(changedSides({ amount: 1, note: null }, { amount: 1, note: null })).toBeNull();
  });

  it('masks free text on both sides, never its words', () => {
    expect(
      changedSides(
        { amount: 5, note: 'Paid by Ali, 0300 1234567', reference: 'TRX-1' },
        { amount: 5, note: 'Paid by Ali', reference: 'TRX-1' },
        ['note', 'reference'],
      ),
    ).toEqual({ before: { note: MASKED_VALUE }, after: { note: MASKED_VALUE } });
  });

  it('a cleared masked field still shows as changed', () => {
    expect(changedSides({ note: 'old words' }, { note: null }, ['note'])).toEqual({
      before: { note: MASKED_VALUE },
      after: { note: MASKED_VALUE },
    });
  });

  it('on create: before is null and after holds the fields that are set', () => {
    expect(
      changedSides(null, { amount: 50_000, reference: 'TRX-88213', note: null }, ['reference']),
    ).toEqual({ before: null, after: { amount: 50_000, reference: MASKED_VALUE } });
  });

  it('on archive: after is null and before holds the fields that were set', () => {
    expect(changedSides({ amount: 50_000, note: null }, null, ['note'])).toEqual({
      before: { amount: 50_000 },
      after: null,
    });
  });
});

describe('auditSummary', () => {
  it('names the changed fields on an update', () => {
    expect(
      auditSummary('Payment RC-2026-0008', 'updated', {
        before: { amount: 1, note: MASKED_VALUE },
        after: { amount: 2, note: MASKED_VALUE },
      }),
    ).toBe('Payment RC-2026-0008 updated: amount, note');
  });

  it('shows the old and new status', () => {
    expect(
      auditSummary('Quotation QT-2026-0012', 'status_changed', {
        before: { status: 'sent' },
        after: { status: 'accepted' },
      }),
    ).toBe('Quotation QT-2026-0012 status changed: sent to accepted');
  });

  it('shows the old and new role', () => {
    expect(
      auditSummary('Sana Khan', 'role_changed', {
        before: { role: 'sales' },
        after: { role: 'admin' },
      }),
    ).toBe('Sana Khan role changed: sales to admin');
  });

  it('uses plain words for the other actions', () => {
    const sides = { before: null, after: { amount: 1 } };
    expect(auditSummary('Payment RC-2026-0001', 'created', sides)).toBe(
      'Payment RC-2026-0001 created',
    );
    expect(auditSummary('Fuel expense', 'archived', sides)).toBe('Fuel expense archived');
    expect(auditSummary('Sana Khan', 'deactivated', sides)).toBe('Sana Khan deactivated');
    expect(auditSummary('Sana Khan', 'reactivated', sides)).toBe('Sana Khan reactivated');
  });
});

describe('buildAuditEntry', () => {
  const base = {
    entity: 'payment' as const,
    entityId: '7d0f5a52-6b0e-4a43-9a61-1f1f6f1c9e10',
    actorId: '0b8b1d55-0a1f-4d0a-8f43-3a7c55e3a001',
    subject: 'Payment RC-2026-0008',
  };

  it('builds the row with the summary and the changed fields', () => {
    expect(
      buildAuditEntry({
        ...base,
        action: 'updated',
        before: { amount: 50_000, note: 'a' },
        after: { amount: 60_000, note: 'a' },
        masked: ['note'],
      }),
    ).toEqual({
      entity: 'payment',
      entityId: base.entityId,
      actorId: base.actorId,
      action: 'updated',
      summary: 'Payment RC-2026-0008 updated: amount',
      before: { amount: 50_000 },
      after: { amount: 60_000 },
    });
  });

  it('returns null for an edit that changes nothing', () => {
    expect(
      buildAuditEntry({ ...base, action: 'updated', before: { amount: 1 }, after: { amount: 1 } }),
    ).toBeNull();
  });
});

describe('staffAuditAction (AC-1)', () => {
  it('deactivation and reactivation win over a role change', () => {
    expect(staffAuditAction({ isActive: true }, { isActive: false })).toBe('deactivated');
    expect(staffAuditAction({ isActive: false }, { isActive: true })).toBe('reactivated');
    expect(staffAuditAction({ isActive: true }, { isActive: true })).toBe('role_changed');
  });
});

describe('checkAuditRange (AC-8)', () => {
  it('accepts no dates, one date, or an ordered range', () => {
    expect(checkAuditRange(undefined, undefined)).toEqual([]);
    expect(checkAuditRange('2026-12-01', undefined)).toEqual([]);
    expect(checkAuditRange('2026-12-01', '2026-12-01')).toEqual([]);
  });

  it('refuses a day that does not exist', () => {
    expect(checkAuditRange('2026-02-30', undefined)).toEqual([
      { field: 'from', message: 'must be a date like 2026-05-12' },
    ]);
  });

  it('refuses to before from', () => {
    expect(checkAuditRange('2026-12-05', '2026-12-01')).toEqual([
      { field: 'to', message: 'to must be on or after from' },
    ]);
  });
});
