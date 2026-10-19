import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { normalizeHttpError } from './error-response.js';

/**
 * The single place where an exception becomes an HTTP response, so every
 * endpoint returns the same error shape. 5xx details are logged server-side
 * only; the client always gets a safe message.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const statusCode = exception instanceof HttpException ? exception.getStatus() : 500;
    const payload = exception instanceof HttpException ? exception.getResponse() : undefined;

    if (statusCode >= 500) {
      const detail =
        exception instanceof Error ? (exception.stack ?? exception.message) : String(exception);
      this.logger.error(detail);
    }

    response.status(statusCode).json(normalizeHttpError(statusCode, payload));
  }
}
