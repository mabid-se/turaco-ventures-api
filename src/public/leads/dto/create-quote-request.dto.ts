import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PreferredContact, TripCategory } from '../../../generated/prisma/client.js';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** A quote request is never `general`; that value belongs to contact messages. */
export const QUOTE_REQUEST_TYPES = ['trip', 'hotel', 'transport'] as const;
export type QuoteRequestTypeValue = (typeof QUOTE_REQUEST_TYPES)[number];

export class QuoteHotelItemDto {
  @ApiProperty({ example: '2f8b1d7e-6a1c-4f4d-9a55-3c8f2e1b7a10' })
  @IsUUID()
  hotelId: string;

  @ApiPropertyOptional({ example: '7b2e4c1a-3d5f-4a8b-9c6d-1e2f3a4b5c6d' })
  @IsOptional()
  @IsUUID()
  roomTypeId?: string;

  @ApiPropertyOptional({ example: 2, minimum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  rooms?: number;
}

export class QuoteVehicleItemDto {
  @ApiProperty({ example: '5c1a2b3d-4e5f-6a7b-8c9d-0e1f2a3b4c5d' })
  @IsUUID()
  vehicleId: string;

  @ApiPropertyOptional({ example: 1, minimum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  vehicles?: number;
}

/**
 * The website quote form. Extra fields are stripped by the global
 * `whitelist: true` pipe; every rule that depends on the request type is
 * checked again in `public-leads.logic.ts`.
 */
export class CreateQuoteRequestDto {
  @ApiProperty({ description: 'Cloudflare Turnstile token from the form.' })
  @IsString()
  @MinLength(1)
  @MaxLength(2048)
  turnstileToken: string;

  @ApiPropertyOptional({
    description: 'Honeypot field. Must stay empty; a filled value is rejected.',
    example: '',
  })
  @IsOptional()
  @IsString()
  @MaxLength(0, { message: 'must be empty' })
  website?: string;

  @ApiProperty({
    description: 'UUID made once per form fill, so retries return the first response.',
    example: '3f2a1b4c-5d6e-4f7a-8b9c-0d1e2f3a4b5c',
  })
  @IsUUID()
  submissionKey: string;

  @ApiProperty({ enum: QUOTE_REQUEST_TYPES, example: 'trip' })
  @IsOptional()
  @IsIn(QUOTE_REQUEST_TYPES)
  requestType?: QuoteRequestTypeValue;

  @ApiProperty({ example: 'Ayesha Khan' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @ApiProperty({ example: '+92' })
  @IsString()
  @Matches(/^\+?\d{1,3}$/, { message: 'must be a country code like +92' })
  countryCode: string;

  @ApiProperty({ example: '0300 1234567' })
  @IsString()
  @Matches(/^[\d\s\-()]{6,20}$/, { message: 'must be a valid phone number' })
  phoneNumber: string;

  @ApiProperty({ example: 2, minimum: 1 })
  @IsInt()
  @Min(1)
  adults: number;

  @ApiPropertyOptional({ example: 0, minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  children?: number;

  @ApiPropertyOptional({ example: 'ayesha@example.com' })
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  /** Required since M4-11: where the guest lives, so staff know how to reach them. */
  @ApiProperty({ example: 'Islamabad', minLength: 1, maxLength: 120 })
  @IsString()
  @Matches(/\S/, { message: 'must not be blank' })
  @MaxLength(120)
  city: string;

  /** Required since M4-11: WhatsApp or a phone call. */
  @ApiProperty({ enum: PreferredContact, example: PreferredContact.whatsapp })
  @IsEnum(PreferredContact)
  preferredContact: PreferredContact;

  @ApiPropertyOptional({ enum: TripCategory, example: TripCategory.families })
  @IsOptional()
  @IsEnum(TripCategory)
  category?: TripCategory;

  @ApiPropertyOptional({ example: 'Please arrange a family-friendly hotel.' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @ApiPropertyOptional({ example: '2f8b1d7e-6a1c-4f4d-9a55-3c8f2e1b7a10' })
  @IsOptional()
  @IsUUID()
  tripId?: string;

  @ApiPropertyOptional({ example: '7b2e4c1a-3d5f-4a8b-9c6d-1e2f3a4b5c6d' })
  @IsOptional()
  @IsUUID()
  departureId?: string;

  @ApiPropertyOptional({ example: '5c1a2b3d-4e5f-6a7b-8c9d-0e1f2a3b4c5d' })
  @IsOptional()
  @IsUUID()
  destinationId?: string;

  @ApiPropertyOptional({ example: 'Hunza Valley' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  destinationText?: string;

  @ApiPropertyOptional({ example: 'Islamabad' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  startCity?: string;

  @ApiPropertyOptional({ example: '2026-05-12' })
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'must be a date like 2026-05-12' })
  travelStartDate?: string;

  @ApiPropertyOptional({ example: '2026-05-17' })
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'must be a date like 2026-05-12' })
  travelEndDate?: string;

  @ApiPropertyOptional({ example: 5, minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  days?: number;

  @ApiPropertyOptional({
    type: 'integer',
    example: 2,
    minimum: 1,
    description:
      'Rooms for a hotel request that names no hotel ("Let us choose a hotel"). Send rooms inside hotels[] when a hotel is chosen.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  rooms?: number;

  @ApiPropertyOptional({ type: [QuoteHotelItemDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => QuoteHotelItemDto)
  hotels?: QuoteHotelItemDto[];

  @ApiPropertyOptional({ type: [QuoteVehicleItemDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => QuoteVehicleItemDto)
  vehicles?: QuoteVehicleItemDto[];
}
