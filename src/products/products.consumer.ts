import { Controller, Logger } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';
import {
  logInfo,
  logError,
  LogCategory,
} from '../observability/structured-logger';
import {
  runWithRequestContext,
  getTraceId,
} from '../observability/request-context';
import { v4 as uuidv4 } from 'uuid';

interface ProductCreatedEvent {
  id?: string;
}

interface ProductUpdatedEvent {
  id?: string;
}

interface ProductDeletedEvent {
  id: string;
}

function parsePayload(data: unknown): Record<string, unknown> {
  if (typeof data === 'string') {
    try {
      const parsed = JSON.parse(data) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
      return {};
    } catch {
      return {};
    }
  }
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    return data as Record<string, unknown>;
  }
  return {};
}

@Controller()
export class ProductsConsumer {
  private readonly logger = new Logger(ProductsConsumer.name);

  @EventPattern('product_created')
  handleProductCreated(@Payload() data: unknown) {
    const traceId = uuidv4();
    runWithRequestContext(() => {
      const start = Date.now();
      try {
        this.logger.log(`📢 [KAFKA] Produto Criado: ${JSON.stringify(data)}`);
        const event = parsePayload(data) as ProductCreatedEvent;
        logInfo({
          category: LogCategory.KAFKA,
          operation: 'consume',
          entityId: event.id,
          topic: 'product_created',
          duration: Date.now() - start,
          status: 'success',
          traceId: getTraceId(),
        });
      } catch (error) {
        logError({
          category: LogCategory.KAFKA,
          operation: 'consume',
          topic: 'product_created',
          duration: Date.now() - start,
          error: error instanceof Error ? error.message : String(error),
          traceId: getTraceId(),
        });
        throw error;
      }
    }, traceId);
  }

  @EventPattern('product_updated')
  handleProductUpdated(@Payload() data: unknown) {
    const traceId = uuidv4();
    runWithRequestContext(() => {
      const start = Date.now();
      try {
        this.logger.log(
          `📢 [KAFKA] Produto Atualizado: ${JSON.stringify(data)}`,
        );
        const event = parsePayload(data) as ProductUpdatedEvent;
        logInfo({
          category: LogCategory.KAFKA,
          operation: 'consume',
          entityId: event.id,
          topic: 'product_updated',
          duration: Date.now() - start,
          status: 'success',
          traceId: getTraceId(),
        });
      } catch (error) {
        logError({
          category: LogCategory.KAFKA,
          operation: 'consume',
          topic: 'product_updated',
          duration: Date.now() - start,
          error: error instanceof Error ? error.message : String(error),
          traceId: getTraceId(),
        });
        throw error;
      }
    }, traceId);
  }

  @EventPattern('product_deleted')
  handleProductDeleted(@Payload() data: unknown) {
    const traceId = uuidv4();
    runWithRequestContext(() => {
      const start = Date.now();
      try {
        const event = data as ProductDeletedEvent;
        this.logger.log(`📢 [KAFKA] Produto Removido - ID: ${event.id}`);
        logInfo({
          category: LogCategory.KAFKA,
          operation: 'consume',
          entityId: event.id,
          topic: 'product_deleted',
          duration: Date.now() - start,
          status: 'success',
          traceId: getTraceId(),
        });
      } catch (error) {
        logError({
          category: LogCategory.KAFKA,
          operation: 'consume',
          topic: 'product_deleted',
          duration: Date.now() - start,
          error: error instanceof Error ? error.message : String(error),
          traceId: getTraceId(),
        });
        throw error;
      }
    }, traceId);
  }
}
