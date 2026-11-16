import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { trimString } from './create-destination.dto.js';

export class ImageInputDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiProperty({ example: 'https://images.example.com/hunza.jpg', maxLength: 2048 })
  @Transform(trimString)
  @IsString()
  @MaxLength(2048)
  @IsUrl(
    { protocols: ['https'], require_protocol: true },
    { message: 'Use an https:// image address' },
  )
  url!: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'Rakaposhi at sunrise',
    maxLength: 200,
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(200)
  caption?: string | null;
}

export class ReplaceDestinationImagesDto {
  @ApiProperty({ type: [ImageInputDto], maxItems: 20 })
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ImageInputDto)
  images!: ImageInputDto[];
}
