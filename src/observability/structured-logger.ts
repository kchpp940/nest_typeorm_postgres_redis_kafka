import { Logger } from '@nestjs/common';
import { getTraceId } from './request-context';

export enum LogCategory {
  HTTP = 'http',
  DB = 'db',
  REDIS = 'redis',
  KAFKA = 'kafka',
}

export interface LogFields {
  category: LogCategory;
  operation: string;
  entityId?: string;
  duration?: number;
  status?: 'success' | 'error';
  error?: string;
  [key: string]: unknown;
}

const logger = new Logger('Observability');

function formatLog(fields: LogFields): string {
  const logEntry = {
    traceId: getTraceId(),
    timestamp: new Date().toISOString(),
    ...fields,
  };
  return JSON.stringify(logEntry);
}

export function logInfo(fields: LogFields, message?: string): void {
  const msg = message ?? `${fields.category.toUpperCase()} ${fields.operation}`;
  logger.log(msg, formatLog(fields));
}

export function logError(
  fields: LogFields & { error: string },
  message?: string,
): void {
  const msg =
    message ?? `${fields.category.toUpperCase()} ${fields.operation} ERROR`;
  logger.error(msg, formatLog({ ...fields, status: 'error' }));
}

export function logWarn(fields: LogFields, message?: string): void {
  const msg =
    message ?? `${fields.category.toUpperCase()} ${fields.operation} WARNING`;
  logger.warn(msg, formatLog(fields));
}

export function measureTime<T>(
  fn: () => Promise<T>,
  fields: LogFields,
): Promise<T> {
  const start = Date.now();
  return fn()
    .then((result) => {
      const duration = Date.now() - start;
      logInfo({ ...fields, duration, status: 'success' });
      return result;
    })
    .catch((error) => {
      const duration = Date.now() - start;
      logError({
        ...fields,
        duration,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    });
}
