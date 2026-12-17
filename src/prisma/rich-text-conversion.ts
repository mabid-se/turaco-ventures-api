import { Logger } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { convertRichTextValue } from '../common/rich-text/rich-text.logic.js';
import { type Prisma, PrismaClient } from '../generated/prisma/client.js';
import { resolveSeedUrl } from './seed.js';

/**
 * `npm run db:convert-rich-text` (spec M7-11 AC-7): turns the Markdown saved by the old editor into HTML, once per
 * database. Values that are already HTML or empty are left, so a second run changes nothing. One transaction per
 * table; logs carry counts only, never the text.
 */
const logger = new Logger('RichTextConversion');

type Row = { id: string; value: string };
export type ConversionResult = Record<'destinations' | 'trips' | 'vehicles' | 'tripDays', number>;

/** The rows whose value changes, with the new HTML. */
function changes(rows: Row[]): Row[] {
  return rows.flatMap((row) => {
    const html = convertRichTextValue(row.value);
    return html === null ? [] : [{ id: row.id, value: html }];
  });
}

/**
 * Prisma ends a transaction after 5 seconds by default; over the network to Neon, one update takes about a tenth of
 * a second, so a table with many rows needs longer (bug, December 18th, 2026). Ten minutes is far more than enough.
 */
const TRANSACTION_TIMEOUT_MS = 10 * 60_000;

type Update = (tx: Prisma.TransactionClient, row: Row) => Promise<unknown>;

/** Saves one table's changes in one transaction, so a table converts fully or not at all. */
async function save(client: PrismaClient, todo: Row[], update: Update): Promise<number> {
  if (todo.length === 0) return 0;
  await client.$transaction(
    async (tx) => {
      for (const row of todo) await update(tx, row);
    },
    { maxWait: 30_000, timeout: TRANSACTION_TIMEOUT_MS },
  );
  return todo.length;
}

async function convertDestinations(client: PrismaClient): Promise<number> {
  const rows = await client.destination.findMany({ select: { id: true, description: true } });
  const todo = changes(rows.map((row) => ({ id: row.id, value: row.description })));
  return save(client, todo, (tx, row) =>
    tx.destination.update({ where: { id: row.id }, data: { description: row.value } }),
  );
}

async function convertTrips(client: PrismaClient): Promise<number> {
  const rows = await client.trip.findMany({ select: { id: true, description: true } });
  const todo = changes(rows.map((row) => ({ id: row.id, value: row.description })));
  return save(client, todo, (tx, row) =>
    tx.trip.update({ where: { id: row.id }, data: { description: row.value } }),
  );
}

async function convertVehicles(client: PrismaClient): Promise<number> {
  const rows = await client.vehicle.findMany({ select: { id: true, description: true } });
  const todo = changes(rows.map((row) => ({ id: row.id, value: row.description })));
  return save(client, todo, (tx, row) =>
    tx.vehicle.update({ where: { id: row.id }, data: { description: row.value } }),
  );
}

async function convertTripDays(client: PrismaClient): Promise<number> {
  const rows = await client.tripDay.findMany({ select: { id: true, details: true } });
  const todo = changes(rows.map((row) => ({ id: row.id, value: row.details })));
  return save(client, todo, (tx, row) =>
    tx.tripDay.update({ where: { id: row.id }, data: { details: row.value } }),
  );
}

/** Converts the four fields; answers how many rows changed in each table. */
export async function convertRichText(client: PrismaClient): Promise<ConversionResult> {
  return {
    destinations: await convertDestinations(client),
    trips: await convertTrips(client),
    vehicles: await convertVehicles(client),
    tripDays: await convertTripDays(client),
  };
}

async function main(): Promise<void> {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: resolveSeedUrl(process.env) }),
  });
  try {
    const result = await convertRichText(prisma);
    for (const [table, count] of Object.entries(result)) logger.log(`${table}: ${count} converted`);
  } finally {
    await prisma.$disconnect();
  }
}

/** True only when Node ran this file, not when a test imports it. */
const isEntryPoint =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntryPoint) {
  try {
    await main();
  } catch (error) {
    logger.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
