import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { PageQueryDto } from '../../common/http/page-query.dto.js';
import {
  MAX_VIDEO_BYTES,
  MEDIA_CONTENT_TYPES,
  type MediaContentType,
} from '../../uploads/uploads.logic.js';
import { MEDIA_TYPES, type MediaTypeValue } from '../media.logic.js';

const CAPTION_MAX = 200;

function parseBoolean({ value }: { value: unknown }): unknown {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
}

/** An empty caption is no caption. */
function cleanCaption({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() || null : value;
}

export class ListMediaQueryDto extends PageQueryDto {
  @ApiPropertyOptional({
    description: 'Part of a caption, or of the name of a page that uses the file',
    example: 'Hunza',
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: MEDIA_TYPES, enumName: 'MediaType' })
  @IsOptional()
  @IsIn(MEDIA_TYPES)
  type?: MediaTypeValue;

  @ApiPropertyOptional({ description: 'true: used on a page; false: used nowhere' })
  @IsOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  used?: boolean;

  @ApiPropertyOptional({ description: 'true lists only hidden files (admins only)' })
  @IsOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  hidden?: boolean;
}

export class PresignMediaDto {
  @ApiProperty({ enum: MEDIA_CONTENT_TYPES, example: 'video/mp4' })
  @IsIn(MEDIA_CONTENT_TYPES)
  contentType!: MediaContentType;

  @ApiProperty({
    description: 'The exact size: up to 5 MB for a photo, 50 MB for a video',
    minimum: 1,
    maximum: MAX_VIDEO_BYTES,
    example: 812000,
  })
  @IsInt()
  @Min(1)
  @Max(MAX_VIDEO_BYTES)
  sizeBytes!: number;
}

export class SaveMediaDto {
  @ApiProperty({ description: 'The fileUrl from POST /admin/media/upload, after the upload' })
  @IsString()
  @MaxLength(2048)
  url!: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: CAPTION_MAX })
  @IsOptional()
  @Transform(cleanCaption)
  @IsString()
  @MaxLength(CAPTION_MAX)
  caption?: string | null;
}

export class UpdateMediaDto {
  @ApiProperty({
    description: 'null or an empty text clears it',
    type: String,
    nullable: true,
    maxLength: CAPTION_MAX,
    example: 'Sunrise over Hunza',
  })
  @Transform(cleanCaption)
  @ValidateIf((_dto, value) => value !== null)
  @IsString()
  @MaxLength(CAPTION_MAX)
  caption!: string | null;
}
