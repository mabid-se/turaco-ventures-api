import type { Prisma } from '../generated/prisma/client.js';
import type {
  QuotationDetailDto,
  QuotationItemDto,
  QuotationLineChoicesDto,
  QuotationListItemDto,
  QuotationPreviewDto,
} from './dto/quotation-response.dto.js';
import type { PricedLine, QuotationPrice } from './pricing.js';
import { quotationShareUrl } from './public-quote.logic.js';
import type { LineChoice } from './quotation-lines.js';
import { PLAN_SELECT, toPlanFields } from './quotation-plan.js';
import { pricedLineCount, shownStatus, type QuotationTotals } from './quotations.logic.js';

/**
 * Saved rows to response DTOs and line choices to saved rows. Prisma models
 * never leave the service; cost fields are added only for the owner (AC-9).
 */

export const ITEM_SELECT = {
  id: true,
  position: true,
  kind: true,
  description: true,
  quantity: true,
  unitPrice: true,
  lineTotal: true,
  unitCost: true,
  hasChoices: true,
  roomTypeId: true,
  rooms: true,
  nights: true,
  vehicleId: true,
  vehicles: true,
  days: true,
  tripId: true,
  departureId: true,
  adults: true,
  children: true,
  staffUnitPrice: true,
  childUnitPrice: true,
} satisfies Prisma.QuotationItemSelect;

export const LIST_SELECT = {
  id: true,
  number: true,
  type: true,
  status: true,
  total: true,
  validUntil: true,
  createdAt: true,
  lead: { select: { id: true, leadNumber: true, name: true } },
} satisfies Prisma.QuotationSelect;

export const DETAIL_SELECT = {
  ...LIST_SELECT,
  ...PLAN_SELECT,
  travelStartDate: true,
  subtotal: true,
  discount: true,
  costTotal: true,
  notes: true,
  sentAt: true,
  decidedAt: true,
  shareToken: true,
  updatedAt: true,
  lead: { select: { id: true, leadNumber: true, name: true, phone: true } },
  createdBy: { select: { id: true, name: true, image: true } },
  items: { orderBy: { position: 'asc' }, select: ITEM_SELECT },
} satisfies Prisma.QuotationSelect;

export type ItemRow = Prisma.QuotationItemGetPayload<{ select: typeof ITEM_SELECT }>;
type ListRow = Prisma.QuotationGetPayload<{ select: typeof LIST_SELECT }>;
type DetailRow = Prisma.QuotationGetPayload<{ select: typeof DETAIL_SELECT }>;
type ItemColumns = Omit<Prisma.QuotationItemCreateManyQuotationInput, 'position'>;

export function toDateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function fromDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function choiceColumns(choice: LineChoice): Partial<ItemColumns> {
  switch (choice.kind) {
    case 'hotel': {
      const { roomTypeId, rooms, nights, unitPrice } = choice;
      return { roomTypeId, rooms, nights, staffUnitPrice: unitPrice ?? null };
    }
    case 'vehicle': {
      const { vehicleId, vehicles, days, unitPrice } = choice;
      return { vehicleId, vehicles, days, staffUnitPrice: unitPrice ?? null };
    }
    case 'trip':
      return {
        tripId: choice.tripId,
        departureId: choice.departureId ?? null,
        adults: choice.adults,
        children: choice.children,
        staffUnitPrice: choice.unitPrice ?? null,
        childUnitPrice: choice.childUnitPrice ?? null,
      };
    case 'extra':
      return { staffUnitPrice: choice.unitPrice };
  }
}

function snapshotColumns(line: PricedLine): ItemColumns {
  const { kind, description, quantity, unitPrice, lineTotal, unitCost } = line;
  return { kind, description, quantity, unitPrice, lineTotal, unitCost };
}

/**
 * One row per priced line, in order. The first row of each sent line keeps its
 * choices; the children row of a split trip has none (`hasChoices` false).
 */
export function toItemRows(
  choices: readonly LineChoice[],
  lines: readonly PricedLine[],
): Prisma.QuotationItemCreateManyQuotationInput[] {
  const rows: Prisma.QuotationItemCreateManyQuotationInput[] = [];
  for (const choice of choices) {
    const count = pricedLineCount(choice);
    for (let part = 0; part < count; part += 1) {
      const line = lines[rows.length];
      const extra = part === 0 ? choiceColumns(choice) : { hasChoices: false };
      rows.push({ ...snapshotColumns(line), ...extra, position: rows.length });
    }
  }
  return rows;
}

