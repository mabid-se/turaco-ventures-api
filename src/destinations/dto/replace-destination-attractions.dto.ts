import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { trimString } from './create-destination.dto.js';

export class AttractionInputDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiProperty({ example: 'Altit Fort', maxLength: 120 })
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: 'A historic fort above Karimabad.', maxLength: 1000 })
  @Transform(trimString)
  @IsString()
  @MaxLength(1000)
  description!: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 2048 })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(2048)
  imageUrl?: string | null;
}

export class ReplaceDestinationAttractionsDto {
  @ApiProperty({ type: [AttractionInputDto], maxItems: 30 })
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => AttractionInputDto)
  attractions!: AttractionInputDto[];
}
