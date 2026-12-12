import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsIP, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { PageQueryDto } from '../../common/http/page-query.dto.js';
import { parseBoolean } from '../../hotels/dto/hotel-input.helpers.js';
import { PaginationMetaDto } from '../../public/destinations/dto/public-destination-response.dto.js';
import { VISITOR_KINDS, type VisitorKind } from '../visits.logic.js';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DATE_MESSAGE = 'must be a date like 2026-05-12';

/** M7-08 AC-7: `GET /admin/visits` filters; they combine. */
export class ListVisitsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ example: '2026-12-01', description: 'On or after this Pakistan day' })
  @IsOptional()
  @Matches(DATE_ONLY, { message: DATE_MESSAGE })
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-31', description: 'On or before this Pakistan day' })
  @IsOptional()
  @Matches(DATE_ONLY, { message: DATE_MESSAGE })
  to?: string;

  @ApiPropertyOptional({ enum: VISITOR_KINDS, enumName: 'VisitorKind' })
  @IsOptional()
  @IsIn(VISITOR_KINDS)
  visitor?: VisitorKind;

  @ApiPropertyOptional({ example: 'PK', description: 'Country code or name, any case' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  country?: string;

  @ApiPropertyOptional({ example: 'Lahore', description: 'Exact city, any case' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @ApiPropertyOptional({ example: 'winter-hunza', description: 'Exact `utm_campaign`, any case' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  campaign?: string;

  @ApiPropertyOptional({ example: '203.0.113.50' })
  @IsOptional()
  @IsIP()
  ip?: string;

  @ApiPropertyOptional({ example: 'amna', description: "Part of the user's name or email" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ type: Boolean, description: 'Also list bot visits (default false)' })
  @IsOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  includeBots?: boolean;
}

export class VisitLocationDto {
  @ApiProperty({ example: 'PK' })
  countryCode!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Pakistan' })
  country!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'Punjab' })
  province!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'Lahore' })
  city!: string | null;

  @ApiProperty({ type: Number, nullable: true, example: 31.5497 })
  latitude!: number | null;

  @ApiProperty({ type: Number, nullable: true, example: 74.3436 })
  longitude!: number | null;
}

export class VisitUserDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Amna Siddiqui' })
  name!: string;

  @ApiProperty({ example: 'amna.siddiqui@example.com' })
  email!: string;

  @ApiProperty({ type: String, nullable: true })
  image!: string | null;
}

/** One visit session. */
export class VisitDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'date-time' })
  startedAt!: string;

  @ApiProperty({ type: String, nullable: true, example: '203.0.113.50' })
  ip!: string | null;

  @ApiProperty({
    type: VisitLocationDto,
    nullable: true,
    description: 'Approximate; null when the address is unknown',
  })
  location!: VisitLocationDto | null;

  @ApiProperty({ example: '/trips/hunza-valley' })
  path!: string;

  @ApiProperty({ type: String, nullable: true, example: 'https://www.facebook.com' })
  referrer!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'facebook' })
  utmSource!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'paid' })
  utmMedium!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'winter-hunza' })
  utmCampaign!: string | null;

  @ApiProperty()
  isBot!: boolean;

  @ApiProperty({ type: VisitUserDto, nullable: true, description: 'null for a guest' })
  user!: VisitUserDto | null;
}

export class VisitListDto {
  @ApiProperty({ type: [VisitDto] })
  data!: VisitDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}