/** Drops empty keys, so the choices look exactly like the line that was sent. */
function present(value: Record<string, unknown>): LineChoice {
  const entries = Object.entries(value).filter(([, field]) => field !== null);
  return Object.fromEntries(entries) as LineChoice;
}

/** The saved row as the sent line, or `null` for a row without choices. */
export function rowToChoice(row: ItemRow): LineChoice | null {
  if (!row.hasChoices) return null;
  const unitPrice = row.staffUnitPrice;
  switch (row.kind) {
    case 'hotel':
      return present({
        kind: 'hotel',
        roomTypeId: row.roomTypeId,
        rooms: row.rooms,
        nights: row.nights,
        unitPrice,
      });
    case 'vehicle':
      return present({
        kind: 'vehicle',
        vehicleId: row.vehicleId,
        vehicles: row.vehicles,
        days: row.days,
        unitPrice,
      });
    case 'trip': {
      const { tripId, departureId, adults, children, childUnitPrice } = row;
      return present({
        kind: 'trip',
        tripId,
        departureId,
        adults,
        children,
        unitPrice,
        childUnitPrice,
      });
    }
    case 'extra': {
      const { description, quantity } = row;
      return { kind: 'extra', description, quantity, unitPrice: unitPrice ?? row.unitPrice };
    }
  }
}

/** Saved lines as the choices they came from (rows without choices are skipped). */
export function savedChoices(rows: readonly ItemRow[]): LineChoice[] {
  return rows.map(rowToChoice).filter((choice): choice is LineChoice => choice !== null);
}

/** AC-7: a saved line for a duplicate, with a new id. */
export function copyRow(row: ItemRow): Prisma.QuotationItemCreateManyQuotationInput {
  const { id: _id, ...columns } = row;
  return columns;
}

function withCost<T extends object>(target: T, cost: object, canSeeCost: boolean): T {
  return canSeeCost ? { ...target, ...cost } : target;
}

function toItem(row: ItemRow, canSeeCost: boolean): QuotationItemDto {
  const item: QuotationItemDto = {
    id: row.id,
    position: row.position,
    kind: row.kind,
    description: row.description,
    quantity: row.quantity,
    unitPrice: row.unitPrice,
    lineTotal: row.lineTotal,
    choices: rowToChoice(row) as QuotationLineChoicesDto | null,
  };
  return withCost(item, { unitCost: row.unitCost }, canSeeCost);
}

function costFields(totals: Pick<QuotationTotals, 'total' | 'costTotal'>) {
  const margin = totals.costTotal === null ? null : totals.total - totals.costTotal;
  return { costTotal: totals.costTotal, margin };
}

/** `today` is the Pakistan date: it decides whether a sent quotation shows `expired`. */
export function toQuotationListItem(row: ListRow, today: string): QuotationListItemDto {
  const validUntil = toDateOnly(row.validUntil);
  return {
    id: row.id,
    number: row.number,
    lead: row.lead,
    type: row.type,
    status: shownStatus(row.status, validUntil, today),
    total: row.total,
    validUntil,
    createdAt: row.createdAt.toISOString(),
  };
}

/** `webUrl` builds the share link (M4-06); `null` until staff create one. */
export function toQuotationDetail(
  row: DetailRow,
  canSeeCost: boolean,
  today: string,
  webUrl: string,
): QuotationDetailDto {
  const detail: QuotationDetailDto = {
    ...toQuotationListItem(row, today),
    lead: row.lead,
    createdBy: row.createdBy,
    travelStartDate: row.travelStartDate === null ? null : toDateOnly(row.travelStartDate),
    subtotal: row.subtotal,
    discount: row.discount,
    notes: row.notes,
    ...toPlanFields(row),
    sentAt: row.sentAt?.toISOString() ?? null,
    decidedAt: row.decidedAt?.toISOString() ?? null,
    shareUrl: row.shareToken === null ? null : quotationShareUrl(webUrl, row.shareToken),
    items: row.items.map((item) => toItem(item, canSeeCost)),
    updatedAt: row.updatedAt.toISOString(),
  };
  return withCost(detail, costFields(row), canSeeCost);
}

export function toQuotationPreview(
  price: QuotationPrice,
  canSeeCost: boolean,
): QuotationPreviewDto {
  const items = price.lines.map((line) => {
    const { kind, description, quantity, unitPrice, lineTotal, unitCost } = line;
    return withCost(
      { kind, description, quantity, unitPrice, lineTotal },
      { unitCost },
      canSeeCost,
    );
  });
  const { subtotal, discount, total, costTotal, margin } = price;
  return withCost({ items, subtotal, discount, total }, { costTotal, margin }, canSeeCost);
}
