import {
  buildErrorBody,
  isRequestTooLarge,
  messageForStatus,
  normalizeHttpError,
} from './error-response.js';

describe('error response shape (pure)', () => {
  it('builds the section-8 shape with an empty errors array', () => {
    expect(buildErrorBody({ statusCode: 403, message: 'You are not allowed' })).toEqual({
      statusCode: 403,
      message: 'You are not allowed',
      errors: [],
    });
  });

  it('falls back to a friendly message per status code', () => {
    expect(messageForStatus(400)).toBe('Bad request');
    expect(messageForStatus(404)).toBe('Not found');
    expect(messageForStatus(413)).toBe('Request is too large');
    expect(messageForStatus(429)).toBe('Too many requests');
    expect(messageForStatus(500)).toBe('Internal server error');
    expect(messageForStatus(418)).toBe('Request failed');
  });

  it('keeps the explicit field errors produced by the validation pipe', () => {
    const body = normalizeHttpError(400, {
      message: 'Validation failed',
      errors: [{ field: 'name', message: 'name should not be empty' }],
    });

    expect(body).toEqual({
      statusCode: 400,
      message: 'Validation failed',
      errors: [{ field: 'name', message: 'name should not be empty' }],
    });
  });

  it('M9-12 AC-6: recognises only the body parser error for a request that is too large', () => {
    const tooLarge = Object.assign(new Error('request entity too large'), {
      type: 'entity.too.large',
      status: 413,
    });
    expect(isRequestTooLarge(tooLarge)).toBe(true);
    expect(isRequestTooLarge(new Error('request entity too large'))).toBe(false);
    expect(isRequestTooLarge({ status: 413 })).toBe(false);
    expect(isRequestTooLarge(undefined)).toBe(false);
  });

  it('maps a Nest validation message array to field errors', () => {
    const body = normalizeHttpError(400, {
      message: ['name should not be empty'],
      error: 'Bad Request',
      statusCode: 400,
    });

    expect(body.errors).toEqual([{ field: 'name', message: 'name should not be empty' }]);
  });

  it('never echoes the throttler internal message for a 429', () => {
    const body = normalizeHttpError(429, { message: 'ThrottlerException: Too Many Requests' });

    expect(body.message).toBe('Too many requests');
    expect(body.errors).toEqual([]);
  });

  it('uses the safe service-unavailable message for a 503', () => {
    const body = normalizeHttpError(503, {
      message: 'postgresql://app:secret@host/turaco_dev connection refused',
    });

    expect(body).toEqual({
      statusCode: 503,
      message: 'Service unavailable',
      errors: [],
    });
  });

  it('never echoes internal details for a 500', () => {
    const body = normalizeHttpError(500, 'postgresql://user:secret@host/db connection refused');

    expect(body).toEqual({
      statusCode: 500,
      message: 'Internal server error',
      errors: [],
    });
  });

  it('keeps a specific http exception message the frontend can display', () => {
    const body = normalizeHttpError(404, {
      message: 'Trip not found',
      error: 'Not Found',
      statusCode: 404,
    });

    expect(body).toEqual({ statusCode: 404, message: 'Trip not found', errors: [] });
  });
});
