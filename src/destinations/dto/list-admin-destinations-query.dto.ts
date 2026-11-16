import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { DestinationRegion } from '../../generated/prisma/client.js';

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

  @ApiPropertyOptional({ enum: DestinationRegion, example: DestinationRegion.punjab })
  @IsOptional()
  @IsEnum(DestinationRegion)
  region?: DestinationRegion;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  published?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  featured?: boolean;

  @ApiPropertyOptional({ description: 'true lists only archived destinations', example: false })
  @IsOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  archived?: boolean;
}
