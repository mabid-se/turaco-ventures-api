/**
 * Rules for the vendor bank account list (M3-01b). Pure: no Nest, no Prisma,
 * no I/O.
 *
 * A vendor is paid at one of these rows: a bank account (account number or
 * IBAN) or a mobile wallet saved with the same fields. `PUT` means "here is the
 * whole list": the saved list is made to match it, and rows left out are
 * archived rather than deleted.
 */

import type { VendorFieldIssue } from './vendors.logic.js';
import { normalizeOptionalText } from './vendors.logic.js';

/** The most accounts one vendor may have. */
export const MAX_BANK_ACCOUNTS = 10;

/** Text limits from the API contract, in characters. */
export const BANK_ACCOUNT_TEXT_LIMITS = {
  bankName: 100,
  accountTitle: 120,
  branch: 100,
  notes: 500,
} as const;

export const BANK_ACCOUNT_LIST_REQUIRED_MESSAGE = 'Send the bank accounts list';
export const BANK_ACCOUNT_TOO_MANY_MESSAGE = `A vendor can have at most ${String(MAX_BANK_ACCOUNTS)} bank accounts`;
export const BANK_ACCOUNT_BANK_NAME_REQUIRED_MESSAGE = 'Bank name is required';
export const BANK_ACCOUNT_NUMBER_REQUIRED_MESSAGE = 'Account number is required';
export const BANK_ACCOUNT_TITLE_REQUIRED_MESSAGE = 'Account title is required';
export const BANK_ACCOUNT_NUMBER_FORMAT_MESSAGE =
  'Account number must be 6 to 34 letters or digits';
export const BANK_ACCOUNT_DUPLICATE_MESSAGE = 'This account number is listed twice';
export const BANK_ACCOUNT_UNKNOWN_MESSAGE = 'This bank account does not belong to this vendor';

/** A cleaned account number is 6 to 34 letters or digits. */
const CLEANED_ACCOUNT_NUMBER = /^[A-Z0-9]{6,34}$/;

/** What one row of a `PUT` body may carry. */
export type VendorBankAccountInput = {
  id?: string | null;
  bankName?: string | null;
  accountNumber?: string | null;
  accountTitle?: string | null;
  branch?: string | null;
  notes?: string | null;
};

/** One cleaned row, ready to be saved. `id` is null for a new account. */
export type VendorBankAccountWriteData = {
  id: string | null;
  bankName: string;
  accountNumber: string;
  accountTitle: string;
  branch: string | null;
  notes: string | null;
};

/** A row without its id: the values written to the database. */
export type VendorBankAccountValues = Omit<VendorBankAccountWriteData, 'id'>;

export type BankAccountWriteResult =
  { ok: true; data: VendorBankAccountWriteData[] } | { ok: false; issues: VendorFieldIssue[] };

export type BankAccountPlan = {
  updates: Array<{ id: string; sortOrder: number; data: VendorBankAccountValues }>;
  adds: Array<{ sortOrder: number; data: VendorBankAccountValues }>;
  archiveIds: string[];
  counts: { updated: number; added: number; archived: number };
};

export type BankAccountPlanResult =
  { ok: true; plan: BankAccountPlan } | { ok: false; issues: VendorFieldIssue[] };

type FieldResult<T> = { ok: true; value: T } | { ok: false; issue: VendorFieldIssue };
type RowResult =
  { ok: true; value: VendorBankAccountWriteData } | { ok: false; issues: VendorFieldIssue[] };

/**
 * Spaces and dashes are ignored and letters are upper-cased, so
 * `PK36 MEZN 0001 2345 6789 0123` and `pk36-mezn-0001234567890123` are the same
 * account and a wallet number `0300 1234567` becomes `03001234567`.
 */
export function cleanAccountNumber(value: string): string {
  return value.replace(/[\s-]/g, '').toUpperCase();
}

function isBlank(value: string | null | undefined): boolean {
  return value === null || value === undefined || value.trim().length === 0;
}

function tooLong(field: string, value: string, limit: number): VendorFieldIssue | null {
  return value.length > limit
    ? {
        field,
        message: `${field.split('.').pop() ?? field} must be at most ${String(limit)} characters`,
      }
    : null;
}

function readText(
  field: string,
  value: string | null | undefined,
  limit: number,
  requiredMessage: string,
): FieldResult<string> {
  if (isBlank(value)) {
    return { ok: false, issue: { field, message: requiredMessage } };
  }
  const text = (value ?? '').trim();
  const issue = tooLong(field, text, limit);
  return issue === null ? { ok: true, value: text } : { ok: false, issue };
}

function readOptionalText(
  field: string,
  value: string | null | undefined,
  limit: number,
): FieldResult<string | null> {
  const text = normalizeOptionalText(value);
  if (text === null) {
    return { ok: true, value: null };
  }
  const issue = tooLong(field, text, limit);
  return issue === null ? { ok: true, value: text } : { ok: false, issue };
}

