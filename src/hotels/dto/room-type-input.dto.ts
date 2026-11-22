import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { OmitOrValidate, trimText } from './hotel-input.helpers.js';

export class CreateHotelRoomTypeDto {
  @ApiProperty({ example: 'Deluxe', minLength: 1, maxLength: 60 })
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name!: string;

  @ApiProperty({ example: 2, minimum: 1, maximum: 20, description: 'Guests per room' })
  @IsInt()
  @Min(1)
  @Max(20)
  capacity!: number;
}

export class UpdateHotelRoomTypeDto {
  @ApiPropertyOptional({ example: 'Deluxe', minLength: 1, maxLength: 60 })
  @OmitOrValidate()
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name?: string;

  @ApiPropertyOptional({ example: 3, minimum: 1, maximum: 20, description: 'Guests per room' })
  @OmitOrValidate()
  @IsInt()
  @Min(1)
  @Max(20)
  capacity?: number;
}
