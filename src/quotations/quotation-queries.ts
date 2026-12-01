import { hasPermission } from '../auth/permissions.js';
import type { Prisma } from '../generated/prisma/client.js';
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

function valuesTerm<F extends 'status' | 'type' | 'level'>(
  field: F,
  values: string[] | undefined,
  mode: FilterMode | undefined,
): Where | null {
  if (values === undefined || values.length === 0) return null;
  const filter = mode === 'exclude' ? { notIn: values } : { in: values };
  return { [field]: filter } as Where;
}

function searchTerm(value: string | undefined): Where | null {
  const search = value?.trim();
  if (search === undefined || search.length === 0) return null;
  const contains = { contains: search, mode: 'insensitive' as const };
  return { OR: [{ number: contains }, { lead: { name: contains } }] };
}

/** Every filter combines with AND; archived quotations never appear. */
export function buildQuotationListWhere(query: ListQuotationsQueryDto, actor: Actor): Where {
  const candidates: Array<Where | null> = [
    quotationScopeWhere(actor),
    query.leadId === undefined ? null : { leadId: query.leadId },
    valuesTerm('status', query.status, query.statusMode),
    valuesTerm('type', query.type, query.typeMode),
    valuesTerm('level', query.level, query.levelMode),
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
