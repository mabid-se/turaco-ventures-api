import { ApiProperty } from '@nestjs/swagger';
import { StaffPaginationMetaDto } from '../../staff/dto/pagination-meta.dto.js';
import {
  MEDIA_TYPES,
  MEDIA_USE_KINDS,
  type MediaTypeValue,
  type MediaUseKind,
} from '../media.logic.js';

export class MediaUploaderDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Bilal Ahmed' })
  name!: string;
}

export class MediaFileDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ description: 'The public address; send it to a photo list to use the photo' })
  url!: string;

  @ApiProperty({ enum: MEDIA_TYPES, enumName: 'MediaType' })
  type!: MediaTypeValue;

  @ApiProperty({ example: 812000 })
  sizeBytes!: number;

  @ApiProperty({ type: String, nullable: true })
  caption!: string | null;

  @ApiProperty({ format: 'date-time' })
  uploadedAt!: string;

  @ApiProperty({
    description: 'Only known for files uploaded in the gallery',
    type: MediaUploaderDto,
    nullable: true,
  })
  uploadedBy!: MediaUploaderDto | null;

  @ApiProperty({ description: 'Hidden files are listed only for admins' })
  hidden!: boolean;

  @ApiProperty({ description: 'How many pages use it, archived pages included', example: 2 })
  usedCount!: number;
}

export class MediaUseDto {
  @ApiProperty({ enum: MEDIA_USE_KINDS, enumName: 'MediaUseKind' })
  kind!: MediaUseKind;

  @ApiProperty({ example: 'Hunza Valley' })
  name!: string;

  @ApiProperty({ description: 'The page in the admin', example: '/admin/destinations/hunza' })
  path!: string;

  @ApiProperty()
  isArchived!: boolean;
}

export class MediaFileDetailDto extends MediaFileDto {
  @ApiProperty({ type: [MediaUseDto] })
  uses!: MediaUseDto[];
}

export class MediaListDto {
  @ApiProperty({ type: [MediaFileDto] })
  data!: MediaFileDto[];

  @ApiProperty({ type: StaffPaginationMetaDto })
  meta!: StaffPaginationMetaDto;
}
