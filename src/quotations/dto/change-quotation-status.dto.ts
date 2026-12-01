import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { STATUS_CHOICE_MESSAGE, STATUS_TARGETS, type StatusTarget } from '../quotations.logic.js';

/** M4-04: the status staff choose; `draft` and `expired` are never sent. */
export class ChangeQuotationStatusDto {
  @ApiProperty({ enum: STATUS_TARGETS, enumName: 'QuotationStatusChange', example: 'sent' })
  @IsIn(STATUS_TARGETS, { message: STATUS_CHOICE_MESSAGE })
  status!: StatusTarget;
}
