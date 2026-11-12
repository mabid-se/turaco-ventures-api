import type {
  LeadItemKind,
  LeadRequestType,
  LeadSource,
  LeadStatus,
  PreferredContact,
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

type NamedRef = { id: string; name: string };
type TripRef = { id: string; title: string; slug: string };
type DestinationRef = { id: string; name: string; slug: string };

/** A date-only column comes back as UTC midnight; the API sends `YYYY-MM-DD`. */
export function toDateOnly(value: Date | null): string | null {
  return value === null ? null : value.toISOString().slice(0, 10);
}

export type LeadListRow = {
  id: string;
  name: string;
  phone: string;
  preferredContact: PreferredContact;
  requestType: LeadRequestType;
  source: LeadSource;
  status: LeadStatus;
  city: string | null;
  destinationText: string | null;
  travelStartDate: Date | null;
  adults: number;
  children: number;
  createdAt: Date;
  trip: TripRef | null;
  destination: DestinationRef | null;
  assignedTo: NamedRef | null;
};

export function toLeadListItem(row: LeadListRow): LeadListItemDto {
  return {
    id: row.id,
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
    adults: row.adults,
    children: row.children,
    assignedTo: row.assignedTo,
    createdAt: row.createdAt.toISOString(),
  };
}

export type LeadNoteRow = {
  id: string;
  text: string;
  createdAt: Date;
  author: NamedRef | null;
};

export function toLeadNote(row: LeadNoteRow): LeadNoteDto {
  return {
    id: row.id,
    text: row.text,
    author: row.author,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toCreatedLeadNote(row: LeadNoteRow & { author: NamedRef }): LeadNoteResponseDto {
  return {
    id: row.id,
    text: row.text,
    author: row.author,
    createdAt: row.createdAt.toISOString(),
  };
}

export type LeadItemRow = {
  id: string;
  kind: LeadItemKind;
  rooms: number | null;
  vehicles: number | null;
  hotel: NamedRef | null;
  roomType: NamedRef | null;
  vehicle: NamedRef | null;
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
  category: TripCategory | null;
  startCity: string | null;
  travelEndDate: Date | null;
  days: number | null;
  notes: string | null;
  updatedAt: Date;
  departure: { id: string; startDate: Date } | null;
  user: { id: string; name: string; email: string } | null;
  items: LeadItemRow[];
  leadNotes: LeadNoteRow[];
};

export function toLeadDetail(row: LeadDetailRow): LeadDetailResponseDto {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    preferredContact: row.preferredContact,
    email: row.email,
    city: row.city,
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
  };
}
