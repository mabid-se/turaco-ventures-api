import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsIP, IsOptional, Matches } from 'class-validator';
import { PageQueryDto } from '../../common/http/page-query.dto.js';
import { PaginationMetaDto } from '../../public/destinations/dto/public-destination-response.dto.js';
import { VisitLocationDto } from '../../visits/dto/visit-list.dto.js';
import { REFUSAL_REASONS, type RefusalReasonValue } from '../ip-blocks.logic.js';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DATE_MESSAGE = 'must be a date like 2026-05-12';

/** M7-09 AC-7: `GET /admin/refused-requests` filters; they combine. */
export class ListRefusedRequestsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ example: '2026-12-01', description: 'On or after this Pakistan day' })
  @IsOptional()
  @Matches(DATE_ONLY, { message: DATE_MESSAGE })
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-31', description: 'On or before this Pakistan day' })
  @IsOptional()
  @Matches(DATE_ONLY, { message: DATE_MESSAGE })
  to?: string;

  @ApiPropertyOptional({ example: '203.0.113.50' })
  @IsOptional()
  @IsIP()
  ip?: string;

  @ApiPropertyOptional({ enum: REFUSAL_REASONS, enumName: 'RefusalReason' })
  @IsOptional()
  @IsIn(REFUSAL_REASONS)
  reason?: RefusalReasonValue;
}

/** One refused request. */
export class RefusedRequestDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: String, nullable: true, example: '203.0.113.50' })
  ip!: string | null;

  @ApiProperty({
    type: VisitLocationDto,
    nullable: true,
    description: 'Approximate; null when the address is unknown',
  })
  location!: VisitLocationDto | null;

  @ApiProperty({ example: 'POST' })
  method!: string;

  @ApiProperty({
    example: '/api/v1/public/quote-requests',
    description: 'Without the query string',
  })
  path!: string;

  @ApiProperty({
    enum: REFUSAL_REASONS,
    enumName: 'RefusalReason',
    description:
      '`rate_limit`: too many requests; `auth_rate_limit`: too many sign-in attempts; ' +
      '`turnstile`: failed spam check',
  })
  reason!: RefusalReasonValue;
}

export class RefusedRequestListDto {
  @ApiProperty({ type: [RefusedRequestDto] })
  data!: RefusedRequestDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}
