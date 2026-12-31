import { ApiProperty } from '@nestjs/swagger';
import {
  LeadItemKind,
  LeadNoteKind,
  LeadRequestType,
  LeadSource,
  LeadStatus,
  PreferredContact,
  TripCategory,
} from '../../generated/prisma/client.js';
import { LeadDestinationRefDto, LeadPersonRefDto, LeadTripRefDto } from './lead-response.dto.js';

export class LeadDepartureRefDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: '2026-12-04' })
  startDate!: string;
}

export class LeadAccountRefDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Ayesha Khan' })
  name!: string;

  @ApiProperty({ example: 'ayesha@example.com' })
  email!: string;
}

export class LeadHotelRefDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Pine Park Shogran' })
  name!: string;

  @ApiProperty({ example: 'pine-park-shogran' })
  slug!: string;
}

export class LeadRoomTypeRefDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Deluxe Double' })
  name!: string;
}

export class LeadVehicleRefDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Toyota Hiace' })
  name!: string;

  @ApiProperty({ example: 'toyota-hiace' })
  slug!: string;
}

export class LeadItemDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: LeadItemKind, example: LeadItemKind.hotel })
  kind!: LeadItemKind;

  @ApiProperty({ type: LeadHotelRefDto, nullable: true })
  hotel!: LeadHotelRefDto | null;

  @ApiProperty({ type: LeadRoomTypeRefDto, nullable: true })
  roomType!: LeadRoomTypeRefDto | null;

  @ApiProperty({ type: Number, nullable: true, example: 2 })
  rooms!: number | null;

  @ApiProperty({ type: LeadVehicleRefDto, nullable: true })
  vehicle!: LeadVehicleRefDto | null;

  @ApiProperty({ type: Number, nullable: true, example: 1 })
  vehicles!: number | null;
}

export class LeadNoteDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Called the customer.' })
  text!: string;

  @ApiProperty({
    enum: LeadNoteKind,
    example: LeadNoteKind.staff,
    description:
      '`history` for notes the API writes (status, assignee, duplicates), `staff` for typed notes',
  })
  kind!: LeadNoteKind;

  @ApiProperty({ type: LeadPersonRefDto, nullable: true, description: 'Null for a system note' })
  author!: LeadPersonRefDto | null;

  @ApiProperty({ example: '2026-11-12T10:00:00.000Z' })
  createdAt!: string;
}

export class LeadDetailResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({
    example: 'TV 2611.58',
    description: 'TV + Pakistan year and month received + serial',
  })
  leadNumber!: string;

  @ApiProperty({ example: 'Ayesha Khan' })
  name!: string;

  @ApiProperty({ example: '+923001234567' })
  phone!: string;

  @ApiProperty({ enum: PreferredContact, example: PreferredContact.whatsapp })
  preferredContact!: PreferredContact;

  @ApiProperty({ type: String, nullable: true, example: 'ayesha@example.com' })
  email!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'Lahore' })
  city!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'Entrepreneur' })
  profession!: string | null;

  @ApiProperty({ enum: LeadRequestType, example: LeadRequestType.trip })
  requestType!: LeadRequestType;

  @ApiProperty({ enum: LeadSource, example: LeadSource.website })
  source!: LeadSource;

  @ApiProperty({ enum: LeadStatus, example: LeadStatus.in_discussion })
  status!: LeadStatus;

  @ApiProperty({ enum: TripCategory, nullable: true, example: TripCategory.families })
  category!: TripCategory | null;

  @ApiProperty({ type: LeadTripRefDto, nullable: true })
  trip!: LeadTripRefDto | null;

  @ApiProperty({ type: LeadDepartureRefDto, nullable: true })
  departure!: LeadDepartureRefDto | null;

  @ApiProperty({ type: LeadDestinationRefDto, nullable: true })
  destination!: LeadDestinationRefDto | null;

  @ApiProperty({ type: String, nullable: true, example: 'Naran and Kaghan' })
  destinationText!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'Lahore' })
  startCity!: string | null;

  @ApiProperty({ type: String, nullable: true, example: '2026-12-04' })
  travelStartDate!: string | null;

  @ApiProperty({ type: String, nullable: true, example: '2026-12-08' })
  travelEndDate!: string | null;

  @ApiProperty({ type: Number, nullable: true, example: 5 })
  days!: number | null;

  @ApiProperty({ example: 2 })
  adults!: number;

  @ApiProperty({ example: 1 })
  children!: number;

  @ApiProperty({
    type: String,
    nullable: true,
    description: "The visitor's own message from the form",
    example: 'We need a vegetarian meal option.',
  })
  message!: string | null;

  @ApiProperty({ type: [LeadItemDto] })
  items!: LeadItemDto[];

  @ApiProperty({ type: LeadAccountRefDto, nullable: true })
  account!: LeadAccountRefDto | null;

  @ApiProperty({ type: LeadPersonRefDto, nullable: true })
  assignedTo!: LeadPersonRefDto | null;

  @ApiProperty({ type: [LeadNoteDto], description: 'Oldest first' })
  notes!: LeadNoteDto[];

  @ApiProperty({ example: '2026-11-12T09:30:00.000Z' })
  createdAt!: string;

  @ApiProperty({ example: '2026-11-12T10:05:00.000Z' })
  updatedAt!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    example: null,
    description: 'Set when the lead was archived (only in the archive answer)',
  })
  archivedAt!: string | null;
}