function readAccountNumber(field: string, value: string | null | undefined): FieldResult<string> {
  if (isBlank(value)) {
    return { ok: false, issue: { field, message: BANK_ACCOUNT_NUMBER_REQUIRED_MESSAGE } };
  }
  const cleaned = cleanAccountNumber(value ?? '');
  return CLEANED_ACCOUNT_NUMBER.test(cleaned)
    ? { ok: true, value: cleaned }
    : { ok: false, issue: { field, message: BANK_ACCOUNT_NUMBER_FORMAT_MESSAGE } };
}

/** An id is kept as sent; anything that is not an active account is refused later. */
function readId(value: string | null | undefined): string | null {
  return isBlank(value) ? null : (value ?? '').trim();
}

function readRow(prefix: string, input: VendorBankAccountInput): RowResult {
  const bankName = readText(
    `${prefix}.bankName`,
    input.bankName,
    BANK_ACCOUNT_TEXT_LIMITS.bankName,
    BANK_ACCOUNT_BANK_NAME_REQUIRED_MESSAGE,
  );
  const number = readAccountNumber(`${prefix}.accountNumber`, input.accountNumber);
  const title = readText(
    `${prefix}.accountTitle`,
    input.accountTitle,
    BANK_ACCOUNT_TEXT_LIMITS.accountTitle,
    BANK_ACCOUNT_TITLE_REQUIRED_MESSAGE,
  );
  const branch = readOptionalText(
    `${prefix}.branch`,
    input.branch,
    BANK_ACCOUNT_TEXT_LIMITS.branch,
  );
  const notes = readOptionalText(`${prefix}.notes`, input.notes, BANK_ACCOUNT_TEXT_LIMITS.notes);

  if (!bankName.ok || !number.ok || !title.ok || !branch.ok || !notes.ok) {
    const results = [bankName, number, title, branch, notes];
    const issues = results.flatMap((result) => (result.ok ? [] : [result.issue]));
    return { ok: false, issues };
  }

  return {
    ok: true,
    value: {
      id: readId(input.id),
      bankName: bankName.value,
      accountNumber: number.value,
      accountTitle: title.value,
      branch: branch.value,
      notes: notes.value,
    },
  };
}

/** The same cleaned number twice in one list: the later rows carry the error. */
function findDuplicateIssues(rows: readonly VendorBankAccountWriteData[]): VendorFieldIssue[] {
  const seen = new Set<string>();
  const issues: VendorFieldIssue[] = [];
  rows.forEach((row, index) => {
    if (seen.has(row.accountNumber)) {
      issues.push({
        field: `bankAccounts.${String(index)}.accountNumber`,
        message: BANK_ACCOUNT_DUPLICATE_MESSAGE,
      });
    }
    seen.add(row.accountNumber);
  });
  return issues;
}

/** Every problem in a `PUT` body, in row order; empty when it may be saved. */
export function buildBankAccountWriteData(input: unknown): BankAccountWriteResult {
  if (!Array.isArray(input)) {
    return {
      ok: false,
      issues: [{ field: 'bankAccounts', message: BANK_ACCOUNT_LIST_REQUIRED_MESSAGE }],
    };
  }
  if (input.length > MAX_BANK_ACCOUNTS) {
    return {
      ok: false,
      issues: [{ field: 'bankAccounts', message: BANK_ACCOUNT_TOO_MANY_MESSAGE }],
    };
  }

  const rows: VendorBankAccountWriteData[] = [];
  const issues: VendorFieldIssue[] = [];
  input.forEach((item: VendorBankAccountInput, index) => {
    const result = readRow(`bankAccounts.${String(index)}`, item);
    if (result.ok) {
      rows.push(result.value);
    } else {
      issues.push(...result.issues);
    }
  });

  if (issues.length === 0) {
    issues.push(...findDuplicateIssues(rows));
  }
  return issues.length > 0 ? { ok: false, issues } : { ok: true, data: rows };
}

/**
 * Split the sent list against the vendor's active rows: update the rows whose
 * id was sent, add the rows without one, archive the active rows left out.
 * `sortOrder` is the list position, so the first row stays the default account.
 */
export function planBankAccountReplace(
  savedIds: readonly string[],
  rows: readonly VendorBankAccountWriteData[],
): BankAccountPlanResult {
  const active = new Set(savedIds);
  const sentIds = new Set<string>();
  const updates: BankAccountPlan['updates'] = [];
  const adds: BankAccountPlan['adds'] = [];
  const issues: VendorFieldIssue[] = [];

  rows.forEach((row, index) => {
    const { id, ...data } = row;
    if (id === null) {
      adds.push({ sortOrder: index, data });
      return;
    }
    if (!active.has(id)) {
      issues.push({
        field: `bankAccounts.${String(index)}.id`,
        message: BANK_ACCOUNT_UNKNOWN_MESSAGE,
      });
      return;
    }
    sentIds.add(id);
    updates.push({ id, sortOrder: index, data });
  });

  if (issues.length > 0) {
    return { ok: false, issues };
  }

  const archiveIds = savedIds.filter((id) => !sentIds.has(id));
  return {
    ok: true,
    plan: {
      updates,
      adds,
      archiveIds,
      counts: { updated: updates.length, added: adds.length, archived: archiveIds.length },
    },
  };
}
