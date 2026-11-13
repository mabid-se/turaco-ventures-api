import {
  ASSIGNEE_REQUIRED_PREFIX,
  UNASSIGN_NOT_ALLOWED_MESSAGE,
  checkLeadAssignee,
} from './lead-assignee.logic.js';
import { LEAD_STATUSES, type LeadStatusValue } from './leads.logic.js';

const AFTER_NEW: Array<[LeadStatusValue, string]> = [
  ['in_discussion', 'In discussion'],
  ['quoted', 'Quoted'],
  ['postponed', 'Postponed'],
  ['confirmed', 'Confirmed'],
  ['no_response', 'No response'],
  ['not_interested', 'Not interested'],
  ['cancelled', 'Cancelled'],
  ['invalid', 'Invalid'],
];

describe('checkLeadAssignee', () => {
  it('refuses every status after new without an assignee and passes new', () => {
    expect(AFTER_NEW).toHaveLength(LEAD_STATUSES.length - 1);

    for (const [status, label] of AFTER_NEW) {
      expect(checkLeadAssignee({ status, assigneeId: null, unassignRequested: false })).toEqual({
        field: 'assignedToId',
        message: `${ASSIGNEE_REQUIRED_PREFIX} ${label}`,
      });
    }

    expect(checkLeadAssignee({ status: 'new', assigneeId: null, unassignRequested: false })).toBe(
      null,
    );
    expect(checkLeadAssignee({ status: 'new', assigneeId: null, unassignRequested: true })).toBe(
      null,
    );
  });

  it('uses the unassign message when unassigning a lead that stays past new', () => {
    expect(
      checkLeadAssignee({ status: 'in_discussion', assigneeId: null, unassignRequested: true }),
    ).toEqual({ field: 'assignedToId', message: UNASSIGN_NOT_ALLOWED_MESSAGE });
    expect(UNASSIGN_NOT_ALLOWED_MESSAGE).toBe('Only a lead in New can be unassigned');
    expect(ASSIGNEE_REQUIRED_PREFIX).toBe('Assign this lead before moving it to');
  });

  it('passes every status when there is an assignee', () => {
    for (const status of LEAD_STATUSES) {
      expect(
        checkLeadAssignee({ status, assigneeId: 'user-1', unassignRequested: false }),
      ).toBeNull();
    }
  });
});
