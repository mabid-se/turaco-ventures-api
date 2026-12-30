import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import type { LeadDetailResponseDto } from './dto/lead-detail-response.dto.js';
import type { LeadDetails } from './lead-details.logic.js';
import { DETAIL_SELECT, toDateOnly, toLeadDetail } from './lead.mapper.js';
import { ASSIGNEE_INELIGIBLE_MESSAGE, checkAssignee, type FieldIssue } from './leads.logic.js';

/**
 * Database helpers shared by the staff write services (create, edit, archive).
 * Each takes the transaction client, so the caller decides the transaction.
 */

type Client = Prisma.TransactionClient;
type ItemKind = 'hotel' | 'vehicle';

export function validationFailed(issues: FieldIssue[]): BadRequestException {
  return new BadRequestException({ message: 'Validation failed', errors: issues });
}

/** The person to assign: an active `sales`, `admin` or `super_admin` user, else `400`. */
export async function loadEligibleAssignee(
  tx: Client,
  userId: string,
): Promise<{ id: string; name: string }> {
  const candidate = await tx.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, role: true, isActive: true },
  });
  if (candidate === null || !checkAssignee(candidate)) {
    throw validationFailed([{ field: 'assignedToId', message: ASSIGNEE_INELIGIBLE_MESSAGE }]);
  }
  return { id: candidate.id, name: candidate.name };
}

/**
 * Notes the API writes are `history` notes (M2-13). Rows written together get
 * one millisecond each, so the timeline (oldest first) keeps their order.
 */
export function historyNoteRows(
  leadId: string,
  authorId: string,
  texts: string[],
  startAt: Date = new Date(),
): Prisma.LeadNoteCreateManyInput[] {
  return texts.map((text, index) => ({
    leadId,
    authorId,
    text,
    kind: 'history',
    createdAt: new Date(startAt.getTime() + index),
  }));
}

export async function readLeadDetail(tx: Client, id: string): Promise<LeadDetailResponseDto> {
  const row = await tx.lead.findFirstOrThrow({ where: { id }, select: DETAIL_SELECT });
  return toLeadDetail(row);
}

function toDateOrNull(value: string | null): Date | null {
  return value === null ? null : new Date(`${value}T00:00:00.000Z`);
}

/** The `lead` columns that hold its details. */
export function toLeadColumns(details: LeadDetails) {
  return {
    name: details.name,
    phone: details.phone,
    preferredContact: details.preferredContact,
    email: details.email,
    city: details.city,
    profession: details.profession,
    requestType: details.requestType,
    source: details.source,
    tripId: details.tripId,
    departureId: details.departureId,
    destinationId: details.destinationId,
    destinationText: details.destinationText,
    startCity: details.startCity,
    travelStartDate: toDateOrNull(details.travelStartDate),
    travelEndDate: toDateOrNull(details.travelEndDate),
    days: details.days,
    adults: details.adults,
    children: details.children,
    category: details.category,
    notes: details.notes,
  } satisfies Prisma.LeadUncheckedUpdateInput;
}

/** Item rows for the chosen kinds, one millisecond apart so they keep the sent order. */
export function toLeadItemRows(
  leadId: string,
  details: LeadDetails,
  kinds: readonly ItemKind[],
  startAt: Date = new Date(),
): Prisma.LeadItemCreateManyInput[] {
  const rows: Prisma.LeadItemCreateManyInput[] = [];
  if (kinds.includes('hotel')) {
    for (const hotel of details.hotels) {
      rows.push({ leadId, kind: 'hotel', ...hotel });
    }
    if (details.rooms !== null) {
      rows.push({ leadId, kind: 'hotel', hotelId: null, roomTypeId: null, rooms: details.rooms });
    }
  }
  if (kinds.includes('vehicle')) {
    for (const vehicle of details.vehicles) {
      rows.push({ leadId, kind: 'vehicle', ...vehicle });
    }
  }
  return rows.map((row, index) => ({ ...row, createdAt: new Date(startAt.getTime() + index) }));
}

/** Soft-deletes the items of the given kinds and writes the new list. */
export async function replaceLeadItems(
  tx: Client,
  leadId: string,
  details: LeadDetails,
  kinds: readonly ItemKind[],
): Promise<void> {
  if (kinds.length === 0) {
    return;
  }
  const now = new Date();
  await tx.leadItem.updateMany({
    where: { leadId, kind: { in: [...kinds] }, deletedAt: null },
    data: { deletedAt: now },
  });
  const rows = toLeadItemRows(leadId, details, kinds, now);
  if (rows.length > 0) {
    await tx.leadItem.createMany({ data: rows });
  }
}

export const DETAILS_STATE_SELECT = {
  name: true,
  phone: true,
  preferredContact: true,
  email: true,
  city: true,
  profession: true,
  requestType: true,
  source: true,
  tripId: true,
  departureId: true,
  destinationId: true,
  destinationText: true,
  startCity: true,
  travelStartDate: true,
  travelEndDate: true,
  days: true,
  adults: true,
  children: true,
  category: true,
  notes: true,
  items: {
    where: { deletedAt: null },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: {
      kind: true,
      hotelId: true,
      roomTypeId: true,
      rooms: true,
      vehicleId: true,
      vehicles: true,
    },
  },
} satisfies Prisma.LeadSelect;

type DetailsStateRow = Prisma.LeadGetPayload<{ select: typeof DETAILS_STATE_SELECT }>;

/** The saved lead as `LeadDetails`, so an edit can be merged and compared. */
export function toLeadDetailsState(row: DetailsStateRow): LeadDetails {
  const { items, travelStartDate, travelEndDate, ...columns } = row;
  const roomsLine = items.find((item) => item.kind === 'hotel' && item.hotelId === null);
  return {
    ...columns,
    travelStartDate: toDateOnly(travelStartDate),
    travelEndDate: toDateOnly(travelEndDate),
    rooms: roomsLine?.rooms ?? null,
    hotels: items
      .filter((item) => item.kind === 'hotel' && item.hotelId !== null)
      .map((item) => ({
        hotelId: item.hotelId as string,
        roomTypeId: item.roomTypeId,
        rooms: item.rooms,
      })),
    vehicles: items
      .filter((item) => item.kind === 'vehicle' && item.vehicleId !== null)
      .map((item) => ({ vehicleId: item.vehicleId as string, vehicles: item.vehicles })),
  };
}
