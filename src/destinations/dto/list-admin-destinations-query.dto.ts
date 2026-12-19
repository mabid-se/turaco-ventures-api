import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import {
  CreatedByParam,
  ModeParam,
  ValuesParam,
} from '../../common/listing/list-filter.decorators.js';
import { FEATURED_STATUSES, type FeaturedStatus } from '../../common/listing/list-filter.logic.js';
import { DestinationRegion } from '../../generated/prisma/client.js';
import type { FilterMode } from '../../leads/lead-list.logic.js';

export const DEFAULT_DESTINATION_PAGE = 1;
export const DEFAULT_DESTINATION_PAGE_SIZE = 20;
export const MAX_DESTINATION_PAGE_SIZE = 50;

function parseBoolean({ value }: { value: unknown }): unknown {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
}

export class ListAdminDestinationsQueryDto {
  @ApiPropertyOptional({ minimum: 1, example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: MAX_DESTINATION_PAGE_SIZE, example: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_DESTINATION_PAGE_SIZE)
  pageSize?: number;

  @ApiPropertyOptional({ maxLength: 100, example: 'hunza' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ValuesParam({
    values: Object.values(DestinationRegion),
    description: 'One or more regions; any of them matches',
    example: ['gilgit_baltistan', 'punjab'],
  })
  region?: DestinationRegion[];

  @ModeParam()
  regionMode?: FilterMode;

  @ValuesParam({
    values: FEATURED_STATUSES,
    description:
      'Published, draft or featured. Values of one kind match any; different kinds must all match',
    example: ['draft', 'featured'],
  })
  status?: FeaturedStatus[];

  @ModeParam()
  statusMode?: FilterMode;

  @CreatedByParam()
  createdBy?: string[];

  @ModeParam()
  createdByMode?: FilterMode;

  @ApiPropertyOptional({ description: 'true lists only archived destinations', example: false })
  @IsOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  archived?: boolean;
}
