import { ApiPropertyOptional } from '@nestjs/swagger';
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
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { LeadRequestType, LeadStatus, PreferredContact } from '../../generated/prisma/client.js';
import {
  QuoteHotelItemDto,
  QuoteVehicleItemDto,
} from '../../public/leads/dto/create-quote-request.dto.js';
import { LEAD_STATUSES, type LeadStatusValue } from '../leads.logic.js';
import { STAFF_LEAD_SOURCES, type StaffLeadSource } from '../manual-lead.logic.js';
import { COUNTRY_CODE_PATTERN, PHONE_NUMBER_PATTERN } from './create-lead.dto.js';
import { LeadDetailsFieldsDto } from './lead-details-fields.dto.js';

/** Validate only when sent, so an explicit `null` is refused instead of read as "absent". */
const WHEN_SENT = ValidateIf((_dto: object, value: unknown) => value !== undefined);

/**
 * Status, assignee and (M4-01) any lead detail. At least one field is
 * required; the service answers `400` for an empty body. Fields that cannot be
 * empty on a lead use `WHEN_SENT`, so `null` is refused; the optional details
 * in `LeadDetailsFieldsDto` take `null` to clear.
 */
export class UpdateLeadDto extends LeadDetailsFieldsDto {
  @ApiPropertyOptional({ enum: LeadStatus, example: LeadStatus.in_discussion })
  @WHEN_SENT
  @IsIn(LEAD_STATUSES)
  status?: LeadStatusValue;

  @ApiPropertyOptional({
    description: 'A user id to assign, or `null` to unassign',
    format: 'uuid',
    nullable: true,
    example: '6f1c2f7e-3b7a-4b2c-9f3e-1d2c3b4a5e6f',
  })
  @IsOptional()
  @IsUUID()
  assignedToId?: string | null;

  @ApiPropertyOptional({ example: 'Hamza Ali' })
  @WHEN_SENT
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ example: '+92', description: 'Sent together with phoneNumber' })
  @WHEN_SENT
  @IsString()
  @Matches(COUNTRY_CODE_PATTERN, { message: 'must be a country code like +92' })
  countryCode?: string;

  @ApiPropertyOptional({ example: '0300 1112233', description: 'Sent together with countryCode' })
  @WHEN_SENT
  @IsString()
  @Matches(PHONE_NUMBER_PATTERN, { message: 'must be a valid phone number' })
  phoneNumber?: string;

  @ApiPropertyOptional({
    enum: STAFF_LEAD_SOURCES,
    example: 'whatsapp',
    description: 'Never `website`; a website lead keeps `website`',
  })
  @WHEN_SENT
  @IsIn(STAFF_LEAD_SOURCES)
  source?: StaffLeadSource;

  @ApiPropertyOptional({ enum: LeadRequestType, example: LeadRequestType.hotel })
  @WHEN_SENT
  @IsEnum(LeadRequestType)
  requestType?: LeadRequestType;

  @ApiPropertyOptional({ enum: PreferredContact, example: PreferredContact.call })
  @WHEN_SENT
  @IsEnum(PreferredContact)
  preferredContact?: PreferredContact;

  @ApiPropertyOptional({ example: 2, minimum: 1 })
  @WHEN_SENT
  @IsInt()
  @Min(1)
  adults?: number;

  @ApiPropertyOptional({ example: 0, minimum: 0 })
  @WHEN_SENT
  @IsInt()
  @Min(0)
  children?: number;

  @ApiPropertyOptional({
    type: [QuoteHotelItemDto],
    description: 'Replaces the chosen hotels; `[]` removes them',
  })
  @WHEN_SENT
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => QuoteHotelItemDto)
  hotels?: QuoteHotelItemDto[];

  @ApiPropertyOptional({
    type: [QuoteVehicleItemDto],
    description: 'Replaces the chosen vehicles; `[]` removes them',
  })
  @WHEN_SENT
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => QuoteVehicleItemDto)
  vehicles?: QuoteVehicleItemDto[];
}
