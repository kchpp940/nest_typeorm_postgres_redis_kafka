import { Controller, Logger } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';
import {
  DomainEventEnvelope,
  normalizeEvent,
  ProductCreatedEvent,
  ProductDeletedEvent,
  ProductEventType,
  ProductUpdatedEvent,
  StockDeductedEvent,
  validateDomainEvent,
} from './events/domain-event.types';

@Controller()
export class ProductsConsumer {
  private readonly logger = new Logger(ProductsConsumer.name);

  @EventPattern('product_created')
  handleProductCreated(@Payload() data: unknown) {
    const event = this.normalizeAndLogEvent('product_created', data);
    this.processProductCreated(event);
  }

  @EventPattern('product_updated')
  handleProductUpdated(@Payload() data: unknown) {
    const event = this.normalizeAndLogEvent('product_updated', data);
    this.processProductUpdated(event);
  }

  @EventPattern('product_deleted')
  handleProductDeleted(@Payload() data: unknown) {
    const event = this.normalizeAndLogEvent('product_deleted', data);
    this.processProductDeleted(event);
  }

  @EventPattern('stock_deducted')
  handleStockDeducted(@Payload() data: unknown) {
    const event = this.normalizeAndLogEvent('stock_deducted', data);
    this.processStockDeducted(event);
  }

  private normalizeAndLogEvent(
    eventType: ProductEventType,
    data: unknown,
  ): DomainEventEnvelope {
    const event = normalizeEvent(eventType, data);
    const isValid = validateDomainEvent(event);

    if (isValid) {
      this.logger.log(
        `📢 [KAFKA] Evento ${eventType} recebido (eventId: ${event.eventId}, aggregateId: ${event.aggregateId})`,
      );
    } else {
      this.logger.warn(
        `⚠️ [KAFKA] Evento ${eventType} recebido com formato legado (schemaVersion: ${event.schemaVersion}, aggregateId: ${event.aggregateId})`,
      );
    }

    return event;
  }

  private processProductCreated(event: DomainEventEnvelope) {
    const isNewFormat = validateDomainEvent(event);

    if (isNewFormat) {
      const typedEvent = event as ProductCreatedEvent;
      this.logger.log(
        `📦 Produto Criado: ID=${typedEvent.aggregateId}, Nome=${typedEvent.payload.name}, Preço=${typedEvent.payload.price}`,
      );
    } else {
      this.logger.log(
        `📢 [KAFKA] Produto Criado: ${JSON.stringify(event.payload)}`,
      );
    }
  }

  private processProductUpdated(event: DomainEventEnvelope) {
    const isNewFormat = validateDomainEvent(event);

    if (isNewFormat) {
      const typedEvent = event as ProductUpdatedEvent;
      this.logger.log(
        `📦 Produto Atualizado: ID=${typedEvent.aggregateId}, Nome=${typedEvent.payload.name}, Preço=${typedEvent.payload.price}`,
      );
    } else {
      this.logger.log(
        `📢 [KAFKA] Produto Atualizado: ${JSON.stringify(event.payload)}`,
      );
    }
  }

  private processProductDeleted(event: DomainEventEnvelope) {
    const isNewFormat = validateDomainEvent(event);

    if (isNewFormat) {
      const typedEvent = event as ProductDeletedEvent;
      this.logger.log(`🗑️ Produto Removido: ID=${typedEvent.aggregateId}`);
    } else {
      const id = this.extractLegacyId(event.payload);
      this.logger.log(`📢 [KAFKA] Produto Removido - ID: ${id}`);
    }
  }

  private processStockDeducted(event: DomainEventEnvelope) {
    const isNewFormat = validateDomainEvent(event);

    if (isNewFormat) {
      const typedEvent = event as StockDeductedEvent;
      this.logger.log(
        `📦 库存扣减: ID=${typedEvent.aggregateId}, 扣减数量=${typedEvent.payload.deductedQuantity}, 剩余库存=${typedEvent.payload.remainingStock}`,
      );
    } else {
      const id = this.extractLegacyId(event.payload);
      const deductedQuantity = this.extractLegacyDeductedQuantity(
        event.payload,
      );
      this.logger.log(
        `📢 [KAFKA] 库存扣减 - ID: ${id}, 扣减数量: ${deductedQuantity}`,
      );
    }
  }

  private extractLegacyId(payload: unknown): string {
    if (typeof payload === 'object' && payload !== null) {
      const obj = payload as Record<string, unknown>;
      if (typeof obj.id === 'string') {
        return obj.id;
      }
    }

    if (typeof payload === 'string') {
      try {
        const parsed: unknown = JSON.parse(payload);
        if (
          typeof parsed === 'object' &&
          parsed !== null &&
          typeof (parsed as Record<string, unknown>).id === 'string'
        ) {
          return (parsed as Record<string, unknown>).id as string;
        }
      } catch {
        return payload;
      }
    }

    return String(payload);
  }

  private extractLegacyDeductedQuantity(payload: unknown): number | 'unknown' {
    if (typeof payload === 'object' && payload !== null) {
      const obj = payload as Record<string, unknown>;
      if (typeof obj.deductedQuantity === 'number') {
        return obj.deductedQuantity;
      }
      if (typeof obj.quantity === 'number') {
        return obj.quantity;
      }
    }

    if (typeof payload === 'string') {
      try {
        const parsed: unknown = JSON.parse(payload);
        if (typeof parsed === 'object' && parsed !== null) {
          const obj = parsed as Record<string, unknown>;
          if (typeof obj.deductedQuantity === 'number') {
            return obj.deductedQuantity;
          }
          if (typeof obj.quantity === 'number') {
            return obj.quantity;
          }
        }
      } catch {
        return 'unknown';
      }
    }

    return 'unknown';
  }
}
