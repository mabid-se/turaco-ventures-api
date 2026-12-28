/**
 * One error shape for the whole API (requirements section 8):
 * `{ statusCode, message, errors: [{ field, message }] }`.
 *
 * The messages are written here on the server on purpose: the frontend only
 * displays what the API sends, so wording stays consistent in one place.
 * This file is pure (no Nest, no I/O) and unit tested first.
 */

export type FieldError = {
  field: string;
  message: string;
};

export type ApiErrorBody = {
  statusCode: number;
  message: string;
  errors: FieldError[];
};

export type ErrorBodyInput = {
  statusCode: number;
  message?: string;
  errors?: FieldError[];
};

const DEFAULT_MESSAGES: Record<number, string> = {
  400: 'Bad request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not found',
  409: 'Conflict',
  413: 'Request is too large',
  429: 'Too many requests',
  500: 'Internal server error',
  503: 'Service unavailable',
};

/** A short, client-safe message for a status code. */
export function messageForStatus(statusCode: number): string {
  const known = DEFAULT_MESSAGES[statusCode];
  if (known !== undefined) {
    return known;
  }
  return statusCode >= 500 ? 'Internal server error' : 'Request failed';
}

/** Build the one error shape, filling in a safe default message when needed. */
export function buildErrorBody(input: ErrorBodyInput): ApiErrorBody {
  const message = input.message?.trim();
  return {
    statusCode: input.statusCode,
    message:
      message !== undefined && message.length > 0 ? message : messageForStatus(input.statusCode),
    errors: input.errors ?? [],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Express's body parser throws this plain error, not a Nest exception, for a body over the limit. */
export function isRequestTooLarge(exception: unknown): boolean {
  return isRecord(exception) && exception.type === 'entity.too.large';
}

function isFieldError(value: unknown): value is FieldError {
  return isRecord(value) && typeof value.field === 'string' && typeof value.message === 'string';
}

function readExplicitFieldErrors(payload: unknown): FieldError[] {
  if (!isRecord(payload) || !Array.isArray(payload.errors)) {
    return [];
  }
  return payload.errors.filter(isFieldError).map(({ field, message }) => ({ field, message }));
}

function readMessage(payload: unknown): string | undefined {
  if (typeof payload === 'string') {
    return payload;
  }
  if (!isRecord(payload)) {
    return undefined;
  }
  if (typeof payload.message === 'string') {
    return payload.message;
  }
  if (Array.isArray(payload.message)) {
    return payload.message.find((entry): entry is string => typeof entry === 'string');
  }
  return undefined;
}

/**
 * Nest's default validation errors arrive as `message: string[]`; turn each
 * one into a field entry so the frontend can highlight the right input.
 */
function readFieldErrors(payload: unknown): FieldError[] {
  const explicit = readExplicitFieldErrors(payload);
  if (explicit.length > 0) {
    return explicit;
  }
  if (!isRecord(payload) || !Array.isArray(payload.message)) {
    return [];
  }
  return payload.message
    .filter((entry): entry is string => typeof entry === 'string')
    .map((message) => ({ field: message.split(' ')[0] ?? 'request', message }));
}

/**
 * Turn an exception payload into the standard shape. 429 and 5xx always use a
 * friendly message so throttler or database internals never reach the client.
 */
export function normalizeHttpError(statusCode: number, payload: unknown): ApiErrorBody {
  const errors = readFieldErrors(payload);

  if (statusCode === 429 || statusCode >= 500) {
    return buildErrorBody({ statusCode, errors });
  }

  const message = readMessage(payload);
  return buildErrorBody({
    statusCode,
    message: message === 'Bad Request' ? undefined : message,
    errors,
  });
}
