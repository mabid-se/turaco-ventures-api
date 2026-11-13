import { statusLabel, type FieldIssue, type LeadStatusValue } from './leads.logic.js';

/**
 * M2-08: only a `new` lead may be unassigned. Pure, no Nest or Prisma; the
 * service passes in what the lead would look like after the change.
 */

export const ASSIGNEE_REQUIRED_PREFIX = 'Assign this lead before moving it to';
export const UNASSIGN_NOT_ALLOWED_MESSAGE = 'Only a lead in New can be unassigned';

export type LeadAssigneeInput = {
  /** The status after the change. */
  status: LeadStatusValue;
  /** The assignee id after the change, or `null` for nobody. */
  assigneeId: string | null;
  /** True when the request sent `assignedToId: null`. */
  unassignRequested: boolean;
};

/** A field issue on `assignedToId` when the lead would be past `new` with nobody assigned. */
export function checkLeadAssignee(input: LeadAssigneeInput): FieldIssue | null {
  if (input.status === 'new' || input.assigneeId !== null) {
    return null;
  }
  const message = input.unassignRequested
    ? UNASSIGN_NOT_ALLOWED_MESSAGE
    : `${ASSIGNEE_REQUIRED_PREFIX} ${statusLabel(input.status)}`;
  return { field: 'assignedToId', message };
}
