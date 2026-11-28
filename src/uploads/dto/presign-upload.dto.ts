import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, Max, Min } from 'class-validator';
import {
  MAX_UPLOAD_BYTES,
  UPLOAD_CONTENT_TYPES,
  UPLOAD_PURPOSES,
  type UploadContentType,
  type UploadPurpose,
} from '../uploads.logic.js';

/** What the admin page tells the API about the photo it is about to upload. */
export class PresignUploadDto {
  @ApiProperty({
    description: 'What the photo is for',
    enum: UPLOAD_PURPOSES,
    example: 'trip',
  })
  @IsIn(UPLOAD_PURPOSES)
  purpose!: UploadPurpose;

  @ApiProperty({
    description: 'The file type; the upload must send the same Content-Type',
    enum: UPLOAD_CONTENT_TYPES,
    example: 'image/jpeg',
  })
  @IsIn(UPLOAD_CONTENT_TYPES)
  contentType!: UploadContentType;

  @ApiProperty({
    description: 'The exact file size in bytes, 1 to 5,242,880 (5 MB)',
    minimum: 1,
    maximum: MAX_UPLOAD_BYTES,
    example: 812000,
  })
  @IsInt()
  @Min(1)
  @Max(MAX_UPLOAD_BYTES)
  sizeBytes!: number;
}
