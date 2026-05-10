import { Injectable, Logger } from '@nestjs/common';
import { ClientKafka } from '@nestjs/microservices';
import { lastValueFrom } from 'rxjs';
import { Product } from '../entities/product.entity';
import {
  createDomainEventEnvelope,
  ProductCreatedEvent,
  ProductCreatedPayload,
  ProductDeletedEvent,
  ProductDeletedPayload,
  ProductDomainEvent,
  ProductEventType,
  ProductUpdatedEvent,
  ProductUpdatedPayload,
  StockDeductedEvent,
  StockDeductedPayload,
} from './domain-event.types';

export class KafkaEmitError extends Error {
  constructor(
    message: string,
    public readonly topic: ProductEventType,
    public readonly event: ProductDomainEvent,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'KafkaEmitError';
  }
}

@Injectable()
export class ProductEventBuilder {
  private readonly logger = new Logger(ProductEventBuilder.name);

  buildCreatedEvent(product: Product): ProductCreatedEvent {
    const payload: ProductCreatedPayload = {
      id: product.id,
      name: product.name,
      description: product.description,
      price: Number(product.price),
      stock: product.stock,
      createdAt: product.createdAt?.toISOString() || new Date().toISOString(),
      updatedAt: product.updatedAt?.toISOString() || new Date().toISOString(),
    };

    return createDomainEventEnvelope<ProductCreatedPayload>(
      'product_created',
      product.id,
      payload,
    );
  }

  buildUpdatedEvent(product: Product): ProductUpdatedEvent {
    const payload: ProductUpdatedPayload = {
      id: product.id,
      name: product.name,
      description: product.description,
      price: Number(product.price),
      stock: product.stock,
      createdAt: product.createdAt?.toISOString() || new Date().toISOString(),
      updatedAt: product.updatedAt?.toISOString() || new Date().toISOString(),
    };

    return createDomainEventEnvelope<ProductUpdatedPayload>(
      'product_updated',
      product.id,
      payload,
    );
  }

  buildDeletedEvent(productId: string): ProductDeletedEvent {
    const payload: ProductDeletedPayload = {
      id: productId,
    };

    return createDomainEventEnvelope<ProductDeletedPayload>(
      'product_deleted',
      productId,
      payload,
    );
  }

  buildStockDeductedEvent(
    productId: string,
    deductedQuantity: number,
    remainingStock: number,
    reason?: string,
  ): StockDeductedEvent {
    const payload: StockDeductedPayload = {
      id: productId,
      deductedQuantity,
      remainingStock,
      reason,
      occurredAt: new Date().toISOString(),
    };

    return createDomainEventEnvelope<StockDeductedPayload>(
      'stock_deducted',
      productId,
      payload,
    );
  }

  async emitEvent(
    kafkaClient: ClientKafka,
    topic: ProductEventType,
    event: ProductDomainEvent,
  ): Promise<void> {
    try {
      const result$ = kafkaClient.emit(topic, event);
      await lastValueFrom(result$);
      this.logger.log(
        `✅ [EVENT] Evento enviado: ${topic} (eventId: ${event.eventId})`,
      );
    } catch (error) {
      this.logger.error(
        `❌ [EVENT] Falha ao enviar evento: ${topic} (eventId: ${event.eventId})`,
        error instanceof Error ? error.stack : String(error),
      );
      throw new KafkaEmitError(
        `Failed to emit event to topic ${topic}`,
        topic,
        event,
        error,
      );
    }
  }
}
