import { hasPermission } from '../auth/permissions.js';
import type { Prisma, QuotationStatus, QuotationType } from '../generated/prisma/client.js';
import type { FilterMode } from '../leads/lead-list.logic.js';
import type { ListQuotationsQueryDto } from './dto/list-quotations-query.dto.js';
import { formatQuotationNumber, quotationNumberYear } from './quotations.logic.js';

/**
 * Database helpers for quotations: the caller's scope, the list filters and the
 * next number. Kept out of the service so it stays inside its size limit.
 */

type Actor = { id: string; role: string | null };
type Where = Prisma.QuotationWhereInput;

/**
 * Quotations follow their lead (decision 32): without `quotations:read:all`
 * (sales) only the quotations of leads assigned to the caller are visible.
 * An archived lead keeps its quotations (Q4 A), so the lead's `deletedAt` is
 * not checked here.
 */
export function quotationScopeWhere(actor: Actor): Where {
  return hasPermission(actor.role, 'quotations:read:all')
    ? {}
    : { lead: { assignedToId: actor.id } };
}

/**
 * The rows that show this status today (M4-04 AC-5, Q3 A): a `sent` row past
 * its `valid_until` shows as `expired`, so `sent` and `expired` look at the date.
 */
export function shownStatusWhere(status: QuotationStatus, today: string): Where {
  const day = new Date(`${today}T00:00:00.000Z`);
  if (status === 'sent') return { status: 'sent', validUntil: { gte: day } };
  if (status === 'expired') {
    return { OR: [{ status: 'expired' }, { status: 'sent', validUntil: { lt: day } }] };
  }
  return { status };
}

/** Sent and not expired: waiting for the customer's answer (Q5 A). */
export function openQuotationsWhere(actor: Actor, today: string): Where {
  return { deletedAt: null, ...quotationScopeWhere(actor), ...shownStatusWhere('sent', today) };
}

/** AC-6: the status filter matches the shown status, also in its exclude form. */
function statusTerm(
  values: QuotationStatus[] | undefined,
  mode: FilterMode | undefined,
  today: string,
): Where | null {
  if (values === undefined || values.length === 0) return null;
  const any: Where = { OR: values.map((status) => shownStatusWhere(status, today)) };
  return mode === 'exclude' ? { NOT: any } : any;
}

function typeTerm(values: QuotationType[] | undefined, mode: FilterMode | undefined): Where | null {
  if (values === undefined || values.length === 0) return null;
  return { type: mode === 'exclude' ? { notIn: values } : { in: values } };
}

function searchTerm(value: string | undefined): Where | null {
  const search = value?.trim();
  if (search === undefined || search.length === 0) return null;
  const contains = { contains: search, mode: 'insensitive' as const };
  return { OR: [{ number: contains }, { lead: { name: contains } }] };
}

/** Every filter combines with AND; archived quotations never appear. */
export function buildQuotationListWhere(
  query: ListQuotationsQueryDto,
  actor: Actor,
  today: string,
): Where {
  const candidates: Array<Where | null> = [
    quotationScopeWhere(actor),
    query.leadId === undefined ? null : { leadId: query.leadId },
    // M5-09: the same account check M5-05 makes before linking a quotation.
    query.customerId === undefined ? null : { userId: query.customerId },
    statusTerm(query.status, query.statusMode, today),
    typeTerm(query.type, query.typeMode),
    searchTerm(query.q),
  ];
  const filters = candidates.filter((candidate): candidate is Where => candidate !== null);
  return { deletedAt: null, AND: filters };
}

/**
 * The next `QT-YYYY-####` for the Pakistan year (Q1 A). Call it inside the
 * transaction that saves the quotation: the upsert is one statement, so two
 * saves queue on the year's row, and a failed save rolls the number back.
 */
export async function nextQuotationNumber(tx: Prisma.TransactionClient, at: Date): Promise<string> {
  const year = quotationNumberYear(at);
  const counter = await tx.quotationNumberCounter.upsert({
    where: { year },
    create: { year, lastSerial: 1 },
    update: { lastSerial: { increment: 1 } },
    select: { lastSerial: true },
  });
  return formatQuotationNumber(year, counter.lastSerial);
}

/**
 * M5-01: the quotations a customer may see: linked to their account, sent at
 * least once (never a draft) and not archived. Pass `id` for one of them.
 */
export function myQuotesWhere(customerId: string, id?: string): Prisma.QuotationWhereInput {
  return {
    ...(id === undefined ? {} : { id }),
    userId: customerId,
    deletedAt: null,
    status: { not: 'draft' },
  };
}
