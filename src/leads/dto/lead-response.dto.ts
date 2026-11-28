import { ApiProperty } from '@nestjs/swagger';
import {
  LeadRequestType,
  LeadSource,
  LeadStatus,
  PreferredContact,
} from '../../generated/prisma/client.js';
import { PaginationMetaDto } from '../../public/destinations/dto/public-destination-response.dto.js';

export class LeadTripRefDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Naran Kaghan 5 Days' })
  title!: string;

  @ApiProperty({ example: 'naran-kaghan-5-days' })
  slug!: string;
}

export class LeadDestinationRefDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Naran' })
  name!: string;

  @ApiProperty({ example: 'naran' })
  slug!: string;
}

export class LeadPersonRefDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Bilal (Sales)' })
  name!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    example: null,
    description: 'Photo URL (Google or Facebook picture); the web shows initials when null',
  })
  image!: string | null;
}

export class LeadListItemDto {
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

  @ApiProperty({ enum: LeadRequestType, example: LeadRequestType.trip })
  requestType!: LeadRequestType;

  @ApiProperty({ enum: LeadSource, example: LeadSource.website })
  source!: LeadSource;

  @ApiProperty({ enum: LeadStatus, example: LeadStatus.new })
  status!: LeadStatus;

  @ApiProperty({ type: String, nullable: true, example: 'Lahore' })
  city!: string | null;

  @ApiProperty({ type: LeadTripRefDto, nullable: true })
  trip!: LeadTripRefDto | null;

  @ApiProperty({ type: LeadDestinationRefDto, nullable: true })
  destination!: LeadDestinationRefDto | null;

  @ApiProperty({ type: String, nullable: true, example: 'Naran and Kaghan' })
  destinationText!: string | null;

  @ApiProperty({ type: String, nullable: true, example: '2026-12-04' })
  travelStartDate!: string | null;

  @ApiProperty({ type: String, nullable: true, example: '2026-12-08' })
  travelEndDate!: string | null;

  @ApiProperty({ example: 2 })
  adults!: number;

  @ApiProperty({ example: 1 })
  children!: number;

  @ApiProperty({ type: LeadPersonRefDto, nullable: true })
  assignedTo!: LeadPersonRefDto | null;

  @ApiProperty({ example: '2026-11-12T09:30:00.000Z' })
  createdAt!: string;
}

export class LeadListResponseDto {
  @ApiProperty({ type: [LeadListItemDto] })
  data!: LeadListItemDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}
