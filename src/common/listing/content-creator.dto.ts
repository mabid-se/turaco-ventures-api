import { ApiProperty } from '@nestjs/swagger';

/** M3-11: the staff member who added a destination, hotel, vehicle or trip. */
export class ContentCreatorDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Hina Raza' })
  name!: string;
}

/** The people who added at least one item of a kind, by name, for the list filter. */
export class ContentCreatorListResponseDto {
  @ApiProperty({ type: [ContentCreatorDto] })
  data!: ContentCreatorDto[];
}
