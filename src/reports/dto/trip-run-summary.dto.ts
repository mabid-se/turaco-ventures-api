import { ApiProperty } from '@nestjs/swagger';
import { ExpenseCategoryDto } from '../../expenses/dto/expense-category.dto.js';
import { TRIP_RUN_STATUSES, type TripRunStatusValue } from '../../trip-runs/trip-runs.logic.js';

const HIDDEN = 'null for operations (no payment access)';

export class TripRunSummaryRunDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'TR-2026-0001' })
  number!: string;

  @ApiProperty({ example: 'Hunza Valley' })
  title!: string;

  @ApiProperty({ enum: TRIP_RUN_STATUSES, enumName: 'TripRunStatus' })
  status!: TripRunStatusValue;

  @ApiProperty({ example: '2027-02-01' })
  startDate!: string;

  @ApiProperty({ example: '2027-02-03' })
  endDate!: string;

  @ApiProperty({ example: 'Ayesha Khan' })
  customerName!: string;

  @ApiProperty({ type: 'integer', example: 4 })
  peopleCount!: number;
}

export class CategorySpendDto {
  @ApiProperty({ type: ExpenseCategoryDto })
  category!: ExpenseCategoryDto;

  @ApiProperty({ type: 'integer', example: 20_000, description: 'Whole PKR' })
  amount!: number;

  @ApiProperty({ type: 'integer', example: 2, description: 'How many expenses' })
  count!: number;
}

/** M6-05: one trip run's money. Whole PKR; archived payments and expenses never count. */
export class TripRunSummaryDto {
  @ApiProperty({ type: TripRunSummaryRunDto })
  tripRun!: TripRunSummaryRunDto;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    example: 120_000,
    description: `The quotation total; null without a quotation; ${HIDDEN}`,
  })
  expected!: number | null;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    example: 80_000,
    description: `Sum of the payments; ${HIDDEN}`,
  })
  received!: number | null;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    example: 40_000,
    description: `expected minus received; negative when overpaid; null without a quotation; ${HIDDEN}`,
  })
  balanceDue!: number | null;

  @ApiProperty({ type: 'integer', nullable: true, example: 2, description: HIDDEN })
  paymentCount!: number | null;

  @ApiProperty({ type: 'integer', example: 35_000, description: 'Sum of the expenses' })
  spent!: number;

  @ApiProperty({ type: 'integer', example: 2 })
  expenseCount!: number;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    example: 45_000,
    description: `received minus spent; negative is a loss; ${HIDDEN}`,
  })
  profit!: number | null;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    example: 85_000,
    description: `expected minus spent; null without a quotation; ${HIDDEN}`,
  })
  expectedProfit!: number | null;

  @ApiProperty({
    type: [CategorySpendDto],
    description: 'One row per category used, highest amount first, then by name',
  })
  spentByCategory!: CategorySpendDto[];
}
