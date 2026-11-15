import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { Prisma, type VendorType } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateVendorDto } from './dto/create-vendor.dto.js';
import {
  DEFAULT_VENDOR_PAGE,
  DEFAULT_VENDOR_PAGE_SIZE,
  type ListVendorsQueryDto,
} from './dto/list-vendors-query.dto.js';
import type { UpdateVendorDto } from './dto/update-vendor.dto.js';
import type { VendorDetailResponseDto, VendorListResponseDto } from './dto/vendor-response.dto.js';
import { buildVendorListWhere } from './vendor-filters.js';
import {
  VENDOR_DETAIL_SELECT,
  VENDOR_LIST_SELECT,
  VENDOR_SNAPSHOT_SELECT,
  toVendorDetail,
  toVendorListItem,
  type VendorSnapshotRow,
} from './vendor.mapper.js';
import {
  VENDOR_NOT_FOUND_MESSAGE,
  buildCreateVendorData,
  buildUpdateVendorData,
  describeVendorChange,
  formatVendorCode,
  type VendorFieldIssue,
  type VendorUpdateData,
  type VendorWriteData,
} from './vendors.logic.js';

function validationError(issues: VendorFieldIssue[]): BadRequestException {
  return new BadRequestException({ message: 'Validation failed', errors: issues });
}

/** The logic module owns plain string types; Prisma owns the enum. Same values. */
function toCreateData(data: VendorWriteData): Prisma.VendorCreateInput {
  return { ...data, types: data.types as VendorType[] };
}

function toUpdateData(data: VendorUpdateData): Prisma.VendorUpdateInput {
  const { types, ...rest } = data;
  return types === undefined ? rest : { ...rest, types: types as VendorType[] };
}

/** The list is an address book: A to Z, any case (the column collation decides). */
const NAME_ORDER = [{ name: 'asc' }, { id: 'asc' }] as const;

@Injectable()
export class VendorsService {
  private readonly logger = new Logger(VendorsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListVendorsQueryDto): Promise<VendorListResponseDto> {
    const where = buildVendorListWhere(query);
    const page = query.page ?? DEFAULT_VENDOR_PAGE;
    const pageSize = query.pageSize ?? DEFAULT_VENDOR_PAGE_SIZE;

    // One read transaction, so `total` and `data` always agree.
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.vendor.count({ where }),
      this.prisma.vendor.findMany({
        where,
        select: VENDOR_LIST_SELECT,
        orderBy: [...NAME_ORDER],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return { data: rows.map((row) => toVendorListItem(row)), meta: { page, pageSize, total } };
  }

  async findOne(id: string): Promise<VendorDetailResponseDto> {
    const row = await this.prisma.vendor.findFirst({
      where: { id, deletedAt: null },
      select: VENDOR_DETAIL_SELECT,
    });
    if (row === null) {
      throw new NotFoundException(VENDOR_NOT_FOUND_MESSAGE);
    }
    return toVendorDetail(row);
  }

  async create(dto: CreateVendorDto, actor: SessionUser): Promise<VendorDetailResponseDto> {
    const result = buildCreateVendorData(dto);
    if (!result.ok) {
      throw validationError(result.issues);
    }

    // `code_number` comes from a database sequence, so parallel saves never
    // share a code and no transaction is needed.
    const row = await this.prisma.vendor.create({
      data: toCreateData(result.data),
      select: VENDOR_DETAIL_SELECT,
    });

    this.logger.log(this.createdLogLine(row.id, row.codeNumber, row.types, actor));
    return toVendorDetail(row);
  }

  async update(
    id: string,
    dto: UpdateVendorDto,
    actor: SessionUser,
  ): Promise<VendorDetailResponseDto> {
    const result = buildUpdateVendorData(dto);
    if (!result.ok) {
      throw validationError(result.issues);
    }

    const current = await this.loadSnapshot(id);
    const row = await this.writeRow(id, toUpdateData(result.data));

    const changed = describeVendorChange(current, row);
    if (changed.length > 0) {
      this.logger.log(`Vendor updated vendorId=${id} fields=<${changed.join(',')}> by=${actor.id}`);
    }
    return toVendorDetail(row);
  }

  async archive(id: string, actor: SessionUser): Promise<VendorDetailResponseDto> {
    // Soft delete: the row, its code and its hotel/vehicle links all stay.
    const row = await this.writeRow(id, { deletedAt: new Date() });
    this.logger.log(`Vendor archived vendorId=${id} by=${actor.id}`);
    return toVendorDetail(row);
  }

  /** `deleted_at IS NULL` is part of the write, so an archived row is never changed. */
  private async writeRow(id: string, data: Prisma.VendorUpdateInput) {
    try {
      return await this.prisma.vendor.update({
        where: { id, deletedAt: null },
        data,
        select: VENDOR_DETAIL_SELECT,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new NotFoundException(VENDOR_NOT_FOUND_MESSAGE);
      }
      throw error;
    }
  }

  private async loadSnapshot(id: string): Promise<VendorSnapshotRow> {
    const row = await this.prisma.vendor.findFirst({
      where: { id, deletedAt: null },
      select: VENDOR_SNAPSHOT_SELECT,
    });
    if (row === null) {
      throw new NotFoundException(VENDOR_NOT_FOUND_MESSAGE);
    }
    return row;
  }

  /** Ids, the code and enum values only: never a contact name, phone, address or note. */
  private createdLogLine(
    id: string,
    codeNumber: number,
    types: readonly string[],
    actor: SessionUser,
  ): string {
    const code = formatVendorCode(codeNumber);
    return `Vendor created vendorId=${id} code=${code} types=<${types.join(',')}> by=${actor.id}`;
  }
}
