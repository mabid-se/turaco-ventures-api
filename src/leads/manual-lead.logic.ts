import { validateLeadDates } from '../public/leads/public-leads.logic.js';
import type { LeadDetails, LeadSourceValue } from './lead-details.logic.js';

/**
 * Pure rules for leads that staff add or edit (M4-01). Staff fill in only what
 * they know (Q1 B), so these rules check combinations, never missing details.
 */

export type FieldIssue = { field: string; message: string };

/** `website` is never chosen by staff (Q3 A). */
export const STAFF_LEAD_SOURCES = ['whatsapp', 'call', 'walk_in', 'facebook', 'instagram'] as const;
export type StaffLeadSource = (typeof STAFF_LEAD_SOURCES)[number];

export const WEBSITE_SOURCE_MESSAGE = 'A website lead keeps its source';

/** Any date is on or after this, so the past-date rule never fires. */
const NO_PAST_CHECK = '0000-01-01';

export type LeadDetailsCheckOptions = {
  /** Today on the Pakistan calendar, `YYYY-MM-DD`. */
  today: string;
  /** False for an edit that did not send dates, so an old trip can still be edited. */
  checkPastStart: boolean;
};

function checkRooms(details: LeadDetails): FieldIssue[] {
  if (details.rooms === null) {
    return [];
  }
  if (details.requestType !== 'hotel') {
    return [{ field: 'rooms', message: 'Rooms are only for a hotel request' }];
  }
  if (details.hotels.length > 0) {
    return [{ field: 'rooms', message: 'Send the rooms with each chosen hotel' }];
  }
  return [];
}

function checkItemCombinations(details: LeadDetails): FieldIssue[] {
  const issues: FieldIssue[] = [];
  if (details.departureId !== null && details.tripId === null) {
    issues.push({ field: 'departureId', message: 'A departure needs a trip' });
  }
  issues.push(...checkRooms(details));
  if (details.hotels.length > 0 && details.requestType === 'transport') {
    issues.push({ field: 'hotels', message: 'Hotels are not part of a transport request' });
  }
  if (details.vehicles.length > 0 && details.requestType === 'hotel') {
    issues.push({ field: 'vehicles', message: 'Vehicles are not part of a hotel request' });
  }
  return issues;
}

/** Dates and request-type combinations, with the website's messages (AC-6). */
export function checkLeadDetails(
  details: LeadDetails,
  options: LeadDetailsCheckOptions,
): FieldIssue[] {
  const dates = validateLeadDates({
    requestType: details.requestType,
    travelStartDate: details.travelStartDate,
    travelEndDate: details.travelEndDate,
    today: options.checkPastStart ? options.today : NO_PAST_CHECK,
  });
  const issues: FieldIssue[] = dates.ok ? [] : [{ field: dates.field, message: dates.message }];
  return [...issues, ...checkItemCombinations(details)];
}

/** A website lead stays `website`; the DTO already refuses `website` for any other lead. */
export function checkSourceChange(
  current: LeadSourceValue,
  next: LeadSourceValue,
): FieldIssue | null {
  if (current === 'website' && next !== 'website') {
    return { field: 'source', message: WEBSITE_SOURCE_MESSAGE };
  }
  return null;
}

const SOURCE_LABELS: Record<LeadSourceValue, string> = {
  website: 'Website',
  whatsapp: 'WhatsApp',
  call: 'Call',
  walk_in: 'Walk-in',
  facebook: 'Facebook',
  instagram: 'Instagram',
};

export function sourceLabel(source: LeadSourceValue): string {
  return SOURCE_LABELS[source];
}

/** The history notes a new manual lead starts with (AC-9). */
export function creationNoteTexts(input: {
  creatorName: string;
  source: LeadSourceValue;
  assigneeName: string | null;
}): string[] {
  const added = `Lead added by ${input.creatorName} from ${sourceLabel(input.source)}`;
  return input.assigneeName === null ? [added] : [added, `Assigned to ${input.assigneeName}`];
}

/** One note per edit, naming the changed fields and never their values (AC-11). */
export function detailsChangedNoteText(labels: string[]): string {
  return `Details changed: ${labels.join(', ')}`;
}
