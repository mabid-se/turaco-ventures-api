import { ApiProperty } from '@nestjs/swagger';
import { PaginationMetaDto } from '../../public/destinations/dto/public-destination-response.dto.js';
import { TripRunRefDto, TripRunStaffDto } from '../../trip-runs/dto/trip-run-response.dto.js';
import { EXPENSE_PAYMENT_METHODS, type ExpensePaymentMethodValue } from '../expenses.logic.js';
import { ExpenseCategoryDto } from './expense-category.dto.js';

/** M6-02: one expense, in the list and the detail. */
export class ExpenseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({
    example: 'EX-2026-0001',
    description: 'Its readable id in addresses; never reused',
  })
  number!: string;

  @ApiProperty({ type: TripRunRefDto, description: 'The trip run (id, number and title)' })
  tripRun!: TripRunRefDto;

  @ApiProperty({ example: 4500, description: 'Whole PKR' })
  amount!: number;

  @ApiProperty({ type: ExpenseCategoryDto })
  category!: ExpenseCategoryDto;

  @ApiProperty({ enum: EXPENSE_PAYMENT_METHODS, enumName: 'ExpensePaymentMethod' })
  paymentMethod!: ExpensePaymentMethodValue;

  @ApiProperty({ format: 'date-time' })
  spentAt!: string;

  @ApiProperty({ type: String, nullable: true })
  note!: string | null;

  @ApiProperty({ type: String, nullable: true })
  receiptUrl!: string | null;

  @ApiProperty({ type: TripRunStaffDto })
  addedBy!: TripRunStaffDto;

  @ApiProperty({
    format: 'date-time',
    description: 'Operations can edit its own expense until then: 24 hours after the trip ends',
  })
  editableUntil!: string;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: string;
}

/** M6-02b: one Pakistan day of the filtered expenses. */
export class ExpenseDayTotalDto {
  @ApiProperty({ format: 'date', example: '2026-12-10', description: 'The Pakistan day' })
  date!: string;

  @ApiProperty({ example: 5, description: 'Expenses on that day' })
  count!: number;

  @ApiProperty({ example: 39600, description: 'Whole PKR spent that day' })
  amount!: number;
}

export class ExpenseListDto {
  @ApiProperty({ type: [ExpenseDto] })
  data!: ExpenseDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;

  @ApiProperty({
    type: [ExpenseDayTotalDto],
    description:
      'Every expense the filters match (not only this page), by Pakistan day, newest first',
  })
  days!: ExpenseDayTotalDto[];
}
