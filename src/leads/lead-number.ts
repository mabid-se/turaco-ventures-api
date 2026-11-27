import type { Prisma } from '../generated/prisma/client.js';
import { formatLeadNumber, leadNumberPeriod } from './lead-number.logic.js';

/**
 * Gives out the next lead number for the month the lead is received in (M2-13).
 * Call it inside the transaction that creates the lead.
 *
 * The upsert is one `INSERT ... ON CONFLICT DO UPDATE` statement, so two leads
 * saved at the same moment queue on the month's counter row and never get the
 * same serial. If the lead is not saved, the transaction rolls the counter back.
 */
export async function nextLeadNumber(
  tx: Prisma.TransactionClient,
  receivedAt: Date,
): Promise<string> {
  const period = leadNumberPeriod(receivedAt);
  const counter = await tx.leadNumberCounter.upsert({
    where: { period },
    create: { period, lastSerial: 1 },
    update: { lastSerial: { increment: 1 } },
    select: { lastSerial: true },
  });
  return formatLeadNumber(period, counter.lastSerial);
}
