import { ApiProperty } from '@nestjs/swagger';

/** The `meta` block of every staff list response (requirements section 8). */
export class StaffPaginationMetaDto {
  @ApiProperty({ example: 1 })
  page!: number;

  @ApiProperty({ example: 20 })
  pageSize!: number;

  @ApiProperty({ example: 3 })
  total!: number;
}
