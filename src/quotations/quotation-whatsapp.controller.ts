import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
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
  QuotationWhatsappTextDto,
  QuotationWhatsappTextQueryDto,
} from './dto/quotation-whatsapp-text.dto.js';
import { QuotationWhatsappService } from './quotation-whatsapp.service.js';
import { QUOTATION_NOT_FOUND_MESSAGE } from './quotations.logic.js';

/**
 * M4-07: the WhatsApp text, kept out of AdminQuotationsController so that file
 * stays inside its size limit. Same path prefix and the same read permission as the PDF.
 */
@ApiTags('Admin Quotations')
@Controller('admin/quotations')
export class QuotationWhatsappController {
  constructor(private readonly whatsapp: QuotationWhatsappService) {}

  @Get(':id/whatsapp-text')
  @RequirePermission('quotations:read')
  @ApiOperation({
    operationId: 'getQuotationWhatsappText',
    summary: 'A ready-to-paste WhatsApp message for a saved quotation, in English or Urdu',
  })
  @ApiOkResponse({ type: QuotationWhatsappTextDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id, or lang not en or ur' })
  @ApiNotFoundResponse({ description: QUOTATION_NOT_FOUND_MESSAGE })
  getText(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: QuotationWhatsappTextQueryDto,
    @CurrentUser() user: SessionUser,
  ): Promise<QuotationWhatsappTextDto> {
    return this.whatsapp.text(id, query.lang ?? 'en', user);
  }
}
