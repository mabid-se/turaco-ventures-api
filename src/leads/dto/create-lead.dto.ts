import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { LeadRequestType, PreferredContact } from '../../generated/prisma/client.js';
import {
  QuoteHotelItemDto,
  QuoteVehicleItemDto,
} from '../../public/leads/dto/create-quote-request.dto.js';
import { STAFF_LEAD_SOURCES, type StaffLeadSource } from '../manual-lead.logic.js';
import { LeadDetailsFieldsDto } from './lead-details-fields.dto.js';

export const COUNTRY_CODE_PATTERN = /^\+?\d{1,3}$/;
export const PHONE_NUMBER_PATTERN = /^[\d\s\-()]{6,20}$/;

/**
 * A lead staff add by hand (M4-01). Only name, phone, source and request type
 * are required (Q1 B); everything else is checked when given.
 */
export class CreateLeadDto extends LeadDetailsFieldsDto {
  @ApiProperty({ example: 'Hamza Ali' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: '+92' })
  @IsString()
  @Matches(COUNTRY_CODE_PATTERN, { message: 'must be a country code like +92' })
  countryCode!: string;

  @ApiProperty({ example: '0300 1112233' })
  @IsString()
  @Matches(PHONE_NUMBER_PATTERN, { message: 'must be a valid phone number' })
  phoneNumber!: string;

  @ApiProperty({ enum: STAFF_LEAD_SOURCES, example: 'call', description: 'Never `website` (Q3 A)' })
  @IsIn(STAFF_LEAD_SOURCES)
  source!: StaffLeadSource;

  @ApiProperty({ enum: LeadRequestType, example: LeadRequestType.trip })
  @IsEnum(LeadRequestType)
  requestType!: LeadRequestType;

  @ApiPropertyOptional({ enum: PreferredContact, example: PreferredContact.whatsapp })
  @IsOptional()
  @IsEnum(PreferredContact)
  preferredContact?: PreferredContact;

  @ApiPropertyOptional({ example: 2, minimum: 1, default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  adults?: number;

  @ApiPropertyOptional({ example: 0, minimum: 0, default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  children?: number;

  @ApiPropertyOptional({
    type: [QuoteHotelItemDto],
    description: 'Room type and rooms are optional',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => QuoteHotelItemDto)
  hotels?: QuoteHotelItemDto[];

  @ApiPropertyOptional({
    type: [QuoteVehicleItemDto],
    description: 'The vehicle count is optional',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => QuoteVehicleItemDto)
  vehicles?: QuoteVehicleItemDto[];

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Super admin and admin only; sales leads are always assigned to their creator',
  })
  @IsOptional()
  @IsUUID()
  assignedToId?: string | null;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'A UUID made once per form fill; a repeat returns the first lead',
  })
  @IsOptional()
  @IsUUID()
  submissionKey?: string;
}
