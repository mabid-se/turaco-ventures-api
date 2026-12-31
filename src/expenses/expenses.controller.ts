import { Body, Controller, Delete, Get, HttpCode, Patch, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { ItemId } from '../common/readable-id/item-id.decorator.js';
import { FileLinkDto } from '../uploads/dto/file-link.dto.js';
import { PresignUploadResponseDto } from '../uploads/dto/presign-upload-response.dto.js';
import {
  CreateExpenseDto,
  ListExpensesQueryDto,
  PresignReceiptDto,
  UpdateExpenseDto,
} from './dto/expense-request.dto.js';
import { ExpenseDto, ExpenseListDto } from './dto/expense-response.dto.js';
import {
  EXPENSE_NOT_FOUND_MESSAGE,
  NO_RECEIPT_MESSAGE,
  TRIP_RUN_NOT_FOUND_MESSAGE,
} from './expenses.logic.js';
import { ExpensesService } from './expenses.service.js';

const NOT_ALLOWED =
  'Also 403 when operations is not assigned to the run, edits an expense it did not add, or edits after the window';

/** M6-02: what each trip run costs. */
@ApiTags('Admin Expenses')
@Controller('admin')
export class ExpensesController {
  constructor(private readonly expenses: ExpensesService) {}

  @Get('trip-runs/:id/expenses')
  @RequirePermission('expenses:read')
  @ApiOperation({
    operationId: 'listTripRunExpenses',
    summary: `A trip run's expenses, latest first. ${NOT_ALLOWED}`,
  })
  @ApiOkResponse({ type: ExpenseListDto })
  @ApiBadRequestResponse({ description: 'Invalid query parameter' })
  @ApiNotFoundResponse({ description: TRIP_RUN_NOT_FOUND_MESSAGE })
  list(
    @ItemId('tripRun') id: string,
    @Query() query: ListExpensesQueryDto,
    @CurrentUser() user: SessionUser,
  ): Promise<ExpenseListDto> {
    return this.expenses.list(id, query, user);
  }

  @Post('trip-runs/:id/expenses')
  @RequirePermission('expenses:create')
  @ApiOperation({ operationId: 'createExpense', summary: 'Add an expense to a trip run' })
  @ApiCreatedResponse({ type: ExpenseDto })
  @ApiBadRequestResponse({
    description: 'A bad field, an inactive category, a future spentAt or a foreign receipt address',
  })
  @ApiNotFoundResponse({ description: TRIP_RUN_NOT_FOUND_MESSAGE })
  create(
    @ItemId('tripRun') id: string,
    @Body() dto: CreateExpenseDto,
    @CurrentUser() user: SessionUser,
  ): Promise<ExpenseDto> {
    return this.expenses.create(id, dto, user);
  }

  @Post('expenses/receipt-upload')
  @RequirePermission('expenses:create')
  @ApiOperation({
    operationId: 'presignExpenseReceipt',
    summary: 'Get a 5-minute link to upload one receipt photo',
  })
  @ApiCreatedResponse({ type: PresignUploadResponseDto })
  @ApiBadRequestResponse({ description: 'A type other than JPEG, PNG or WebP, or over 5 MB' })
  @ApiServiceUnavailableResponse({ description: 'File storage is not set up on this server' })
  presignReceipt(
    @Body() dto: PresignReceiptDto,
    @CurrentUser() user: SessionUser,
  ): Promise<PresignUploadResponseDto> {
    return this.expenses.presignReceipt(dto, user);
  }

  @Get('expenses/:id')
  @RequirePermission('expenses:read')
  @ApiOperation({ operationId: 'getExpense', summary: `One expense. ${NOT_ALLOWED}` })
  @ApiOkResponse({ type: ExpenseDto })
  @ApiNotFoundResponse({ description: EXPENSE_NOT_FOUND_MESSAGE })
  getOne(@ItemId('expense') id: string, @CurrentUser() user: SessionUser): Promise<ExpenseDto> {
    return this.expenses.findOne(id, user);
  }

  @Get('expenses/:id/receipt')
  @RequirePermission('expenses:read')
  @ApiOperation({
    operationId: 'getExpenseReceipt',
    summary: 'A 5-minute link that shows the receipt photo, for whoever may open the expense',
  })
  @ApiOkResponse({ type: FileLinkDto })
  @ApiNotFoundResponse({ description: `${EXPENSE_NOT_FOUND_MESSAGE}, or: ${NO_RECEIPT_MESSAGE}` })
  @ApiServiceUnavailableResponse({ description: 'File storage is not set up on this server' })
  receipt(@ItemId('expense') id: string, @CurrentUser() user: SessionUser): Promise<FileLinkDto> {
    return this.expenses.receiptLink(id, user);
  }

  @Patch('expenses/:id')
  @RequirePermission('expenses:update')
  @ApiOperation({ operationId: 'updateExpense', summary: `Change an expense. ${NOT_ALLOWED}` })
  @ApiOkResponse({ type: ExpenseDto })
  @ApiBadRequestResponse({ description: 'Empty body, a bad field or an inactive category' })
  @ApiNotFoundResponse({ description: EXPENSE_NOT_FOUND_MESSAGE })
  update(
    @ItemId('expense') id: string,
    @Body() dto: UpdateExpenseDto,
    @CurrentUser() user: SessionUser,
  ): Promise<ExpenseDto> {
    return this.expenses.update(id, dto, user);
  }

  @Delete('expenses/:id')
  @HttpCode(204)
  @RequirePermission('expenses:delete')
  @ApiOperation({ operationId: 'archiveExpense', summary: 'Archive an expense' })
  @ApiNoContentResponse({ description: 'Archived' })
  @ApiNotFoundResponse({ description: EXPENSE_NOT_FOUND_MESSAGE })
  archive(@ItemId('expense') id: string, @CurrentUser() user: SessionUser): Promise<void> {
    return this.expenses.archive(id, user);
  }
}
