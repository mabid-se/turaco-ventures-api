import {
  CallHandler,
  ExecutionContext,
  HttpException,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, catchError, tap, throwError } from 'rxjs';
import { REQUEST_ID_HEADER } from '../http/request-id.logic.js';
import { buildRequestLogEntry, formatRequestLogEntry } from './logging.logic.js';

/**
 * Writes exactly one request log line per request, with the status code the
 * client will see. The line never contains the body, headers or query string.
 */
@Injectable()
export class RequestLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const startedAt = Date.now();

    const write = (statusCode: number): void => {
      const header = res.getHeader(REQUEST_ID_HEADER);
      const entry = buildRequestLogEntry({
        method: req.method,
        url: req.originalUrl,
        statusCode,
        requestId: typeof header === 'string' ? header : 'unknown',
        startedAt,
        finishedAt: Date.now(),
      });
      const line = formatRequestLogEntry(entry);

      if (statusCode >= 500) {
        this.logger.error(line);
      } else {
        this.logger.log(line);
      }
    };

    return next.handle().pipe(
      tap(() => {
        write(res.statusCode);
      }),
      catchError((error: unknown) => {
        write(error instanceof HttpException ? error.getStatus() : 500);
        return throwError(() => error);
      }),
    );
  }
}
