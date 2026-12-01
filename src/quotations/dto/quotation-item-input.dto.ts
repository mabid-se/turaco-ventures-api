import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { trimText } from '../../hotels/dto/hotel-input.helpers.js';

export const QUOTATION_ITEM_KINDS = ['hotel', 'vehicle', 'trip', 'extra'] as const;
export type QuotationItemKindValue = (typeof QUOTATION_ITEM_KINDS)[number];

/** Spec caps (Assumptions): counts up to 1,000, prices up to PKR 100,000,000. */
export const MAX_COUNT = 1_000;
export const MAX_QUOTATION_PRICE = 100_000_000;

type Line = {
  kind?: unknown;
  unitPrice?: unknown;
  departureId?: unknown;
  childUnitPrice?: unknown;
};

const isKind =
  (...kinds: QuotationItemKindValue[]) =>
  (line: Line): boolean =>
    kinds.includes(line.kind as QuotationItemKindValue);

/**
 * One line the staff choose. Only the fields of its `kind` are read; the server
 * looks up names and prices (M4-02), so a line never carries a total.
 */
export class QuotationItemInputDto {
  @ApiProperty({ enum: QUOTATION_ITEM_KINDS, example: 'hotel' })
  @IsIn(QUOTATION_ITEM_KINDS)
  kind!: QuotationItemKindValue;

  @ApiPropertyOptional({ format: 'uuid', description: 'Hotel lines' })
  @ValidateIf(isKind('hotel'))
  @IsUUID()
  roomTypeId?: string;

  @ApiPropertyOptional({ example: 3, minimum: 1, maximum: MAX_COUNT, description: 'Hotel lines' })
  @ValidateIf(isKind('hotel'))
  @IsInt()
  @Min(1)
  @Max(MAX_COUNT)
  rooms?: number;

  @ApiPropertyOptional({ example: 4, minimum: 1, maximum: MAX_COUNT, description: 'Hotel lines' })
  @ValidateIf(isKind('hotel'))
  @IsInt()
  @Min(1)
  @Max(MAX_COUNT)
  nights?: number;

  @ApiPropertyOptional({ format: 'uuid', description: 'Vehicle lines' })
  @ValidateIf(isKind('vehicle'))
  @IsUUID()
  vehicleId?: string;

  @ApiPropertyOptional({ example: 1, minimum: 1, maximum: MAX_COUNT, description: 'Vehicle lines' })
  @ValidateIf(isKind('vehicle'))
  @IsInt()
  @Min(1)
  @Max(MAX_COUNT)
  vehicles?: number;

  @ApiPropertyOptional({ example: 5, minimum: 1, maximum: MAX_COUNT, description: 'Vehicle lines' })
  @ValidateIf(isKind('vehicle'))
  @IsInt()
  @Min(1)
  @Max(MAX_COUNT)
  days?: number;

  @ApiPropertyOptional({ format: 'uuid', description: 'Trip lines' })
  @ValidateIf(isKind('trip'))
  @IsUUID()
  tripId?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Trip lines; optional' })
  @ValidateIf((line: Line) => isKind('trip')(line) && line.departureId !== undefined)
  @IsUUID()
  departureId?: string;

  @ApiPropertyOptional({ example: 2, minimum: 1, maximum: MAX_COUNT, description: 'Trip lines' })
  @ValidateIf(isKind('trip'))
  @IsInt()
  @Min(1)
  @Max(MAX_COUNT)
  adults?: number;

  @ApiPropertyOptional({ example: 0, minimum: 0, maximum: MAX_COUNT, description: 'Trip lines' })
  @ValidateIf(isKind('trip'))
  @IsInt()
  @Min(0)
  @Max(MAX_COUNT)
  children?: number;

  @ApiPropertyOptional({
    example: 30_000,
    minimum: 0,
    maximum: MAX_QUOTATION_PRICE,
    description: 'Trip lines; a child price splits the line into adults and children',
  })
  @ValidateIf((line: Line) => isKind('trip')(line) && line.childUnitPrice !== undefined)
  @IsInt()
  @Min(0)
  @Max(MAX_QUOTATION_PRICE)
  childUnitPrice?: number;

  @ApiPropertyOptional({ example: 'Guide', maxLength: 200, description: 'Extra lines' })
  @ValidateIf(isKind('extra'))
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  description?: string;

  @ApiPropertyOptional({ example: 1, minimum: 1, maximum: MAX_COUNT, description: 'Extra lines' })
  @ValidateIf(isKind('extra'))
  @IsInt()
  @Min(1)
  @Max(MAX_COUNT)
  quantity?: number;

  @ApiPropertyOptional({
    example: 10_000,
    minimum: 0,
    maximum: MAX_QUOTATION_PRICE,
    description:
      'Required on extra lines; on the others a staff price that replaces the looked-up one',
  })
  @ValidateIf((line: Line) => isKind('extra')(line) || line.unitPrice !== undefined)
  @IsInt()
  @Min(0)
  @Max(MAX_QUOTATION_PRICE)
  unitPrice?: number;
}
