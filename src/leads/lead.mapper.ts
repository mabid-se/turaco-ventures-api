import type {
  LeadItemKind,
  LeadNoteKind,
  LeadRequestType,
  LeadSource,
  LeadStatus,
  PreferredContact,
  Prisma,
  TripCategory,
} from '../generated/prisma/client.js';
import type { LeadNoteResponseDto } from './dto/create-lead-note.dto.js';
import type {
  LeadDetailResponseDto,
  LeadItemDto,
  LeadNoteDto,
} from './dto/lead-detail-response.dto.js';
import type { LeadListItemDto } from './dto/lead-response.dto.js';

/**
 * Prisma rows to response DTOs. Prisma models never leave the service, and the
 * mapping lives here so the service stays inside its 300-line limit.
 */

/** A person (assignee, note author): name and photo, so the web shows the photo or initials. */
export const PERSON_SELECT = { select: { id: true, name: true, image: true } } as const;

/** A room type on a lead item. */
const NAME_SELECT = { select: { id: true, name: true } } as const;

/** A hotel or vehicle on a lead item. */
const LINK_SELECT = { select: { id: true, name: true, slug: true } } as const;

export const LIST_SELECT = {
  id: true,
  leadNumber: true,
  name: true,
  phone: true,
  preferredContact: true,
  requestType: true,
  source: true,
  status: true,
  city: true,
  destinationText: true,
  travelStartDate: true,
  travelEndDate: true,
  adults: true,
  children: true,
  createdAt: true,
  trip: { select: { id: true, title: true, slug: true } },
  destination: { select: { id: true, name: true, slug: true } },
  assignedTo: PERSON_SELECT,
} satisfies Prisma.LeadSelect;

export const DETAIL_SELECT = {
  ...LIST_SELECT,
  email: true,
  profession: true,
  category: true,
  startCity: true,
  days: true,
  notes: true,
  updatedAt: true,
  deletedAt: true,
  departure: { select: { id: true, startDate: true } },
  user: { select: { id: true, name: true, email: true } },
  items: {
    where: { deletedAt: null },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      kind: true,
      rooms: true,
      vehicles: true,
      hotel: LINK_SELECT,
      roomType: NAME_SELECT,
      vehicle: LINK_SELECT,
    },
  },
  leadNotes: {
    where: { deletedAt: null },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { id: true, text: true, kind: true, createdAt: true, author: PERSON_SELECT },
  },
} satisfies Prisma.LeadSelect;

type NamedRef = { id: string; name: string };
type PersonRef = { id: string; name: string; image: string | null };
type TripRef = { id: string; title: string; slug: string };
type LinkRef = { id: string; name: string; slug: string };

/** A date-only column comes back as UTC midnight; the API sends `YYYY-MM-DD`. */
export function toDateOnly(value: Date | null): string | null {
  return value === null ? null : value.toISOString().slice(0, 10);
}

export type LeadListRow = {
  id: string;
  leadNumber: string;
  name: string;
  phone: string;
  preferredContact: PreferredContact;
  requestType: LeadRequestType;
  source: LeadSource;
  status: LeadStatus;
  city: string | null;
  destinationText: string | null;
  travelStartDate: Date | null;
  travelEndDate: Date | null;
  adults: number;
  children: number;
  createdAt: Date;
  trip: TripRef | null;
  destination: LinkRef | null;
  assignedTo: PersonRef | null;
};

export function toLeadListItem(row: LeadListRow): LeadListItemDto {
  return {
    id: row.id,
    leadNumber: row.leadNumber,
    name: row.name,
    phone: row.phone,
    preferredContact: row.preferredContact,
    requestType: row.requestType,
    source: row.source,
    status: row.status,
    city: row.city,
    trip: row.trip,
    destination: row.destination,
    destinationText: row.destinationText,
    travelStartDate: toDateOnly(row.travelStartDate),
    travelEndDate: toDateOnly(row.travelEndDate),
    adults: row.adults,
    children: row.children,
    assignedTo: row.assignedTo,
    createdAt: row.createdAt.toISOString(),
  };
}

export type LeadNoteRow = {
  id: string;
  text: string;
  kind: LeadNoteKind;
  createdAt: Date;
  author: PersonRef | null;
};

export function toLeadNote(row: LeadNoteRow): LeadNoteDto {
  return {
    id: row.id,
    text: row.text,
    kind: row.kind,
    author: row.author,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toCreatedLeadNote(row: LeadNoteRow & { author: PersonRef }): LeadNoteResponseDto {
  return {
    id: row.id,
    text: row.text,
    kind: row.kind,
    author: row.author,
    createdAt: row.createdAt.toISOString(),
  };
}

export type LeadItemRow = {
  id: string;
  kind: LeadItemKind;
  rooms: number | null;
  vehicles: number | null;
  hotel: LinkRef | null;
  roomType: NamedRef | null;
  vehicle: LinkRef | null;
};

function toLeadItem(row: LeadItemRow): LeadItemDto {
  return {
    id: row.id,
    kind: row.kind,
    hotel: row.hotel,
    roomType: row.roomType,
    rooms: row.rooms,
    vehicle: row.vehicle,
    vehicles: row.vehicles,
  };
}

export type LeadDetailRow = LeadListRow & {
  email: string | null;
  profession: string | null;
  category: TripCategory | null;
  startCity: string | null;
  days: number | null;
  notes: string | null;
  updatedAt: Date;
  deletedAt: Date | null;
  departure: { id: string; startDate: Date } | null;
  user: { id: string; name: string; email: string } | null;
  items: LeadItemRow[];
  leadNotes: LeadNoteRow[];
};

export function toLeadDetail(row: LeadDetailRow): LeadDetailResponseDto {
  return {
    id: row.id,
    leadNumber: row.leadNumber,
    name: row.name,
    phone: row.phone,
    preferredContact: row.preferredContact,
    email: row.email,
    city: row.city,
    profession: row.profession,
    requestType: row.requestType,
    source: row.source,
    status: row.status,
    category: row.category,
    trip: row.trip,
    departure:
      row.departure === null
        ? null
        : { id: row.departure.id, startDate: row.departure.startDate.toISOString().slice(0, 10) },
    destination: row.destination,
    destinationText: row.destinationText,
    startCity: row.startCity,
    travelStartDate: toDateOnly(row.travelStartDate),
    travelEndDate: toDateOnly(row.travelEndDate),
    days: row.days,
    adults: row.adults,
    children: row.children,
    message: row.notes,
    items: row.items.map(toLeadItem),
    account: row.user,
    assignedTo: row.assignedTo,
    notes: row.leadNotes.map(toLeadNote),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    archivedAt: row.deletedAt === null ? null : row.deletedAt.toISOString(),
  };
}
