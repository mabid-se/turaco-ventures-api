import { hasPermission } from '../auth/permissions.js';

/**
 * Pure rules for the staff leads inbox. No Nest, no Prisma, no I/O: the caller
 * passes every value in, so the tests control dates and ids.
 */

export const LEAD_STATUSES = [
  'new',
  'in_discussion',
  'quoted',
  'postponed',
  'confirmed',
  'no_response',
  'not_interested',
  'cancelled',
  'invalid',
] as const;

export type LeadStatusValue = (typeof LEAD_STATUSES)[number];

/**
 * Open leads still need someone to work them, so they are unassigned when their
 * assignee can no longer hold leads (M2-10, AC-11). Closed leads keep the person
 * who handled them for later sales reports.
 */
export const OPEN_LEAD_STATUSES = [
  'new',
  'in_discussion',
  'quoted',
  'postponed',
  'no_response',
] as const satisfies readonly LeadStatusValue[];

export const CLOSED_LEAD_STATUSES = [
  'confirmed',
  'not_interested',
  'cancelled',
  'invalid',
] as const satisfies readonly LeadStatusValue[];

const STATUS_LABELS: Record<LeadStatusValue, string> = {
  new: 'New',
  in_discussion: 'In discussion',
  quoted: 'Quoted',
  postponed: 'Postponed',
  confirmed: 'Confirmed',
  no_response: 'No response',
  not_interested: 'Not interested',
  cancelled: 'Cancelled',
  invalid: 'Invalid',
};

export const LEAD_NOT_FOUND_MESSAGE = 'Lead not found';
export const ASSIGNEE_INELIGIBLE_MESSAGE = 'Choose an active sales, admin or super admin user';
export const ASSIGN_NOT_ALLOWED_MESSAGE =
  'You do not have permission to change who a lead is assigned to';
export const NOTE_TEXT_MAX_LENGTH = 2000;

export type FieldIssue = { field: string; message: string };

/** Sentence-case label used in history notes, for example `In discussion`. */
export function statusLabel(status: LeadStatusValue): string {
  return STATUS_LABELS[status];
}

/** What the `assignee` query value means. `any` is "no filter". */
export type AssigneeFilter =
  { kind: 'any' } | { kind: 'me' } | { kind: 'none' } | { kind: 'user'; userId: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `me`, `none`, a user id, or `any` when the param is absent; `null` if invalid. */
export function resolveAssigneeFilter(value: string | undefined): AssigneeFilter | null {
  if (value === undefined) {
    return { kind: 'any' };
  }
  if (value === 'me') {
    return { kind: 'me' };
  }
  if (value === 'none') {
    return { kind: 'none' };
  }
  return UUID_PATTERN.test(value) ? { kind: 'user', userId: value } : null;
}

/**
 * Phone search digits now live in `src/common/phone/phone.logic.ts`, because
 * vendors search phones the same way leads do (M3-01).
 */

const DAY_MS = 24 * 60 * 60 * 1000;
/** Pakistan is UTC+5 all year, so local midnight is 19:00 UTC the day before. */
const PAKISTAN_OFFSET_MS = 5 * 60 * 60 * 1000;

export type PakistanDayRange = { startUtc: Date; endUtc: Date };

/** The first and last instant of one Pakistan calendar day, as UTC. */
export function pakistanDayRange(day: string): PakistanDayRange {
  const [year, month, date] = day.split('-').map(Number);
  const startMs = Date.UTC(year, month - 1, date) - PAKISTAN_OFFSET_MS;
  return { startUtc: new Date(startMs), endUtc: new Date(startMs + DAY_MS - 1) };
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** True for a real calendar day written as `YYYY-MM-DD` (rejects `2026-13-01`). */
export function isCalendarDay(value: string): boolean {
  if (!DATE_PATTERN.test(value)) {
    return false;
  }
  const [year, month, date] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, date));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === date
  );
}

export type DateRangeInput = { label: string; from?: string; to?: string };

/** `from` may not be later than `to`; either end may be missing. */
export function checkDateRange(input: DateRangeInput): FieldIssue | null {
  if (input.from === undefined || input.to === undefined || input.from <= input.to) {
    return null;
  }
  return {
    field: `${input.label}From`,
    message: `${input.label}From must be on or before ${input.label}To`,
  };
}

