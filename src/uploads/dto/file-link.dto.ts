import { ApiProperty } from '@nestjs/swagger';

/** A private file, opened for a short time (M9-09). */
export class FileLinkDto {
  @ApiProperty({ description: 'Opens the file until `expiresAt`, without signing in' })
  url!: string;

  @ApiProperty({ description: 'UTC ISO time, 5 minutes from now', format: 'date-time' })
  expiresAt!: string;
}
