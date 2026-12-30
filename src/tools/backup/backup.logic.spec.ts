import {
  backupFileName,
  backupsToDelete,
  compareRowCounts,
  parseBackupTime,
  requireSettings,
} from './backup.logic.js';

/** A dump name for 21:00 UTC (02:00 Pakistan time) on the given UTC day. */
function nightly(day: string): string {
  return `turaco-prod-${day}T2100Z.dump`;
}

/** Nightly names for `count` days, newest first, ending on `lastDay`. */
function nightlies(lastDay: string, count: number): string[] {
  const last = new Date(`${lastDay}T21:00:00Z`).getTime();
  return Array.from({ length: count }, (_, index) =>
    nightly(new Date(last - index * 86_400_000).toISOString().slice(0, 10)),
  );
}

describe('backup file names (M7-02 AC-1)', () => {
  it('file name from UTC time', () => {
    expect(backupFileName(new Date('2026-12-07T21:00:42.123Z'))).toBe(
      'turaco-prod-2026-12-07T2100Z.dump',
    );
    expect(backupFileName(new Date('2027-01-01T03:05:00Z'))).toBe(
      'turaco-prod-2027-01-01T0305Z.dump',
    );
  });

  it('reads the time back from a name, and ignores other files', () => {
    expect(parseBackupTime('turaco-prod-2026-12-07T2100Z.dump')?.toISOString()).toBe(
      '2026-12-07T21:00:00.000Z',
    );
    expect(parseBackupTime('notes.txt')).toBeUndefined();
    expect(parseBackupTime('turaco-prod-2026-13-07T2100Z.dump')).toBeUndefined();
  });
});

describe('keep policy (M7-02 AC-5, AC-6)', () => {
  const now = new Date('2026-12-07T21:05:00Z');

  it('keeps 14 newest and first of each month', () => {
    const names = nightlies('2026-12-07', 40);
    const deleted = backupsToDelete({ names, newName: names[0] ?? '', now });

    const kept = names.filter((name) => !deleted.includes(name));
    expect(kept).toEqual([
      ...names.slice(0, 14),
      nightly('2026-11-01'), // first of November
      nightly('2026-10-29'), // first stored dump of October
    ]);
    // Oldest first, so a log line reads in date order.
    expect(deleted[0]).toBe(nightly('2026-10-30'));
    expect(deleted).toHaveLength(24);
  });

  it('keeps monthly dumps for 12 months, not 13', () => {
    const recent = nightlies('2026-12-07', 14);
    const monthly = ['2026-11-01', '2026-01-01', '2025-12-01', '2025-11-01'].map(nightly);
    const names = [...recent, ...monthly];
    const deleted = backupsToDelete({ names, newName: names[0] ?? '', now });

    // The 12 kept months run from January 2026 to December 2026.
    expect(deleted).toEqual([nightly('2025-11-01'), nightly('2025-12-01')]);
  });

  it('nothing deleted when the new dump is missing', () => {
    const names = nightlies('2026-12-06', 40);

    expect(backupsToDelete({ names, newName: nightly('2026-12-07'), now })).toEqual([]);
  });

  it('never deletes a file that is not a dump', () => {
    const names = [...nightlies('2026-12-07', 20), 'README.txt'];

    expect(backupsToDelete({ names, newName: names[0] ?? '', now })).not.toContain('README.txt');
  });
});

describe('row check (M7-02 AC-4)', () => {
  it('passes when every table has at least as many rows', () => {
    expect(compareRowCounts({ payment: 120, lead: 30 }, { payment: 121, lead: 30 })).toEqual([]);
  });

  it('fewer rows or missing table fails', () => {
    expect(compareRowCounts({ payment: 120, expense: 5 }, { payment: 119 })).toEqual([
      'Table expense is missing from the restored copy',
      'Table payment has 119 rows; production had 120',
    ]);
  });

  it('only checks that replaceable tables exist', () => {
    const before = { session: 9, quotation_item: 40, trip_day: 12, account: 4 };
    const after = { session: 2, quotation_item: 38, trip_day: 10, account: 3 };

    expect(compareRowCounts(before, after)).toEqual([]);
    expect(compareRowCounts(before, { session: 2 })).toContain(
      'Table quotation_item is missing from the restored copy',
    );
  });

  it('M9-12 AC-4: a shorter quotation plan passes, a missing quotation is reported', () => {
    const before = { quotation: 8, quotation_day: 31, quotation_inclusion: 40 };

    expect(
      compareRowCounts(before, { quotation: 8, quotation_day: 2, quotation_inclusion: 0 }),
    ).toEqual([]);
    expect(
      compareRowCounts(before, { quotation: 7, quotation_day: 2, quotation_inclusion: 0 }),
    ).toEqual(['Table quotation has 7 rows; production had 8']);
  });

  it('M9-01 AC-10: shorter cost lists pass, a missing cost version is reported', () => {
    const before = { trip_cost: 4, trip_cost_line: 30, trip_cost_city: 8, trip_company_price: 5 };
    const lists = { trip_cost_line: 9, trip_cost_city: 1, trip_company_price: 0 };

    expect(compareRowCounts(before, { trip_cost: 4, ...lists })).toEqual([]);
    expect(compareRowCounts(before, { trip_cost: 3, ...lists })).toEqual([
      'Table trip_cost has 3 rows; production had 4',
    ]);
  });
});

describe('settings (M7-02 AC-7)', () => {
  it('returns the values when every one is set', () => {
    expect(requireSettings({ A: 'one', B: 'two' }, ['A', 'B'])).toEqual({ A: 'one', B: 'two' });
  });

  it('names the missing settings and never shows a value', () => {
    const env = { BACKUP_DATABASE_URL: 'postgresql://secret@host/db', BUCKET: ' ' };

    expect(() => requireSettings(env, ['BACKUP_DATABASE_URL', 'BUCKET', 'KEY'])).toThrow(
      'Missing settings: BUCKET, KEY',
    );
    expect(() => requireSettings(env, ['BUCKET'])).not.toThrow(/secret/);
  });
});
