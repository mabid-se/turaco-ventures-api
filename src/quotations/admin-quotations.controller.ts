import {
  Body,
  Controller,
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
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { LEAD_NOT_FOUND_MESSAGE } from '../leads/leads.logic.js';
import { ChangeQuotationStatusDto } from './dto/change-quotation-status.dto.js';
import { ListQuotationsQueryDto } from './dto/list-quotations-query.dto.js';
import { CreateQuotationDto, UpdateQuotationDto } from './dto/quotation-input.dto.js';
import {
  QuotationDetailDto,
  QuotationListResponseDto,
  QuotationPreviewDto,
} from './dto/quotation-response.dto.js';
import { QuotationStatusService } from './quotation-status.service.js';
import {
  NOT_DRAFT_MESSAGE,
  QUOTATION_NOT_FOUND_MESSAGE,
  STATUS_CHOICE_MESSAGE,
} from './quotations.logic.js';
import { QuotationsService } from './quotations.service.js';

const BAD_LINES = 'A wrong field, an archived or unknown choice, or a pricing refusal';

@ApiTags('Admin Quotations')
@Controller('admin/quotations')
export class AdminQuotationsController {
  constructor(
    private readonly quotations: QuotationsService,
    private readonly statuses: QuotationStatusService,
  ) {}

  @Get()
  @RequirePermission('quotations:read')
  @ApiOperation({ operationId: 'listQuotations', summary: 'List quotations, newest first' })
  @ApiOkResponse({ type: QuotationListResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid query parameter' })
  list(
    @Query() query: ListQuotationsQueryDto,
    @CurrentUser() user: SessionUser,
  ): Promise<QuotationListResponseDto> {
    return this.quotations.findAll(query, user);
  }

  @Post('preview')
  @HttpCode(200)
  @RequirePermission('quotations:create')
  @ApiOperation({
    operationId: 'previewQuotation',
    summary: 'Price the lines without saving anything (live totals in the builder)',
  })
  @ApiOkResponse({ type: QuotationPreviewDto })
  @ApiBadRequestResponse({ description: BAD_LINES })
  @ApiNotFoundResponse({ description: LEAD_NOT_FOUND_MESSAGE })
  preview(
    @Body() dto: CreateQuotationDto,
    @CurrentUser() user: SessionUser,
  ): Promise<QuotationPreviewDto> {
    return this.quotations.preview(dto, user);
  }

  @Post()
  @RequirePermission('quotations:create')
  @ApiOperation({ operationId: 'createQuotation', summary: 'Save a draft quotation for a lead' })
  @ApiCreatedResponse({ type: QuotationDetailDto })
  @ApiBadRequestResponse({ description: BAD_LINES })
  @ApiNotFoundResponse({ description: LEAD_NOT_FOUND_MESSAGE })
  create(
    @Body() dto: CreateQuotationDto,
    @CurrentUser() user: SessionUser,
  ): Promise<QuotationDetailDto> {
    return this.quotations.create(dto, user);
  }

  @Get(':id')
  @RequirePermission('quotations:read')
  @ApiOperation({ operationId: 'getQuotation', summary: 'One quotation with its lines' })
  @ApiOkResponse({ type: QuotationDetailDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: QUOTATION_NOT_FOUND_MESSAGE })
  getOne(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<QuotationDetailDto> {
    return this.quotations.findOne(id, user);
  }

  @Patch(':id')
  @RequirePermission('quotations:update')
  @ApiOperation({
    operationId: 'updateQuotation',
    summary: 'Change a draft; sent items replace every line and are priced again',
  })
  @ApiOkResponse({ type: QuotationDetailDto })
  @ApiBadRequestResponse({ description: BAD_LINES })
  @ApiNotFoundResponse({ description: QUOTATION_NOT_FOUND_MESSAGE })
  @ApiConflictResponse({ description: NOT_DRAFT_MESSAGE })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateQuotationDto,
    @CurrentUser() user: SessionUser,
  ): Promise<QuotationDetailDto> {
    return this.quotations.update(id, dto, user);
  }

  @Patch(':id/status')
  @RequirePermission('quotations:update')
  @ApiOperation({
    operationId: 'changeQuotationStatus',
    summary: 'Mark a draft as sent, or a sent quotation as accepted or rejected',
  })
  @ApiOkResponse({ type: QuotationDetailDto })
  @ApiBadRequestResponse({ description: STATUS_CHOICE_MESSAGE })
  @ApiNotFoundResponse({ description: QUOTATION_NOT_FOUND_MESSAGE })
  @ApiConflictResponse({ description: 'A change the current status does not allow' })
  changeStatus(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ChangeQuotationStatusDto,
    @CurrentUser() user: SessionUser,
  ): Promise<QuotationDetailDto> {
    return this.statuses.change(id, dto.status, user);
  }

  @Post(':id/duplicate')
  @RequirePermission('quotations:create')
  @ApiOperation({
    operationId: 'duplicateQuotation',
    summary: 'Copy a quotation into a new draft with its own number and the same prices',
  })
  @ApiCreatedResponse({ type: QuotationDetailDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({
    description: `${QUOTATION_NOT_FOUND_MESSAGE} / ${LEAD_NOT_FOUND_MESSAGE}`,
  })
  duplicate(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<QuotationDetailDto> {
    return this.quotations.duplicate(id, user);
  }
}
