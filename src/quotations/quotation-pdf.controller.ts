import { Controller, Get, Param, ParseUUIDPipe, StreamableFile } from '@nestjs/common';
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
import { QuotationPdfService } from './quotation-pdf.service.js';
import { QUOTATION_NOT_FOUND_MESSAGE } from './quotations.logic.js';

/**
 * M4-05: the quotation PDF, kept out of AdminQuotationsController so that file
 * stays inside its size limit. Same path prefix and the same read permission.
 */
@ApiTags('Admin Quotations')
@Controller('admin/quotations')
export class QuotationPdfController {
  constructor(private readonly pdfs: QuotationPdfService) {}

  @Get(':id/pdf')
  @RequirePermission('quotations:read')
  @ApiOperation({
    operationId: 'getQuotationPdf',
    summary: 'Download the branded PDF of a saved quotation (no cost data)',
  })
  @ApiOkResponse({
    description: 'The PDF file, named like QT-2026-0001.pdf',
    content: { 'application/pdf': { schema: { type: 'string', format: 'binary' } } },
  })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: QUOTATION_NOT_FOUND_MESSAGE })
  async download(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<StreamableFile> {
    const file = await this.pdfs.download(id, user);
    return new StreamableFile(file.content, {
      type: 'application/pdf',
      disposition: `attachment; filename="${file.fileName}"`,
    });
  }
}
