import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  CreateExpenseCategoryDto,
  ExpenseCategoryDto,
  ExpenseCategoryListDto,
  ListExpenseCategoriesQueryDto,
  UpdateExpenseCategoryDto,
} from './dto/expense-category.dto.js';
import {
  CATEGORY_NAME_TAKEN_MESSAGE,
  CATEGORY_NOT_FOUND_MESSAGE,
  NOTHING_TO_CHANGE_MESSAGE,
} from './expenses.logic.js';

const CATEGORY_SELECT = { id: true, name: true, isActive: true } as const;

/** The database refuses a second name in any case (an index on lower(name)). */
function isNameClash(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/** M6-02: the editable list of expense categories. Never deleted, only deactivated. */
@Injectable()
export class ExpenseCategoriesService {
  private readonly logger = new Logger(ExpenseCategoriesService.name);

  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListExpenseCategoriesQueryDto): Promise<ExpenseCategoryListDto> {
    const data = await this.prisma.expenseCategory.findMany({
      where: query.active === undefined ? {} : { isActive: query.active },
      select: CATEGORY_SELECT,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return { data };
  }

  async create(dto: CreateExpenseCategoryDto, actor: SessionUser): Promise<ExpenseCategoryDto> {
    try {
      const row = await this.prisma.expenseCategory.create({
        data: { name: dto.name },
        select: CATEGORY_SELECT,
      });
      this.logger.log(`Expense category created id=${row.id} by=${actor.id}`);
      return row;
    } catch (error) {
      throw isNameClash(error) ? new ConflictException(CATEGORY_NAME_TAKEN_MESSAGE) : error;
    }
  }

  async update(
    id: string,
    dto: UpdateExpenseCategoryDto,
    actor: SessionUser,
  ): Promise<ExpenseCategoryDto> {
    if (dto.name === undefined && dto.isActive === undefined) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: [{ field: 'name', message: NOTHING_TO_CHANGE_MESSAGE }],
      });
    }
    const found = await this.prisma.expenseCategory.findUnique({
      where: { id },
      select: { id: true },
    });
    if (found === null) {
      throw new NotFoundException(CATEGORY_NOT_FOUND_MESSAGE);
    }
    try {
      const row = await this.prisma.expenseCategory.update({
        where: { id },
        data: { name: dto.name, isActive: dto.isActive },
        select: CATEGORY_SELECT,
      });
      this.logger.log(`Expense category updated id=${id} by=${actor.id}`);
      return row;
    } catch (error) {
      throw isNameClash(error) ? new ConflictException(CATEGORY_NAME_TAKEN_MESSAGE) : error;
    }
  }
}
