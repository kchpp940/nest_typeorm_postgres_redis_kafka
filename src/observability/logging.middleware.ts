import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { runWithRequestContext, getTraceId } from './request-context';
import { logInfo, LogCategory } from './structured-logger';

@Injectable()
export class LoggingMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const incomingTraceId = req.headers['x-trace-id'] as string;
    const startTime = Date.now();
    const { method, originalUrl } = req;

    runWithRequestContext(() => {
      const traceId = getTraceId();
      res.setHeader('X-Trace-Id', traceId);

      logInfo(
        {
          category: LogCategory.HTTP,
          operation: 'request',
          method,
          path: originalUrl,
          traceId,
        },
        `HTTP ${method} ${originalUrl}`,
      );

      res.on('finish', () => {
        const duration = Date.now() - startTime;
        const statusCode = res.statusCode;
        const status = statusCode >= 400 ? 'error' : 'success';

        logInfo(
          {
            category: LogCategory.HTTP,
            operation: 'response',
            method,
            path: originalUrl,
            statusCode,
            duration,
            status,
            traceId,
          },
          `HTTP ${method} ${originalUrl} ${statusCode} (${duration}ms)`,
        );
      });

      next();
    }, incomingTraceId);
  }
}
