import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsEnum, ValidateNested } from 'class-validator';
import { INCLUSION_KINDS, type InclusionKindValue } from '../trip-content.logic.js';
import { RequiredText } from './trip-input.rules.js';

export class TripInclusionInputDto {
  @ApiProperty({ enum: INCLUSION_KINDS, enumName: 'TripInclusionKind', example: 'included' })
  @IsEnum(INCLUSION_KINDS)
  kind!: InclusionKindValue;

  @ApiProperty({ example: 'Transport in a Hiace', minLength: 1, maxLength: 200 })
  @RequiredText(200)
  text!: string;
}

/** Every included and excluded line in display order. `[]` clears them. */
export class ReplaceTripInclusionsDto {
  @ApiProperty({ type: [TripInclusionInputDto], maxItems: 40 })
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => TripInclusionInputDto)
  inclusions!: TripInclusionInputDto[];
}
