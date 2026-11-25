import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { MAX_PRICE, trimEach, trimText } from '../../hotels/dto/hotel-input.helpers.js';
import { TRIP_CATEGORIES } from '../trips.logic.js';

/**
 * Validation rules shared by the create and update bodies (spec M3-05 API
 * contract). Create marks the field required; update wraps the same rule in
 * `OmitOrValidate` or `IsOptional`.
 */

export const MAX_DURATION_DAYS = 30;
export const MAX_SORT_ORDER = 9999;

export function RequiredText(max: number): PropertyDecorator {
  return applyDecorators(Transform(trimText), IsString(), MinLength(1), MaxLength(max));
}

/** A list of 1 or more trimmed lines (0 or more when `min` is 0). */
export function TextList(min: number, maxItems: number, maxLength: number): PropertyDecorator {
  return applyDecorators(
    IsArray(),
    ArrayMinSize(min),
    ArrayMaxSize(maxItems),
    Transform(trimEach),
    IsString({ each: true }),
    MinLength(1, { each: true }),
    MaxLength(maxLength, { each: true }),
  );
}

export function CategoryList(): PropertyDecorator {
  return applyDecorators(
    IsArray(),
    ArrayMinSize(1),
    ArrayMaxSize(6),
    ArrayUnique(),
    IsEnum(TRIP_CATEGORIES, { each: true }),
  );
}

export function DestinationIdList(): PropertyDecorator {
  return applyDecorators(
    IsArray(),
    ArrayMinSize(1),
    ArrayMaxSize(10),
    ArrayUnique(),
    IsUUID('all', { each: true }),
  );
}

export function WholeNumber(min: number, max: number): PropertyDecorator {
  return applyDecorators(IsInt(), Min(min), Max(max));
}

export function Price(): PropertyDecorator {
  return WholeNumber(1, MAX_PRICE);
}
