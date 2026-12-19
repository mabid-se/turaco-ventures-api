import { applyDecorators } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { FILTER_MODES } from '../../leads/lead-list.logic.js';
import { UNKNOWN_CREATOR } from './created-by.logic.js';
import { toQueryList } from './list-filter.logic.js';

/**
 * Query decorators for the admin list filters (M3-09): one value or a repeated
 * param (`?type=guide&type=hotel`), plus its `…Mode` of include or exclude.
 */

export interface ValuesParamOptions {
  values: readonly string[];
  description: string;
  example: string[];
  /** Keeps a shared enum name in openapi.json, for example `VehicleType`. */
  enumName?: string;
}

export function ValuesParam(options: ValuesParamOptions): PropertyDecorator {
  return applyDecorators(
    ApiPropertyOptional({
      description: options.description,
      enum: [...options.values],
      enumName: options.enumName,
      isArray: true,
      example: options.example,
    }),
    IsOptional(),
    Transform(toQueryList),
    IsIn([...options.values], { each: true }),
  );
}

export function UuidsParam(description: string): PropertyDecorator {
  return applyDecorators(
    ApiPropertyOptional({ description, type: [String], format: 'uuid' }),
    IsOptional(),
    Transform(toQueryList),
    IsUUID('all', { each: true }),
  );
}

export function TextsParam(description: string, example: string[]): PropertyDecorator {
  return applyDecorators(
    ApiPropertyOptional({ description, type: [String], example, maxLength: 100 }),
    IsOptional(),
    Transform(toQueryList),
    IsString({ each: true }),
    MaxLength(100, { each: true }),
  );
}

export function ModeParam(): PropertyDecorator {
  return applyDecorators(
    ApiPropertyOptional({
      description: '`include` (default) or `exclude` the values sent for this filter',
      enum: FILTER_MODES,
      example: 'include',
    }),
    IsOptional(),
    IsIn(FILTER_MODES),
  );
}

const UUID_OR_UNKNOWN = new RegExp(
  `^(${UNKNOWN_CREATOR}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$`,
  'i',
);

/** M3-11: staff ids, or `unknown` for items added before the creator was recorded. */
export function CreatedByParam(): PropertyDecorator {
  return applyDecorators(
    ApiPropertyOptional({
      description:
        'Who added the item: one or more staff ids, or `unknown` for items with no recorded creator; any of them matches',
      type: [String],
      example: ['unknown'],
    }),
    IsOptional(),
    Transform(toQueryList),
    IsString({ each: true }),
    Matches(UUID_OR_UNKNOWN, {
      each: true,
      message: `$property must hold staff ids or "${UNKNOWN_CREATOR}"`,
    }),
  );
}
