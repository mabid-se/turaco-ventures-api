import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { TripCategory } from '../../generated/prisma/client.js';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DATE_MESSAGE = 'must be a date like 2026-05-12';

/**
 * The optional lead details shared by create and edit (M4-01). Each one may be
 * left out; in an edit, `null` clears it. Same limits as the website form.
 */
export class LeadDetailsFieldsDto {
  @ApiPropertyOptional({ type: String, nullable: true, example: 'ayesha@example.com' })
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'Lahore' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  city?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 80,
    example: 'Entrepreneur',
    description: 'Printed on receipts; fill it in only if the customer agrees',
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  profession?: string | null;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  tripId?: string | null;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  departureId?: string | null;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  destinationId?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'Hunza Valley' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  destinationText?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'Islamabad' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  startCity?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: '2026-05-12' })
  @IsOptional()
  @Matches(DATE_ONLY, { message: DATE_MESSAGE })
  travelStartDate?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: '2026-05-17' })
  @IsOptional()
  @Matches(DATE_ONLY, { message: DATE_MESSAGE })
  travelEndDate?: string | null;

  @ApiPropertyOptional({
    type: 'integer',
    nullable: true,
    example: 5,
    minimum: 0,
    description: 'Worked out from both travel dates when they are given',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  days?: number | null;

  @ApiPropertyOptional({ enum: TripCategory, nullable: true, example: TripCategory.families })
  @IsOptional()
  @IsEnum(TripCategory)
  category?: TripCategory | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: "The customer's own words (`message` in the lead detail)",
    example: 'Wants a quiet hotel.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;

  @ApiPropertyOptional({
    type: 'integer',
    nullable: true,
    example: 2,
    minimum: 1,
    description:
      'Rooms for a hotel request that names no hotel. Send rooms inside hotels[] when a hotel is chosen.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  rooms?: number | null;
}
