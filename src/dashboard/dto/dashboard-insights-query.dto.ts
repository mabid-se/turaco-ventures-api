import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

/**
 * Both dates or neither (then the current Pakistan month). The day format,
 * the order and the 24-month limit are checked in `insights-period.logic.ts`
 * so each error names its field.
 */
export class DashboardInsightsQueryDto {
  @ApiPropertyOptional({
    description: 'First Pakistan day of the period (leads received on or after it)',
    example: '2026-11-01',
    format: 'date',
  })
  @IsOptional()
  @IsString()
  from?: string;

  @ApiPropertyOptional({
    description: 'Last Pakistan day of the period (leads received on or before it)',
    example: '2026-11-30',
    format: 'date',
  })
  @IsOptional()
  @IsString()
  to?: string;
}
