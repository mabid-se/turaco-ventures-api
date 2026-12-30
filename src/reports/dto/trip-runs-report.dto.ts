import { ApiProperty } from '@nestjs/swagger';
import { Matches } from 'class-validator';
import { TRIP_RUN_STATUSES, type TripRunStatusValue } from '../../trip-runs/trip-runs.logic.js';
import { MAX_RANGE_DAYS, RANGE_DAY_MESSAGE } from '../trip-runs-report.logic.js';
import { CategorySpendDto } from './trip-run-summary.dto.js';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const AMOUNT = 'Whole PKR';
const NO_QUOTATION = 'null when the run has no quotation';
const QUOTED_ONLY = 'only runs with a quotation count';

/**
 * M6-06: runs starting from `from` to `to` (Pakistan days, both included).
 * A real calendar day, the order and the 366-day limit are checked in
 * `trip-runs-report.logic.ts` so each error names its field.
 */
export class TripRunsReportQueryDto {
  @ApiProperty({ format: 'date', example: '2027-01-01', description: 'Runs starting on or after' })
  @Matches(DATE_ONLY, { message: RANGE_DAY_MESSAGE })
  from!: string;

  @ApiProperty({
    format: 'date',
    example: '2027-01-31',
    description: `Runs starting on or before; at most ${MAX_RANGE_DAYS} days after from`,
  })
  @Matches(DATE_ONLY, { message: RANGE_DAY_MESSAGE })
  to!: string;
}

export class TripRunsReportRowDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'TR-2026-0001' })
  number!: string;

  @ApiProperty({ example: 'Hunza Valley' })
  title!: string;

  @ApiProperty({ enum: TRIP_RUN_STATUSES, enumName: 'TripRunStatus' })
  status!: TripRunStatusValue;

  @ApiProperty({ example: '2027-01-05' })
  startDate!: string;

  @ApiProperty({ example: '2027-01-09' })
  endDate!: string;

  @ApiProperty({ example: 'Ayesha Khan' })
  customerName!: string;

  @ApiProperty({ type: 'integer', nullable: true, example: 120_000, description: NO_QUOTATION })
  expected!: number | null;

  @ApiProperty({ type: 'integer', example: 80_000, description: AMOUNT })
  received!: number;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    example: 40_000,
    description: `expected minus received; negative when overpaid; ${NO_QUOTATION}`,
  })
  balanceDue!: number | null;

  @ApiProperty({ type: 'integer', example: 35_000, description: AMOUNT })
  spent!: number;

  @ApiProperty({ type: 'integer', example: 45_000, description: 'received minus spent' })
  profit!: number;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    example: 85_000,
    description: `expected minus spent; ${NO_QUOTATION}`,
  })
  expectedProfit!: number | null;
}

export class TripRunsReportTotalsDto {
  @ApiProperty({ type: 'integer', example: 2 })
  runCount!: number;

  @ApiProperty({ type: 'integer', example: 120_000, description: QUOTED_ONLY })
  expected!: number;

  @ApiProperty({ type: 'integer', example: 90_000 })
  received!: number;

  @ApiProperty({ type: 'integer', example: 40_000, description: QUOTED_ONLY })
  balanceDue!: number;

  @ApiProperty({ type: 'integer', example: 57_000 })
  spent!: number;

  @ApiProperty({ type: 'integer', example: 33_000 })
  profit!: number;

  @ApiProperty({ type: 'integer', example: 85_000, description: QUOTED_ONLY })
  expectedProfit!: number;
}

/** M6-06: every live run starting in the range, its money and the range totals. Whole PKR. */
export class TripRunsReportDto {
  @ApiProperty({ example: '2027-01-01' })
  from!: string;

  @ApiProperty({ example: '2027-01-31' })
  to!: string;

  @ApiProperty({ type: [TripRunsReportRowDto], description: 'Oldest start first, then title' })
  data!: TripRunsReportRowDto[];

  @ApiProperty({ type: TripRunsReportTotalsDto })
  totals!: TripRunsReportTotalsDto;

  @ApiProperty({
    type: [CategorySpendDto],
    description: 'Spending of every listed run by category, highest amount first, then by name',
  })
  spentByCategory!: CategorySpendDto[];
}
