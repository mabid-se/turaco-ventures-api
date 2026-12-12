import { BadRequestException } from '@nestjs/common';

/**
 * A failed Turnstile check (spec M1-02): the same `400` body as before, plus a
 * marker the error filter copies to the response, so the refused-request
 * recorder (spec M7-09) can tell it from an ordinary validation error.
 */
export class TurnstileFailedException extends BadRequestException {
  readonly refusalReason = 'turnstile';

  constructor() {
    super({
      message: 'Validation failed',
      errors: [{ field: 'turnstileToken', message: 'Turnstile verification failed' }],
    });
  }
}

/** Where the marker lives on `response.locals`. */
export const REFUSAL_REASON_LOCAL = 'refusalReason';

/** The refusal marker of an exception, if it carries one. */
export function refusalMarkOf(exception: unknown): string | undefined {
  return exception instanceof TurnstileFailedException ? exception.refusalReason : undefined;
}
