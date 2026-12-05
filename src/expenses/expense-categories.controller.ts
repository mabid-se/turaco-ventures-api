import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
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
import {
  CreateExpenseCategoryDto,
  ExpenseCategoryDto,
  ExpenseCategoryListDto,
  ListExpenseCategoriesQueryDto,
  UpdateExpenseCategoryDto,
} from './dto/expense-category.dto.js';
import { ExpenseCategoriesService } from './expense-categories.service.js';
import { CATEGORY_NAME_TAKEN_MESSAGE, CATEGORY_NOT_FOUND_MESSAGE } from './expenses.logic.js';

/** M6-02: the expense categories accounts keep. */
@ApiTags('Admin Expenses')
@Controller('admin/expense-categories')
export class ExpenseCategoriesController {
  constructor(private readonly categories: ExpenseCategoriesService) {}

  @Get()
  @RequirePermission('expense-categories:read')
  @ApiOperation({ operationId: 'listExpenseCategories', summary: 'Expense categories by name' })
  @ApiOkResponse({ type: ExpenseCategoryListDto })
  @ApiBadRequestResponse({ description: 'active is not true or false' })
  list(@Query() query: ListExpenseCategoriesQueryDto): Promise<ExpenseCategoryListDto> {
    return this.categories.list(query);
  }

  @Post()
  @RequirePermission('expense-categories:create')
  @ApiOperation({ operationId: 'createExpenseCategory', summary: 'Add an expense category' })
  @ApiCreatedResponse({ type: ExpenseCategoryDto })
  @ApiBadRequestResponse({ description: 'A name shorter than 2 or longer than 40 characters' })
  @ApiConflictResponse({ description: CATEGORY_NAME_TAKEN_MESSAGE })
  create(
    @Body() dto: CreateExpenseCategoryDto,
    @CurrentUser() user: SessionUser,
  ): Promise<ExpenseCategoryDto> {
    return this.categories.create(dto, user);
  }

  @Patch(':id')
  @RequirePermission('expense-categories:update')
  @ApiOperation({
    operationId: 'updateExpenseCategory',
    summary: 'Rename, deactivate or reactivate a category',
  })
  @ApiOkResponse({ type: ExpenseCategoryDto })
  @ApiBadRequestResponse({ description: 'Empty body, a bad name or a non-UUID id' })
  @ApiNotFoundResponse({ description: CATEGORY_NOT_FOUND_MESSAGE })
  @ApiConflictResponse({ description: CATEGORY_NAME_TAKEN_MESSAGE })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateExpenseCategoryDto,
    @CurrentUser() user: SessionUser,
  ): Promise<ExpenseCategoryDto> {
    return this.categories.update(id, dto, user);
  }
}
