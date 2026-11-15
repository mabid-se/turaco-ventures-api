import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ReplaceVendorBankAccountsDto } from './dto/replace-vendor-bank-accounts.dto.js';
import type { VendorBankAccountListResponseDto } from './dto/vendor-bank-account-response.dto.js';
import type { BankAccountPlan } from './vendor-bank-accounts.logic.js';
import { buildBankAccountWriteData, planBankAccountReplace } from './vendor-bank-accounts.logic.js';
import { BANK_ACCOUNT_SELECT, toVendorBankAccount } from './vendor.mapper.js';
import type { VendorFieldIssue } from './vendors.logic.js';
import { VENDOR_NOT_FOUND_MESSAGE } from './vendors.logic.js';

function validationError(issues: VendorFieldIssue[]): BadRequestException {
  return new BadRequestException({ message: 'Validation failed', errors: issues });
}

/** The list is a short display order: the first account is the default one. */
const ACCOUNT_ORDER = [{ sortOrder: 'asc' }, { createdAt: 'asc' }] as const;

/**
 * Reading and replacing the places a vendor is paid. A `PUT` is "here is the
 * whole list": rows sent with an id are updated, rows without one are added,
 * and active rows left out are archived, all in one transaction.
 */
@Injectable()
export class VendorBankAccountsService {
  private readonly logger = new Logger(VendorBankAccountsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async list(vendorId: string): Promise<VendorBankAccountListResponseDto> {
    await this.ensureActiveVendor(vendorId);
    return { data: await this.loadActive(vendorId) };
  }

  async replace(
    vendorId: string,
    dto: ReplaceVendorBankAccountsDto,
    actor: SessionUser,
  ): Promise<VendorBankAccountListResponseDto> {
    const built = buildBankAccountWriteData(dto.bankAccounts);
    if (!built.ok) {
      throw validationError(built.issues);
    }

    const result = await this.prisma.$transaction(async (tx) => {
      await this.ensureActiveVendor(vendorId, tx);
      const savedIds = await this.loadActiveIds(tx, vendorId);

      const planned = planBankAccountReplace(savedIds, built.data);
      if (!planned.ok) {
        throw validationError(planned.issues);
      }

      await this.applyPlan(tx, vendorId, planned.plan);
      const rows = await tx.vendorBankAccount.findMany({
        where: { vendorId, deletedAt: null },
        select: BANK_ACCOUNT_SELECT,
        orderBy: [...ACCOUNT_ORDER],
      });
      return { rows, counts: planned.plan.counts };
    });

    const { counts } = result;
    this.logger.log(
      `Vendor bank accounts replaced vendorId=${vendorId} updated=${String(counts.updated)} added=${String(counts.added)} archived=${String(counts.archived)} by=${actor.id}`,
    );
    return { data: result.rows.map((row) => toVendorBankAccount(row)) };
  }

  /** Step 1 and 3 of the spec: unknown and archived vendors both answer 404. */
  private async ensureActiveVendor(vendorId: string, tx?: Prisma.TransactionClient): Promise<void> {
    const client = tx ?? this.prisma;
    const vendor = await client.vendor.findFirst({
      where: { id: vendorId, deletedAt: null },
      select: { id: true },
    });
    if (vendor === null) {
      throw new NotFoundException(VENDOR_NOT_FOUND_MESSAGE);
    }
  }

  private async loadActiveIds(tx: Prisma.TransactionClient, vendorId: string): Promise<string[]> {
    const rows = await tx.vendorBankAccount.findMany({
      where: { vendorId, deletedAt: null },
      select: { id: true },
      orderBy: [...ACCOUNT_ORDER],
    });
    return rows.map((row) => row.id);
  }

  private async loadActive(vendorId: string) {
    return this.prisma.vendorBankAccount.findMany({
      where: { vendorId, deletedAt: null },
      select: BANK_ACCOUNT_SELECT,
      orderBy: [...ACCOUNT_ORDER],
    });
  }

  /** Updates keep their id (M6 can point at the account we paid), adds get one. */
  private async applyPlan(
    tx: Prisma.TransactionClient,
    vendorId: string,
    plan: BankAccountPlan,
  ): Promise<void> {
    for (const update of plan.updates) {
      await tx.vendorBankAccount.update({
        where: { id: update.id, vendorId, deletedAt: null },
        data: { ...update.data, sortOrder: update.sortOrder },
      });
    }

    if (plan.adds.length > 0) {
      await tx.vendorBankAccount.createMany({
        data: plan.adds.map((add) => ({ ...add.data, vendorId, sortOrder: add.sortOrder })),
      });
    }

    if (plan.archiveIds.length > 0) {
      // Soft delete only: the rows stay for the history M6 will build on.
      await tx.vendorBankAccount.updateMany({
        where: { id: { in: plan.archiveIds }, vendorId, deletedAt: null },
        data: { deletedAt: new Date() },
      });
    }
  }
}
