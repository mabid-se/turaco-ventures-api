/**
 * Audit log rules (spec M7-01). Pure: no Nest, no Prisma, no I/O.
 */
import { isCalendarDay, type FieldIssue } from '../leads/leads.logic.js';

export const AUDIT_ENTITIES = [
  'user',
  'payment',
  'expense',
  'quotation',
  'ip_block',
  'media_file',
] as const;
export type AuditEntityValue = (typeof AUDIT_ENTITIES)[number];

export const AUDIT_ACTIONS = [
  'created',
  'updated',
  'archived',
  'status_changed',
  'role_changed',
  'deactivated',
  'reactivated',
  'ended',
  'hidden',
  'shown',
  'removed',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** Q2 B: what a changed free-text field shows instead of its words. */
export const MASKED_VALUE = 'changed';

const DAY_MESSAGE = 'must be a date like 2026-05-12';
const ORDER_MESSAGE = 'to must be on or after from';

export type SnapshotValue = string | number | boolean | null;
/** The audited fields of one record, with dates already as ISO strings. */
export type Snapshot = Record<string, SnapshotValue>;
export type AuditSides = { before: Snapshot | null; after: Snapshot | null };

export type AuditDraft = {
  entity: AuditEntityValue;
  entityId: string;
  actorId: string;
  action: AuditAction;
  /** How the summary names the record, for example `Payment RC-2026-0008`. */
  subject: string;
  /** `null` on create. */
  before: Snapshot | null;
  /** `null` on archive. */
  after: Snapshot | null;
  /** Free-text fields stored only as "changed". */
  masked?: readonly string[];
};

export type AuditEntryData = Omit<AuditDraft, 'subject' | 'masked' | 'before' | 'after'> &
  AuditSides & { summary: string };

/**
 * AC-5: only the fields that differ. A missing side (create or archive) counts
 * as every field empty, so it lists the fields that are set. Returns null when
 * nothing changed.
 */
export function changedSides(
  before: Snapshot | null,
  after: Snapshot | null,
  masked: readonly string[] = [],
): AuditSides | null {
  const keys = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])];
  const changed = keys.filter((key) => (before?.[key] ?? null) !== (after?.[key] ?? null));
  if (changed.length === 0) {
    return null;
  }
  const pick = (side: Snapshot): Snapshot =>
    Object.fromEntries(
      changed.map((key) => [key, masked.includes(key) ? MASKED_VALUE : (side[key] ?? null)]),
    );
  return {
    before: before === null ? null : pick(before),
    after: after === null ? null : pick(after),
  };
}

function fromTo(sides: AuditSides, field: string): string {
  return `${String(sides.before?.[field])} to ${String(sides.after?.[field])}`;
}

/** One short sentence for the log list. */
export function auditSummary(subject: string, action: AuditAction, sides: AuditSides): string {
  switch (action) {
    case 'updated':
      return `${subject} updated: ${Object.keys(sides.after ?? sides.before ?? {}).join(', ')}`;
    case 'status_changed':
      return `${subject} status changed: ${fromTo(sides, 'status')}`;
    case 'role_changed':
      return `${subject} role changed: ${fromTo(sides, 'role')}`;
    default:
      return `${subject} ${action}`;
  }
}

/** The row to save, or null when an edit changed nothing (no entry). */
export function buildAuditEntry(draft: AuditDraft): AuditEntryData | null {
  const sides = changedSides(draft.before, draft.after, draft.masked);
  if (sides === null) {
    return null;
  }
  return {
    entity: draft.entity,
    entityId: draft.entityId,
    actorId: draft.actorId,
    action: draft.action,
    summary: auditSummary(draft.subject, draft.action, sides),
    ...sides,
  };
}

/** AC-1: a change of the active flag is the headline; otherwise it is a role change. */
export function staffAuditAction(
  before: { isActive: boolean },
  after: { isActive: boolean },
): AuditAction {
  if (before.isActive === after.isActive) {
    return 'role_changed';
  }
  return after.isActive ? 'reactivated' : 'deactivated';
}

/** AC-8: optional Pakistan days; both must be real days and in order. */
export function checkAuditRange(from: string | undefined, to: string | undefined): FieldIssue[] {
  const issues: FieldIssue[] = [];
  if (from !== undefined && !isCalendarDay(from)) {
    issues.push({ field: 'from', message: DAY_MESSAGE });
  }
  if (to !== undefined && !isCalendarDay(to)) {
    issues.push({ field: 'to', message: DAY_MESSAGE });
  }
  if (issues.length === 0 && from !== undefined && to !== undefined && to < from) {
    issues.push({ field: 'to', message: ORDER_MESSAGE });
  }
  return issues;
}