export type LeadDateFilters = {
  createdFrom?: string;
  createdTo?: string;
  travelFrom?: string;
  travelTo?: string;
};

const DATE_FILTER_FIELDS = ['createdFrom', 'createdTo', 'travelFrom', 'travelTo'] as const;

/** Every date filter must be a real day, and each `from`/`to` pair in order. */
export function checkDateFilters(filters: LeadDateFilters): FieldIssue[] {
  const issues: FieldIssue[] = [];

  for (const field of DATE_FILTER_FIELDS) {
    const value = filters[field];
    if (value !== undefined && !isCalendarDay(value)) {
      issues.push({ field, message: 'Must be a date like 2026-11-30' });
    }
  }

  const created = checkDateRange({
    label: 'created',
    from: filters.createdFrom,
    to: filters.createdTo,
  });
  const travel = checkDateRange({
    label: 'travel',
    from: filters.travelFrom,
    to: filters.travelTo,
  });
  if (created !== null) {
    issues.push(created);
  }
  if (travel !== null) {
    issues.push(travel);
  }

  return issues;
}

export type AssigneeCandidate = { role: string | null; isActive: boolean } | null;

/** A lead can only be assigned to an active user who can update leads. */
export function checkAssignee(candidate: AssigneeCandidate): boolean {
  if (candidate === null) {
    return false;
  }
  return candidate.isActive && hasPermission(candidate.role, 'leads:update');
}

/**
 * Which leads a caller may see. `leads:read:all` sees every lead; every other
 * caller sees only the leads assigned to them (today only `sales`).
 */
export type LeadScope = { kind: 'all' } | { kind: 'assigned'; userId: string };

export function leadScope(user: { id: string; role: string | null }): LeadScope {
  return hasPermission(user.role, 'leads:read:all')
    ? { kind: 'all' }
    : { kind: 'assigned', userId: user.id };
}

/** Trimmed note text, or `null` when only spaces were sent. */
export function normalizeNoteText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export type LeadPerson = { id: string; name: string };

export type LeadHistoryInput = {
  beforeStatus: LeadStatusValue;
  afterStatus: LeadStatusValue;
  beforeAssignee: LeadPerson | null;
  afterAssignee: LeadPerson | null;
};

function assigneeChangeText(before: LeadPerson | null, after: LeadPerson | null): string | null {
  if (before === null && after === null) {
    return null;
  }
  if (after === null && before !== null) {
    return `Unassigned from ${before.name}`;
  }
  if (before === null && after !== null) {
    return `Assigned to ${after.name}`;
  }
  if (before !== null && after !== null && before.id !== after.id) {
    return `Reassigned from ${before.name} to ${after.name}`;
  }
  return null;
}

/** One history note per real change, in a stable order: status first. */
export function historyNoteTexts(input: LeadHistoryInput): string[] {
  const texts: string[] = [];

  if (input.beforeStatus !== input.afterStatus) {
    texts.push(
      `Status changed from ${statusLabel(input.beforeStatus)} to ${statusLabel(input.afterStatus)}`,
    );
  }

  const assigneeText = assigneeChangeText(input.beforeAssignee, input.afterAssignee);
  if (assigneeText !== null) {
    texts.push(assigneeText);
  }

  return texts;
}

export type LeadChangeInput = {
  beforeStatus: LeadStatusValue;
  afterStatus: LeadStatusValue;
  beforeAssigneeId: string | null;
  afterAssigneeId: string | null;
};

/** Log fragments for the parts that really changed, ids and enums only. */
export function describeLeadChange(input: LeadChangeInput): string[] {
  const parts: string[] = [];

  if (input.beforeStatus !== input.afterStatus) {
    parts.push(`status=${input.beforeStatus}->${input.afterStatus}`);
  }
  if (input.beforeAssigneeId !== input.afterAssigneeId) {
    const before = input.beforeAssigneeId ?? 'none';
    const after = input.afterAssigneeId ?? 'none';
    parts.push(`assignedTo=${before}->${after}`);
  }

  return parts;
}
