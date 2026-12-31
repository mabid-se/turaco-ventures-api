/**
 * Counting helpers shared by the insights (M4-08). Pure: rows in, numbers out.
 */

export type InsightQuotation = { status: string; sentAt: Date | null };

export type InsightLead = {
  createdAt: Date;
  status: string;
  source: string;
  city: string | null;
  tripId: string | null;
  tripSlug: string | null;
  tripTitle: string | null;
  assignedToId: string | null;
  quotations: InsightQuotation[];
};

export type LeadCounts = { handled: number; confirmed: number; successRate: number | null };

export type TeamCounts = LeadCounts & { quotationsSent: number; quotationsAccepted: number };

/** Confirmed out of handled, as a whole percent (Q1 A); `null` when nothing was handled. */
export function successRate(confirmed: number, handled: number): number | null {
  return handled === 0 ? null : Math.round((confirmed * 100) / handled);
}

export function countLeads(leads: InsightLead[]): LeadCounts {
  const handled = leads.length;
  const confirmed = leads.filter((lead) => lead.status === 'confirmed').length;
  return { handled, confirmed, successRate: successRate(confirmed, handled) };
}

/** A quotation counts as sent once it has a sent time; drafts never have one. */
export function countTeam(leads: InsightLead[]): TeamCounts {
  const quotations = leads.flatMap((lead) => lead.quotations);
  return {
    ...countLeads(leads),
    quotationsSent: quotations.filter((quotation) => quotation.sentAt !== null).length,
    quotationsAccepted: quotations.filter((quotation) => quotation.status === 'accepted').length,
  };
}

export function groupBy(leads: InsightLead[], key: (lead: InsightLead) => string) {
  const groups = new Map<string, InsightLead[]>();
  for (const lead of leads) {
    const name = key(lead);
    groups.set(name, [...(groups.get(name) ?? []), lead]);
  }
  return groups;
}

/** A null label sorts after every name. */
export function compareLabels(left: string | null, right: string | null): number {
  if (left === right) {
    return 0;
  }
  if (left === null) {
    return 1;
  }
  if (right === null) {
    return -1;
  }
  return left.localeCompare(right);
}

/** The most confirmed item; ties go to the first label in order. `null` when none confirmed. */
export function pickTop<T extends { confirmed: number }>(
  items: T[],
  label: (item: T) => string | null,
): T | null {
  let best: T | null = null;
  for (const item of items) {
    if (item.confirmed === 0) {
      continue;
    }
    const better =
      best === null ||
      item.confirmed > best.confirmed ||
      (item.confirmed === best.confirmed && compareLabels(label(item), label(best)) < 0);
    if (better) {
      best = item;
    }
  }
  return best;
}
