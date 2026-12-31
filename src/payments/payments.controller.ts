import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { ItemId } from '../common/readable-id/item-id.decorator.js';
import { PageQueryDto } from '../common/http/page-query.dto.js';
import { CreatePaymentDto, UpdatePaymentDto } from './dto/payment-request.dto.js';
import { PaymentDto, PaymentListDto } from './dto/payment-response.dto.js';
import { PAYMENT_NOT_FOUND_MESSAGE, TRIP_RUN_NOT_FOUND_MESSAGE } from './payments.logic.js';
import { PaymentsService } from './payments.service.js';

const SALES_SCOPE = 'Sales sees only runs made from quotations of leads assigned to them';

/** M6-03: money customers pay for trip runs. Operations has no access (decision 29). */
@ApiTags('Admin Payments')
@Controller('admin')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get('trip-runs/:id/payments')
  @RequirePermission('payments:read')
  @ApiOperation({
    operationId: 'listTripRunPayments',
    summary: `A trip run's payments, latest first, with the run's totals. ${SALES_SCOPE}.`,
  })
  @ApiOkResponse({ type: PaymentListDto })
  @ApiBadRequestResponse({ description: 'Invalid query parameter' })
  @ApiNotFoundResponse({ description: TRIP_RUN_NOT_FOUND_MESSAGE })
  list(
    @ItemId('tripRun') id: string,
    @Query() query: PageQueryDto,
    @CurrentUser() user: SessionUser,
  ): Promise<PaymentListDto> {
    return this.payments.list(id, query, user);
  }

  @Post('trip-runs/:id/payments')
  @RequirePermission('payments:create')
  @ApiOperation({
    operationId: 'createPayment',
    summary: 'Record a payment; it gets the next receipt number (RC-YYYY-####)',
  })
  @ApiCreatedResponse({ type: PaymentDto })
  @ApiBadRequestResponse({ description: 'A bad field or a future paidAt' })
  @ApiNotFoundResponse({ description: TRIP_RUN_NOT_FOUND_MESSAGE })
  create(
    @ItemId('tripRun') id: string,
    @Body() dto: CreatePaymentDto,
    @CurrentUser() user: SessionUser,
  ): Promise<PaymentDto> {
    return this.payments.create(id, dto, user);
  }

  @Get('payments/:id')
  @RequirePermission('payments:read')
  @ApiOperation({ operationId: 'getPayment', summary: `One payment. ${SALES_SCOPE}.` })
  @ApiOkResponse({ type: PaymentDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: PAYMENT_NOT_FOUND_MESSAGE })
  getOne(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<PaymentDto> {
    return this.payments.findOne(id, user);
  }

  @Patch('payments/:id')
  @RequirePermission('payments:update')
  @ApiOperation({
    operationId: 'updatePayment',
    summary: 'Correct a payment; the receipt number and trip run never change',
  })
  @ApiOkResponse({ type: PaymentDto })
  @ApiBadRequestResponse({ description: 'Empty body, a bad field or a future paidAt' })
  @ApiNotFoundResponse({ description: PAYMENT_NOT_FOUND_MESSAGE })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdatePaymentDto,
    @CurrentUser() user: SessionUser,
  ): Promise<PaymentDto> {
    return this.payments.update(id, dto, user);
  }

  @Delete('payments/:id')
  @HttpCode(204)
  @RequirePermission('payments:delete')
  @ApiOperation({
    operationId: 'archivePayment',
    summary: 'Archive a payment; its receipt number is never given out again',
  })
  @ApiNoContentResponse({ description: 'Archived' })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: PAYMENT_NOT_FOUND_MESSAGE })
  archive(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<void> {
    return this.payments.archive(id, user);
  }
}
