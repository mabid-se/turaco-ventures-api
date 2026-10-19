import type { FieldError } from '../errors/error-response.js';

/**
 * The part of class-validator's `ValidationError` this helper needs. Keeping
 * the shape structural makes the mapper pure and easy to unit test.
 */
export type ValidationErrorLike = {
  property: string;
  constraints?: Record<string, string>;
  children?: ValidationErrorLike[];
};

/**
 * Flattens nested validation errors into `{ field, message }` pairs, using a
 * dotted path for children (`passengers.0.name`).
 */
export function toFieldErrors(errors: ValidationErrorLike[], parent = ''): FieldError[] {
  return errors.flatMap((error) => {
    const field = parent.length > 0 ? `${parent}.${error.property}` : error.property;
    const ownErrors = Object.values(error.constraints ?? {}).map((message) => ({ field, message }));
    return [...ownErrors, ...toFieldErrors(error.children ?? [], field)];
  });
}
