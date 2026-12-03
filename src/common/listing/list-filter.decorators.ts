import { applyDecorators } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { FILTER_MODES } from '../../leads/lead-list.logic.js';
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
