import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { OmitOrValidate, parseBoolean, trimText } from '../../hotels/dto/hotel-input.helpers.js';
import { CATEGORY_NAME_MAX, CATEGORY_NAME_MIN } from '../expenses.logic.js';

export class CreateExpenseCategoryDto {
  @ApiProperty({ example: 'Porter', minLength: CATEGORY_NAME_MIN, maxLength: CATEGORY_NAME_MAX })
  @Transform(trimText)
  @IsString()
  @MinLength(CATEGORY_NAME_MIN)
  @MaxLength(CATEGORY_NAME_MAX)
  name!: string;
}

/** Rename or (de)activate; send at least one field. */
export class UpdateExpenseCategoryDto {
  @ApiPropertyOptional({ example: 'Porters', minLength: CATEGORY_NAME_MIN })
  @OmitOrValidate()
  @Transform(trimText)
  @IsString()
  @MinLength(CATEGORY_NAME_MIN)
  @MaxLength(CATEGORY_NAME_MAX)
  name?: string;

  @ApiPropertyOptional({ description: 'false hides it from new expenses' })
  @OmitOrValidate()
  @IsBoolean()
  isActive?: boolean;
}

export class ListExpenseCategoriesQueryDto {
  @ApiPropertyOptional({ type: Boolean, description: 'Only active (true) or inactive (false)' })
  @IsOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  active?: boolean;
}

export class ExpenseCategoryDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Fuel' })
  name!: string;

  @ApiProperty({ example: true })
  isActive!: boolean;
}

export class ExpenseCategoryListDto {
  @ApiProperty({ type: [ExpenseCategoryDto] })
  data!: ExpenseCategoryDto[];
}
