import { ApiProperty } from '@nestjs/swagger';
import { INSIGHT_SOURCES } from '../insights.logic.js';

/** Plain counts only: never lead names, phones or emails (M4-08). */
export class LeadCountsDto {
  @ApiProperty({ type: 'integer', minimum: 0, example: 20, description: 'Leads received' })
  handled!: number;

  @ApiProperty({ type: 'integer', minimum: 0, example: 4, description: 'Leads now confirmed' })
  confirmed!: number;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    minimum: 0,
    maximum: 100,
    example: 20,
    description: 'Confirmed out of handled, whole percent; null when handled is 0',
  })
  successRate!: number | null;
}

export class TeamCountsDto extends LeadCountsDto {
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    example: 6,
    description: 'Quotations of these leads that were sent (drafts never count)',
  })
  quotationsSent!: number;

  @ApiProperty({ type: 'integer', minimum: 0, example: 2, description: 'Quotations accepted' })
  quotationsAccepted!: number;
}

export class PersonInsightsDto extends TeamCountsDto {
  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty({ example: 'Ayesha Khan' })
  name!: string;

  @ApiProperty({ type: String, nullable: true, description: 'Profile picture, if any' })
  image!: string | null;
}

export class MonthInsightsDto extends LeadCountsDto {
  @ApiProperty({ example: '2026-11', description: 'Pakistan month the leads were received' })
  month!: string;
}

export class SourceInsightsDto extends LeadCountsDto {
  @ApiProperty({ enum: INSIGHT_SOURCES, example: 'whatsapp' })
  source!: string;
}

export class TripInsightsDto extends LeadCountsDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'null for leads with no trip and for the other row',
  })
  tripId!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'hunza-valley-escape',
    description: 'null whenever tripId is null',
  })
  tripSlug!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'Hunza Valley Escape' })
  title!: string | null;

  @ApiProperty({ description: 'true for the one row that sums every trip after the top 10' })
  isOther!: boolean;
}

export class CityInsightsDto extends LeadCountsDto {
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Lahore',
    description: 'Most common spelling; null for leads with no city and for the other row',
  })
  city!: string | null;

  @ApiProperty({ description: 'true for the one row that sums every city after the top 10' })
  isOther!: boolean;
}
