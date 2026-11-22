import { ValidateIf } from 'class-validator';

/** Trims text before validation, so "  " fails a minimum length of 1. */
export function trimText({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

/** Trims text and turns an empty optional text into `null` (it clears the field). */
export function trimToNull({ value }: { value: unknown }): unknown {
  if (typeof value !== 'string') return value;
  const text = value.trim();
  return text.length === 0 ? null : text;
}

/** Trims every line of a text list. */
export function trimEach({ value }: { value: unknown }): unknown {
  return Array.isArray(value)
    ? value.map((item) => (typeof item === 'string' ? item.trim() : item))
    : value;
}

/** Reads `true`/`false` from a query string. */
export function parseBoolean({ value }: { value: unknown }): unknown {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
}

/**
 * For PATCH fields that may be left out but never cleared: unlike `IsOptional`,
 * this still validates `null`, so `{ "name": null }` is a 400.
 */
export function OmitOrValidate(): PropertyDecorator {
  return ValidateIf((_object: object, value: unknown) => value !== undefined);
}

export const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const MAX_PRICE = 10_000_000;
