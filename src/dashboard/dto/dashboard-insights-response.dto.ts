import { ApiProperty } from '@nestjs/swagger';
import { INSIGHT_SOURCES } from '../insights.logic.js';
import {
  CityInsightsDto,
  MonthInsightsDto,
  PersonInsightsDto,
  SourceInsightsDto,
  TeamCountsDto,
  TripInsightsDto,
} from './insights-rows.dto.js';

export class InsightsPeriodDto {
  @ApiProperty({ format: 'date', example: '2026-11-01' })
  from!: string;

  @ApiProperty({ format: 'date', example: '2026-11-30' })
  to!: string;
}

class BestMonthDto {
  @ApiProperty({ example: '2026-11' })
  month!: string;

  @ApiProperty({ type: 'integer', minimum: 1 })
  confirmed!: number;
}

class TopTripDto {
  @ApiProperty({ format: 'uuid' })
  tripId!: string;

  @ApiProperty({ example: 'hunza-valley-escape' })
  tripSlug!: string;

  @ApiProperty({ example: 'Hunza Valley Escape' })
  title!: string;

  @ApiProperty({ type: 'integer', minimum: 1 })
  confirmed!: number;
}

class TopSourceDto {
  @ApiProperty({ enum: INSIGHT_SOURCES })
  source!: string;

  @ApiProperty({ type: 'integer', minimum: 1 })
  confirmed!: number;
}

class TopPersonDto {
  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty({ example: 'Ayesha Khan' })
  name!: string;

  @ApiProperty({ type: 'integer', minimum: 1 })
  confirmed!: number;
}

/** Each highlight is the most confirmed leads; null when nothing was confirmed. */
export class InsightsHighlightsDto {
  @ApiProperty({ type: BestMonthDto, nullable: true, description: 'Ties: the earliest month' })
  bestMonth!: BestMonthDto | null;

  @ApiProperty({ type: TopTripDto, nullable: true, description: 'Ties: title A to Z' })
  topTrip!: TopTripDto | null;

  @ApiProperty({ type: TopSourceDto, nullable: true, description: 'Ties: source A to Z' })
  topSource!: TopSourceDto | null;

  @ApiProperty({
    type: TopPersonDto,
    nullable: true,
    description: 'Ties: name A to Z. Always null for sales (they see only their own numbers)',
  })
  topPerson!: TopPersonDto | null;
}

export class DashboardInsightsResponseDto {
  @ApiProperty({ type: InsightsPeriodDto })
  period!: InsightsPeriodDto;

  @ApiProperty({
    type: TeamCountsDto,
    description: 'Every lead the caller can see, unassigned ones included',
  })
  team!: TeamCountsDto;

  @ApiProperty({
    type: [PersonInsightsDto],
    description:
      'Name A to Z. Admins: every assignee plus active sales and admins; sales: only them',
  })
  people!: PersonInsightsDto[];

  @ApiProperty({ type: [MonthInsightsDto], description: 'Every month of the period, oldest first' })
  byMonth!: MonthInsightsDto[];

  @ApiProperty({ type: [SourceInsightsDto], description: 'Every source, zeros included' })
  bySource!: SourceInsightsDto[];

  @ApiProperty({ type: [TripInsightsDto], description: 'Top 10 by handled, then one other row' })
  byTrip!: TripInsightsDto[];

  @ApiProperty({ type: [CityInsightsDto], description: 'Top 10 by handled, then one other row' })
  byCity!: CityInsightsDto[];

  @ApiProperty({ type: InsightsHighlightsDto })
  highlights!: InsightsHighlightsDto;
}
