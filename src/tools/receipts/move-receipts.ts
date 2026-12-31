import type { PrismaClient } from '../../generated/prisma/client.js';
import type { BucketClient } from '../../uploads/bucket-client.js';
import { buildFileUrl, receiptKeyOf } from '../../uploads/uploads.logic.js';

export type MoveInput = {
  prisma: PrismaClient;
  /** The public photo bucket, where receipts used to go. */
  images: BucketClient;
  /** The private bucket. */
  receipts: BucketClient;
  /** False only counts. */
  apply: boolean;
};

/** `failed` names the expense, or the file when no expense uses it. */
export type MoveResult = { found: number; moved: number; failed: string[] };

type OldExpense = { id: string; number: string; receiptUrl: string; updatedAt: Date };

const CONTENT_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

/**
 * M9-09 AC-6, AC-7: moves every receipt out of the public bucket, also those of
 * archived expenses and those no expense uses any more. The order for each photo
 * is copy, check, save the new address, remove the public copy, so a stop at any
 * point leaves a working photo and the next run continues.
 */
export async function moveReceipts(input: MoveInput): Promise<MoveResult> {
  const expenses = await readExpenses(input);
  const inPublic = await input.images.list('expense/');
  const old = expenses.filter((row) => !row.receiptUrl.startsWith(`${input.receipts.address}/`));
  const keys = new Set([
    ...inPublic.map((file) => file.key),
    ...old.flatMap((row) => receiptKeyOf(row.receiptUrl) ?? []),
  ]);
  const result: MoveResult = { found: keys.size, moved: 0, failed: [] };
  if (!input.apply) return result;

  const sizes = new Map(inPublic.map((file) => [file.key, file.sizeBytes]));
  for (const key of keys) {
    const isThisPhoto = (row: OldExpense) => receiptKeyOf(row.receiptUrl) === key;
    try {
      await moveOne(input, key, sizes.get(key), old.filter(isThisPhoto));
      result.moved += 1;
    } catch {
      const numbers = expenses.filter(isThisPhoto).map((row) => row.number);
      result.failed.push(...(numbers.length > 0 ? numbers : [key]));
    }
  }
  return result;
}

async function readExpenses({ prisma }: MoveInput): Promise<OldExpense[]> {
  const rows = await prisma.expense.findMany({
    where: { receiptUrl: { not: null } },
    select: { id: true, number: true, receiptUrl: true, updatedAt: true },
    orderBy: { number: 'asc' },
  });
  return rows.map((row) => ({ ...row, receiptUrl: row.receiptUrl as string }));
}

/** Copies the photo unless a complete copy is there, and checks the size in the private bucket. */
async function copyPhoto(input: MoveInput, key: string, publicSize: number): Promise<void> {
  const { images, receipts } = input;
  const isComplete = async () => (await receipts.find(key))?.sizeBytes === publicSize;
  if (await isComplete()) return;
  const type = CONTENT_TYPES[key.split('.').at(-1) ?? ''] ?? 'application/octet-stream';
  await receipts.write(key, await images.read(key), type);
  if (!(await isComplete())) throw new Error('the copy is not complete');
}

async function moveOne(
  input: MoveInput,
  key: string,
  publicSize: number | undefined,
  rows: OldExpense[],
): Promise<void> {
  const { prisma, images, receipts } = input;
  if (publicSize !== undefined) await copyPhoto(input, key, publicSize);
  else if ((await receipts.find(key)) === undefined) throw new Error('the photo is nowhere');

  const receiptUrl = buildFileUrl(receipts.address, key);
  for (const row of rows) {
    // Only if nobody changed the receipt meanwhile; "last changed" stays as it was.
    await prisma.expense.updateMany({
      where: { id: row.id, receiptUrl: row.receiptUrl },
      data: { receiptUrl, updatedAt: row.updatedAt },
    });
  }
  if (publicSize !== undefined) await images.remove(key);
}
