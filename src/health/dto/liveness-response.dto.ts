import { ApiProperty } from '@nestjs/swagger';

/** The 200 body of `GET /api/v1/health/live`. */
export class LivenessResponseDto {
  @ApiProperty({ description: 'API process status', example: 'ok' })
  status!: string;
}
