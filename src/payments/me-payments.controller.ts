import { Controller, Get, Param, ParseUUIDPipe, Query, StreamableFile } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { PageQueryDto } from '../common/http/page-query.dto.js';
import { MyPaymentListDto } from './dto/my-payment.dto.js';
import { MePaymentsService } from './me-payments.service.js';
import { PaymentReceiptService } from './payment-receipt.service.js';
import { PAYMENT_NOT_FOUND_MESSAGE } from './payments.logic.js';

/** M5-03: the signed-in customer's own payments and receipts; never another customer's. */
@ApiTags('Me')
@Controller('me/payments')
@RequirePermission('payments:read:own')
export class MePaymentsController {
  constructor(
    private readonly payments: MePaymentsService,
    private readonly receipts: PaymentReceiptService,
  ) {}

  @Get()
  @ApiOperation({ operationId: 'listMyPayments', summary: 'My payments, newest paid first' })
  @ApiOkResponse({ type: MyPaymentListDto })
  @ApiBadRequestResponse({ description: 'Invalid page or pageSize' })
  list(@CurrentUser() user: SessionUser, @Query() query: PageQueryDto): Promise<MyPaymentListDto> {
    return this.payments.list(user.id, query);
  }

  @Get(':id/receipt')
  @ApiOperation({
    operationId: 'getMyPaymentReceipt',
    summary: 'Download the receipt PDF of one of my payments',
  })
  @ApiOkResponse({
    description: 'The PDF file, named like RC-2026-0001.pdf',
    content: { 'application/pdf': { schema: { type: 'string', format: 'binary' } } },
  })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: PAYMENT_NOT_FOUND_MESSAGE })
  async download(
    @CurrentUser() user: SessionUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<StreamableFile> {
    const file = await this.receipts.pdfForCustomer(id, user.id);
    return new StreamableFile(file.content, {
      type: 'application/pdf',
      disposition: `attachment; filename="${file.fileName}"`,
    });
  }
}
