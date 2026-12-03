/**
 * M5-06: which customer accounts match a lead, and whether a link may be made.
 * Pure: no Nest, no Prisma. Phones are already E.164 on both sides (the lead
 * form and the profile use the same `normalizePhone`), so they compare as is.
 */

export type MatchField = 'phone' | 'email';
export type LinkDecision = 'link' | 'unchanged' | 'conflict';

export const MAX_ACCOUNT_MATCHES = 10;
export const CUSTOMER_NOT_FOUND_MESSAGE = 'Customer not found';
export const LEAD_LINKED_ELSEWHERE_MESSAGE = 'This lead is already linked to another account';
export const ACCOUNT_DOES_NOT_MATCH_MESSAGE =
  "This account does not match the lead's phone or email";

type Contact = { phone: string | null; email: string | null };

/** The fields that match, phone first; emails ignore case. */
export function matchedOn(lead: Contact, user: Contact): MatchField[] {
  const fields: MatchField[] = [];
  if (lead.phone !== null && user.phone !== null && lead.phone === user.phone) {
    fields.push('phone');
  }
  if (
    lead.email !== null &&
    user.email !== null &&
    lead.email.trim().toLowerCase() === user.email.trim().toLowerCase()
  ) {
    fields.push('email');
  }
  return fields;
}

/** Best match first (more matching fields), then the newest account; at most 10. */
export function sortAccountMatches<T extends { matchedOn: MatchField[]; createdAt: Date }>(
  rows: readonly T[],
): T[] {
  return [...rows]
    .sort(
      (a, b) =>
        b.matchedOn.length - a.matchedOn.length || b.createdAt.getTime() - a.createdAt.getTime(),
    )
    .slice(0, MAX_ACCOUNT_MATCHES);
}

/** AC-5: linking again to the same account changes nothing; another account is refused. */
export function decideLeadLink(currentUserId: string | null, targetUserId: string): LinkDecision {
  if (currentUserId === null) {
    return 'link';
  }
  return currentUserId === targetUserId ? 'unchanged' : 'conflict';
}

export function linkedNoteText(customerName: string): string {
  return `Linked to customer account ${customerName}`;
}
