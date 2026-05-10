import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { QueryFailedError } from 'typeorm';

interface PostgresQueryFailedError extends QueryFailedError {
  code?: string;
  detail?: string;
}

@Catch(QueryFailedError)
export class DatabaseExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(DatabaseExceptionFilter.name);

  catch(exception: PostgresQueryFailedError, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const errorCode = exception.code;
    let message = 'Database error occurred';
    let status = HttpStatus.INTERNAL_SERVER_ERROR;

    if (errorCode === '23505') {
      const detail = exception.detail || '';
      let duplicateValue = '';
      const match = detail.match(/Key \(([^)]+)\)=\(([^)]+)\)/);
      if (match && typeof match[2] === 'string') {
        duplicateValue = match[2];
      }

      status = HttpStatus.CONFLICT;
      message = duplicateValue
        ? `Value "${duplicateValue}" already exists`
        : 'Unique constraint violation';
    }

    this.logger.error(
      `Database exception at ${request.method} ${request.url}: ${message}`,
      exception.stack,
    );

    response.status(status).json({
      statusCode: status,
      message,
      error: HttpStatus[status],
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}
