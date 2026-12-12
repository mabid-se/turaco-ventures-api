import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { reportRequestError } from '../../monitoring/error-reporting.js';
import { routePatternOf } from '../../monitoring/monitoring.logic.js';
import { REQUEST_ID_HEADER } from '../http/request-id.logic.js';
import { normalizeHttpError } from './error-response.js';

/**
 * The single place where an exception becomes an HTTP response, so every
 * endpoint returns the same error shape. 5xx details are logged server-side
 * and sent to error reporting (M7-04); the client always gets a safe message.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const statusCode = exception instanceof HttpException ? exception.getStatus() : 500;
    const payload = exception instanceof HttpException ? exception.getResponse() : undefined;

    if (statusCode >= 500) {
      const detail =
        exception instanceof Error ? (exception.stack ?? exception.message) : String(exception);
      this.logger.error(detail);
      this.report(exception, statusCode, http.getRequest<Request>(), response);
    }

    response.status(statusCode).json(normalizeHttpError(statusCode, payload));
  }

  private report(exception: unknown, status: number, request: Request, response: Response): void {
    const requestId = response.getHeader(REQUEST_ID_HEADER);
    reportRequestError(exception, {
      method: request.method,
      route: routePatternOf(request.route),
      status,
      ...(typeof requestId === 'string' ? { requestId } : {}),
    });
  }
}
