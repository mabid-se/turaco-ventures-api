/**
 * Pure rules of the nightly backup job (M7-02): dump file names, which old
 * dumps to delete, the row check of a restored copy and required settings.
 * No I/O here; the job's scripts call these.
 */

const NAME_PREFIX = 'turaco-prod-';
const NAME_PATTERN = /^turaco-prod-(\d{4})-(\d{2})-(\d{2})T(\d{2})(\d{2})Z\.dump$/;

/** Keep the newest 14 dumps, plus the first dump of each of the last 12 months (Q2 A). */
export const KEEP_NEWEST = 14;
export const KEEP_MONTHS = 12;

/**
 * Tables whose rows can go away without anything being wrong, so the row check
 * only asks that they exist: Better Auth removes expired sessions, used codes
 * and unlinked accounts, and an edit replaces these lists of child rows.
 */
export const REPLACEABLE_TABLES: ReadonlySet<string> = new Set([
  'session',
  'verification',
  'account',
  'quotation_item',
  'quotation_day',
  'quotation_inclusion',
  'trip_day',
  'trip_day_stop',
  'trip_inclusion',
  'trip_destination',
  'trip_cost_line',
  'trip_cost_city',
  'trip_company_price',
]);

export type RowCounts = Record<string, number>;

/** `turaco-prod-2026-12-07T2100Z.dump` for 21:00 UTC on December 7th, 2026. */
export function backupFileName(at: Date): string {
  const iso = at.toISOString(); // 2026-12-07T21:00:42.123Z
  return `${NAME_PREFIX}${iso.slice(0, 10)}T${iso.slice(11, 13)}${iso.slice(14, 16)}Z.dump`;
}

/** The UTC time in a dump's name, or undefined for any other file. */
export function parseBackupTime(name: string): Date | undefined {
  const match = NAME_PATTERN.exec(name);
  if (match === null) {
    return undefined;
  }
  const [, year, month, day, hour, minute] = match;
  const time = new Date(`${year}-${month}-${day}T${hour}:${minute}:00Z`);
  // `Date` rolls invalid days over (month 13), so the name must survive a round trip.
  return Number.isNaN(time.getTime()) || backupFileName(time) !== name ? undefined : time;
}

export type PruneInput = {
  /** Every file name in the backup store. */
  names: string[];
  /** The dump this run just uploaded. */
  newName: string;
  now: Date;
};

/**
 * The dumps to delete, oldest first. Deletes nothing when the dump this run
 * made is not in the store (AC-6), and never touches a file that is not a dump.
 */
export function backupsToDelete({ names, newName, now }: PruneInput): string[] {
  if (!names.includes(newName)) {
    return [];
  }
  const dumps = names
    .map((name) => ({ name, time: parseBackupTime(name) }))
    .filter((dump): dump is { name: string; time: Date } => dump.time !== undefined)
    .sort((a, b) => b.time.getTime() - a.time.getTime());

  const keep = new Set(dumps.slice(0, KEEP_NEWEST).map((dump) => dump.name));
  const months = lastMonths(now, KEEP_MONTHS);
  // Oldest first, so the first dump seen in a month is that month's first.
  for (const dump of [...dumps].reverse()) {
    const month = monthKey(dump.time);
    if (months.has(month)) {
      keep.add(dump.name);
      months.delete(month);
    }
  }
  return dumps
    .filter((dump) => !keep.has(dump.name))
    .reverse()
    .map((dump) => dump.name);
}

/** `2026-12` for any time in December 2026 (UTC). */
function monthKey(time: Date): string {
  return time.toISOString().slice(0, 7);
}

/** The month keys of `now`'s month and the `count - 1` months before it. */
function lastMonths(now: Date, count: number): Set<string> {
  const months = new Set<string>();
  for (let back = 0; back < count; back += 1) {
    months.add(monthKey(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1))));
  }
  return months;
}

/**
 * Problems found when the restored copy (`after`) is compared with production
 * just before the dump (`before`), sorted by table. Empty means the copy is good.
 * Nothing is hard deleted (decision 38), so a table may only grow.
 */
export function compareRowCounts(before: RowCounts, after: RowCounts): string[] {
  const problems: string[] = [];
  for (const table of Object.keys(before).sort()) {
    const had = before[table] ?? 0;
    const has = after[table];
    if (has === undefined) {
      problems.push(`Table ${table} is missing from the restored copy`);
    } else if (has < had && !REPLACEABLE_TABLES.has(table)) {
      problems.push(`Table ${table} has ${has} rows; production had ${had}`);
    }
  }
  return problems;
}

/**
 * The named settings from the environment. Throws with the names of the
 * missing ones only: values are connection strings and keys, never shown.
 */
export function requireSettings<Name extends string>(
  env: Record<string, string | undefined>,
  names: readonly Name[],
): Record<Name, string> {
  const missing = names.filter((name) => (env[name] ?? '').trim() === '');
  if (missing.length > 0) {
    throw new Error(`Missing settings: ${missing.join(', ')}`);
  }
  return Object.fromEntries(names.map((name) => [name, env[name]])) as Record<Name, string>;
}
