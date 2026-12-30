import type { Prisma } from '../../generated/prisma/client.js';
import { formatYearlyNumber, pakistanYear } from './yearly-number.logic.js';

type Tx = Prisma.TransactionClient;

/**
 * The next number of the Pakistan year (M9-02 AC-5), as quotations have. Call
 * these inside the transaction that saves the item: the upsert is one
 * statement, so two saves queue on the year's row, and a failed save rolls the
 * number back.
 */
function step(at: Date) {
  const year = pakistanYear(at);
  return {
    where: { year },
    create: { year, lastSerial: 1 },
    update: { lastSerial: { increment: 1 } },
    select: { year: true, lastSerial: true },
  } as const;
}

export async function nextTripRunNumber(tx: Tx): Promise<string> {
  const { year, lastSerial } = await tx.tripRunNumberCounter.upsert(step(new Date()));
  return formatYearlyNumber('TR', year, lastSerial);
}

export async function nextBookingRequestNumber(tx: Tx): Promise<string> {
  const { year, lastSerial } = await tx.bookingRequestNumberCounter.upsert(step(new Date()));
  return formatYearlyNumber('BR', year, lastSerial);
}

export async function nextExpenseNumber(tx: Tx): Promise<string> {
  const { year, lastSerial } = await tx.expenseNumberCounter.upsert(step(new Date()));
  return formatYearlyNumber('EX', year, lastSerial);
}
