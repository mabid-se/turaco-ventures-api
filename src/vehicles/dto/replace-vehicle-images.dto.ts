import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, ValidateNested } from 'class-validator';
import { ImageInputDto } from '../../destinations/dto/replace-destination-images.dto.js';

/** The same image row as destinations (M3-02): `id?`, `url`, `caption?`. */
export class ReplaceVehicleImagesDto {
  @ApiProperty({ type: [ImageInputDto], maxItems: 20 })
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ImageInputDto)
  images!: ImageInputDto[];
}
