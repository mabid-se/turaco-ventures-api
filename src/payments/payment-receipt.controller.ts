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
import {
  PaymentWhatsappTextDto,
  PaymentWhatsappTextQueryDto,
} from './dto/payment-whatsapp-text.dto.js';
import { PaymentReceiptService } from './payment-receipt.service.js';
import { PAYMENT_NOT_FOUND_MESSAGE } from './payments.logic.js';

const SALES_SCOPE = 'Sales sees only runs made from quotations of leads assigned to them';

/**
 * M6-04: the receipt PDF and WhatsApp text, kept out of PaymentsController as
 * the quotation PDF is. Same read permission as the payment itself (Q1 A).
 */
@ApiTags('Admin Payments')
@Controller('admin/payments')
export class PaymentReceiptController {
  constructor(private readonly receipts: PaymentReceiptService) {}

  @Get(':id/receipt')
  @RequirePermission('payments:read')
  @ApiOperation({
    operationId: 'getPaymentReceipt',
    summary: `Download the branded receipt PDF of a saved payment. ${SALES_SCOPE}.`,
  })
  @ApiOkResponse({
    description: 'The PDF file, named like RC-2026-0001.pdf',
    content: { 'application/pdf': { schema: { type: 'string', format: 'binary' } } },
  })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: PAYMENT_NOT_FOUND_MESSAGE })
  async download(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<StreamableFile> {
    const file = await this.receipts.pdf(id, user);
    return new StreamableFile(file.content, {
      type: 'application/pdf',
      disposition: `attachment; filename="${file.fileName}"`,
    });
  }

  @Get(':id/whatsapp-text')
  @RequirePermission('payments:read')
  @ApiOperation({
    operationId: 'getPaymentWhatsappText',
    summary: `A ready-to-paste WhatsApp receipt message, in English or Urdu. ${SALES_SCOPE}.`,
  })
  @ApiOkResponse({ type: PaymentWhatsappTextDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id, or lang not en or ur' })
  @ApiNotFoundResponse({ description: PAYMENT_NOT_FOUND_MESSAGE })
  getText(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: PaymentWhatsappTextQueryDto,
    @CurrentUser() user: SessionUser,
  ): Promise<PaymentWhatsappTextDto> {
    return this.receipts.whatsappText(id, query.lang ?? 'en', user);
  }
}
