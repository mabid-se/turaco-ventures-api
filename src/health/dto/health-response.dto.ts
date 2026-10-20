import { ApiProperty } from '@nestjs/swagger';

/** The 200 body of `GET /api/v1/health`. */
export class HealthResponseDto {
  @ApiProperty({ description: 'API status', example: 'ok' })
  status!: string;

  @ApiProperty({ description: 'Database reachability', example: 'up' })
  database!: string;

  @ApiProperty({
    description: 'UTC ISO timestamp of the check',
    example: '2026-10-21T09:30:00.000Z',
  })
  timestamp!: string;
}
