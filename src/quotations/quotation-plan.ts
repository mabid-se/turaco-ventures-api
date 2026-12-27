import type { Prisma } from '../generated/prisma/client.js';
import type { QuotationDayInputDto, QuotationPlanInputDto } from './dto/quotation-plan.dto.js';
import {
  planChange,
  startsNightBefore,
  type NumberedDay,
  type PlanDay,
  type PlanInclusion,
} from './quotation-plan.logic.js';

/**
 * M9-10: reads and writes a quotation's plan. The rules are in
 * `quotation-plan.logic.ts`; the callers own the transaction.
 */

export const PLAN_SELECT = {
  title: true,
  departureCity: true,
  adults: true,
  children: true,
  days: {
    orderBy: { dayNumber: 'asc' },
    select: {
      dayNumber: true,
      title: true,
      details: true,
      meals: true,
      overnightPlace: true,
      travelTime: true,
    },
  },
  inclusions: { orderBy: { sortOrder: 'asc' }, select: { kind: true, text: true } },
} satisfies Prisma.QuotationSelect;

export type PlanRow = {
  title: string | null;
  departureCity: string | null;
  adults: number | null;
  children: number | null;
  days: NumberedDay[];
  inclusions: PlanInclusion[];
};

function toPlanDay(input: QuotationDayInputDto): PlanDay {
  return {
    title: input.title,
    details: input.details ?? '',
    meals: input.meals ?? [],
    overnightPlace: input.overnightPlace ?? null,
    travelTime: input.travelTime ?? null,
  };
}

function numbered(lines: readonly PlanInclusion[]) {
  return lines.map(({ kind, text }, sortOrder) => ({ kind, text, sortOrder }));
}

/** The single-value fields; one left out stays as it is. */
export function planColumns(input: QuotationPlanInputDto) {
  const { title, departureCity, adults, children } = input;
  return { title, departureCity, adults, children };
}

/** The plan of a new quotation, saved by the same `create`. */
export function newPlanData(input: QuotationPlanInputDto) {
  const { startsNightBefore: fromZero } = input;
  const days = planChange([], { days: input.days?.map(toPlanDay), startsNightBefore: fromZero });
  return {
    ...planColumns(input),
    days: { createMany: { data: days ?? [] } },
    inclusions: { createMany: { data: numbered(input.inclusions ?? []) } },
  };
}

/** AC-3: the same plan for a duplicate. */
export function copiedPlanData(plan: PlanRow) {
  return {
    ...planColumns(plan),
    days: { createMany: { data: plan.days } },
    inclusions: { createMany: { data: numbered(plan.inclusions) } },
  };
}

/** Replaces the lists that were sent. Call it after the quotation row is updated (locked). */
export async function replacePlanLists(
  tx: Prisma.TransactionClient,
  quotationId: string,
  saved: readonly NumberedDay[],
  input: QuotationPlanInputDto,
): Promise<void> {
  const { startsNightBefore: fromZero, inclusions } = input;
  const days = planChange(saved, { days: input.days?.map(toPlanDay), startsNightBefore: fromZero });
  if (days !== null) {
    await tx.quotationDay.deleteMany({ where: { quotationId } });
    await tx.quotationDay.createMany({ data: days.map((day) => ({ ...day, quotationId })) });
  }
  if (inclusions !== undefined) {
    await tx.quotationInclusion.deleteMany({ where: { quotationId } });
    await tx.quotationInclusion.createMany({
      data: numbered(inclusions).map((line) => ({ ...line, quotationId })),
    });
  }
}

/** The plan as staff read it back, in the shape they send. */
export function toPlanFields(row: PlanRow) {
  return {
    title: row.title,
    departureCity: row.departureCity,
    adults: row.adults,
    children: row.children,
    startsNightBefore: startsNightBefore(row.days),
    days: row.days.map(({ dayNumber: _dayNumber, ...day }) => day),
    inclusions: row.inclusions.map(({ kind, text }) => ({ kind, text })),
  };
}
