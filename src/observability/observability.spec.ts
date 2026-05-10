import { Logger } from '@nestjs/common';
import { runWithRequestContext, getTraceId } from './request-context';
import { logInfo, logError, LogCategory } from './structured-logger';

interface LogEntry {
  traceId: string;
  timestamp: string;
  category: string;
  operation: string;
  entityId?: string;
  duration?: number;
  status?: string;
  error?: string;
  topic?: string;
  result?: string;
}

describe('Observability - Request Context', () => {
  it('should maintain traceId within request context', () => {
    const traceId = 'test-trace-id';
    let capturedTraceId: string | undefined;

    runWithRequestContext(() => {
      capturedTraceId = getTraceId();
    }, traceId);

    expect(capturedTraceId).toBe(traceId);
  });

  it('should generate new traceId when not provided', () => {
    let traceId1: string | undefined;
    let traceId2: string | undefined;

    runWithRequestContext(() => {
      traceId1 = getTraceId();
    });

    runWithRequestContext(() => {
      traceId2 = getTraceId();
    });

    expect(traceId1).toBeDefined();
    expect(traceId2).toBeDefined();
    expect(traceId1).not.toBe(traceId2);
  });

  it('should return "no-trace" when not in request context', () => {
    expect(getTraceId()).toBe('no-trace');
  });
});

describe('Observability - Structured Logger', () => {
  let capturedLogs: Array<{
    level: string;
    message: string;
    context: string;
  }> = [];

  beforeEach(() => {
    capturedLogs = [];

    jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation((message: string, context?: string) => {
        capturedLogs.push({
          level: 'log',
          message: String(message),
          context: context ? String(context) : '',
        });
      });

    jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation((message: string, context?: string) => {
        capturedLogs.push({
          level: 'error',
          message: String(message),
          context: context ? String(context) : '',
        });
      });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should log with correct category and fields', () => {
    runWithRequestContext(() => {
      logInfo(
        {
          category: LogCategory.HTTP,
          operation: 'request',
          entityId: 'test-123',
          duration: 100,
          status: 'success',
        },
        'Test message',
      );
    }, 'test-trace-123');

    expect(capturedLogs.length).toBe(1);
    expect(capturedLogs[0].message).toBe('Test message');

    const logContext = JSON.parse(capturedLogs[0].context) as LogEntry;
    expect(logContext.traceId).toBe('test-trace-123');
    expect(logContext.category).toBe('http');
    expect(logContext.operation).toBe('request');
    expect(logContext.entityId).toBe('test-123');
    expect(logContext.duration).toBe(100);
    expect(logContext.status).toBe('success');
  });

  it('should log errors correctly', () => {
    runWithRequestContext(() => {
      logError(
        {
          category: LogCategory.DB,
          operation: 'create',
          duration: 50,
          error: 'Test error',
        },
        'Error message',
      );
    }, 'error-trace-456');

    expect(capturedLogs.length).toBe(1);
    expect(capturedLogs[0].level).toBe('error');

    const logContext = JSON.parse(capturedLogs[0].context) as LogEntry;
    expect(logContext.traceId).toBe('error-trace-456');
    expect(logContext.category).toBe('db');
    expect(logContext.status).toBe('error');
    expect(logContext.error).toBe('Test error');
  });

  it('should have all required log categories', () => {
    expect(LogCategory.HTTP).toBe('http');
    expect(LogCategory.DB).toBe('db');
    expect(LogCategory.REDIS).toBe('redis');
    expect(LogCategory.KAFKA).toBe('kafka');
  });

  it('should use same traceId for all logs in same request context', () => {
    const traceId = 'shared-trace-id-789';

    runWithRequestContext(() => {
      logInfo(
        {
          category: LogCategory.HTTP,
          operation: 'request',
          status: 'success',
        },
        'HTTP Request',
      );

      logInfo(
        {
          category: LogCategory.REDIS,
          operation: 'get',
          result: 'hit',
          status: 'success',
        },
        'Redis Get',
      );

      logInfo(
        {
          category: LogCategory.DB,
          operation: 'find',
          status: 'success',
        },
        'DB Query',
      );

      logInfo(
        {
          category: LogCategory.KAFKA,
          operation: 'produce',
          topic: 'test_topic',
          status: 'success',
        },
        'Kafka Produce',
      );
    }, traceId);

    expect(capturedLogs.length).toBe(4);

    for (const log of capturedLogs) {
      const logContext = JSON.parse(log.context) as LogEntry;
      expect(logContext.traceId).toBe(traceId);
    }
  });
});

describe('Observability - Kafka Consumer Context', () => {
  it('should generate independent traceId when not in HTTP context', () => {
    let traceId1: string | undefined;
    let traceId2: string | undefined;

    runWithRequestContext(() => {
      traceId1 = getTraceId();
      logInfo(
        {
          category: LogCategory.KAFKA,
          operation: 'consume',
          topic: 'product_created',
          entityId: 'product-1',
          status: 'success',
        },
        'Kafka Consume 1',
      );
    });

    runWithRequestContext(() => {
      traceId2 = getTraceId();
      logInfo(
        {
          category: LogCategory.KAFKA,
          operation: 'consume',
          topic: 'product_updated',
          entityId: 'product-2',
          status: 'success',
        },
        'Kafka Consume 2',
      );
    });

    expect(traceId1).toBeDefined();
    expect(traceId2).toBeDefined();
    expect(traceId1).not.toBe(traceId2);
    expect(traceId1).not.toBe('no-trace');
    expect(traceId2).not.toBe('no-trace');
  });
});
