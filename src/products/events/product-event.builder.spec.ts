import { Logger } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ClientKafka } from '@nestjs/microservices';
import { Observable, of, throwError } from 'rxjs';
import { ProductEventBuilder, KafkaEmitError } from './product-event.builder';
import { Product } from '../entities/product.entity';
import {
  ProductCreatedEvent,
  ProductDeletedEvent,
  ProductUpdatedEvent,
  StockDeductedEvent,
  SCHEMA_VERSION,
} from './domain-event.types';

describe('ProductEventBuilder', () => {
  let builder: ProductEventBuilder;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ProductEventBuilder],
    }).compile();

    builder = module.get<ProductEventBuilder>(ProductEventBuilder);
  });

  it('should be defined', () => {
    expect(builder).toBeDefined();
  });

  describe('buildCreatedEvent', () => {
    it('should build a valid product_created event', () => {
      const now = new Date();
      const product: Product = {
        id: '123e4567-e89b-12d3-a456-426614174000',
        name: 'Test Product',
        description: 'Test Description',
        price: 99.99,
        stock: 100,
        createdAt: now,
        updatedAt: now,
      };

      const event = builder.buildCreatedEvent(product);

      expect(event.eventType).toBe('product_created');
      expect(event.schemaVersion).toBe(SCHEMA_VERSION);
      expect(event.aggregateId).toBe(product.id);
      expect(event.payload.id).toBe(product.id);
      expect(event.payload.name).toBe(product.name);
      expect(event.payload.description).toBe(product.description);
      expect(event.payload.price).toBe(99.99);
      expect(event.payload.stock).toBe(100);
      expect(typeof event.eventId).toBe('string');
      expect(event.eventId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
      expect(() => new Date(event.occurredAt).toISOString()).not.toThrow();
    });

    it('should handle decimal price correctly', () => {
      const now = new Date();
      const product: Product = {
        id: 'product-1',
        name: 'Test',
        description: 'Test',
        price: '199.99' as unknown as number,
        stock: 50,
        createdAt: now,
        updatedAt: now,
      };

      const event = builder.buildCreatedEvent(product);

      expect(typeof event.payload.price).toBe('number');
      expect(event.payload.price).toBe(199.99);
    });
  });

  describe('buildUpdatedEvent', () => {
    it('should build a valid product_updated event', () => {
      const now = new Date();
      const product: Product = {
        id: '123e4567-e89b-12d3-a456-426614174001',
        name: 'Updated Product',
        description: 'Updated Description',
        price: 149.99,
        stock: 75,
        createdAt: now,
        updatedAt: now,
      };

      const event = builder.buildUpdatedEvent(product);

      expect(event.eventType).toBe('product_updated');
      expect(event.schemaVersion).toBe(SCHEMA_VERSION);
      expect(event.aggregateId).toBe(product.id);
      expect(event.payload.id).toBe(product.id);
      expect(event.payload.name).toBe(product.name);
    });
  });

  describe('buildDeletedEvent', () => {
    it('should build a valid product_deleted event', () => {
      const productId = '123e4567-e89b-12d3-a456-426614174002';

      const event = builder.buildDeletedEvent(productId);

      expect(event.eventType).toBe('product_deleted');
      expect(event.schemaVersion).toBe(SCHEMA_VERSION);
      expect(event.aggregateId).toBe(productId);
      expect(event.payload.id).toBe(productId);
    });
  });

  describe('buildStockDeductedEvent', () => {
    it('should build a valid stock_deducted event', () => {
      const productId = '123e4567-e89b-12d3-a456-426614174003';
      const deductedQuantity = 10;
      const remainingStock = 90;

      const event = builder.buildStockDeductedEvent(
        productId,
        deductedQuantity,
        remainingStock,
      );

      expect(event.eventType).toBe('stock_deducted');
      expect(event.schemaVersion).toBe(SCHEMA_VERSION);
      expect(event.aggregateId).toBe(productId);
      expect(event.payload.id).toBe(productId);
      expect(event.payload.deductedQuantity).toBe(deductedQuantity);
      expect(event.payload.remainingStock).toBe(remainingStock);
      expect(event.payload.reason).toBeUndefined();
    });

    it('should build a valid stock_deducted event with reason', () => {
      const productId = '123e4567-e89b-12d3-a456-426614174004';
      const deductedQuantity = 5;
      const remainingStock = 95;
      const reason = 'order-placed';

      const event = builder.buildStockDeductedEvent(
        productId,
        deductedQuantity,
        remainingStock,
        reason,
      );

      expect(event.eventType).toBe('stock_deducted');
      expect(event.payload.reason).toBe(reason);
      expect(typeof event.eventId).toBe('string');
      expect(event.eventId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
    });
  });

  describe('emitEvent', () => {
    const createMockKafkaClient = (
      emitResult: Observable<unknown>,
    ): {
      client: jest.Mocked<ClientKafka>;
      emitMock: jest.Mock;
    } => {
      const emitMock = jest.fn().mockReturnValue(emitResult);
      return {
        client: {
          emit: emitMock,
        } as unknown as jest.Mocked<ClientKafka>,
        emitMock,
      };
    };

    it('should emit event successfully and log success', async () => {
      const now = new Date().toISOString();
      const event: ProductCreatedEvent = {
        eventId: 'test-uuid-123',
        eventType: 'product_created',
        schemaVersion: SCHEMA_VERSION,
        occurredAt: now,
        aggregateId: 'product-1',
        payload: {
          id: 'product-1',
          name: 'Test',
          description: 'Test',
          price: 10,
          stock: 10,
          createdAt: now,
          updatedAt: now,
        },
      };

      const { client, emitMock } = createMockKafkaClient(
        of({ partition: 0, offset: 123 }),
      );

      await builder.emitEvent(client, 'product_created', event);

      expect(emitMock).toHaveBeenCalledWith('product_created', event);
      expect(emitMock).toHaveBeenCalledTimes(1);
    });

    it('should emit stock_deducted event successfully', async () => {
      const now = new Date().toISOString();
      const event: StockDeductedEvent = {
        eventId: 'test-uuid-stock',
        eventType: 'stock_deducted',
        schemaVersion: SCHEMA_VERSION,
        occurredAt: now,
        aggregateId: 'product-stock',
        payload: {
          id: 'product-stock',
          deductedQuantity: 10,
          remainingStock: 90,
          occurredAt: now,
        },
      };

      const { client, emitMock } = createMockKafkaClient(
        of({ partition: 0, offset: 456 }),
      );

      await builder.emitEvent(client, 'stock_deducted', event);

      expect(emitMock).toHaveBeenCalledWith('stock_deducted', event);
    });

    it('should throw KafkaEmitError when Kafka emit fails', async () => {
      const now = new Date().toISOString();
      const event: ProductDeletedEvent = {
        eventId: 'test-uuid-456',
        eventType: 'product_deleted',
        schemaVersion: SCHEMA_VERSION,
        occurredAt: now,
        aggregateId: 'product-2',
        payload: {
          id: 'product-2',
        },
      };

      const originalError = new Error('Kafka connection refused');
      const { client } = createMockKafkaClient(throwError(() => originalError));

      await expect(
        builder.emitEvent(client, 'product_deleted', event),
      ).rejects.toThrow(KafkaEmitError);

      await expect(
        builder.emitEvent(client, 'product_deleted', event),
      ).rejects.toThrow('Failed to emit event to topic product_deleted');

      try {
        await builder.emitEvent(client, 'product_deleted', event);
      } catch (error) {
        expect(error).toBeInstanceOf(KafkaEmitError);
        const kafkaError = error as KafkaEmitError;
        expect(kafkaError.topic).toBe('product_deleted');
        expect(kafkaError.event).toEqual(event);
        expect(kafkaError.cause).toBe(originalError);
      }
    });

    it('should throw KafkaEmitError for product_updated event failure', async () => {
      const now = new Date().toISOString();
      const event: ProductUpdatedEvent = {
        eventId: 'test-uuid-789',
        eventType: 'product_updated',
        schemaVersion: SCHEMA_VERSION,
        occurredAt: now,
        aggregateId: 'product-3',
        payload: {
          id: 'product-3',
          name: 'Test',
          description: 'Test',
          price: 10,
          stock: 10,
          createdAt: now,
          updatedAt: now,
        },
      };

      const { client } = createMockKafkaClient(
        throwError(() => new Error('Timeout')),
      );

      await expect(
        builder.emitEvent(client, 'product_updated', event),
      ).rejects.toThrow(KafkaEmitError);
    });

    it('should throw KafkaEmitError for stock_deducted event failure', async () => {
      const now = new Date().toISOString();
      const event: StockDeductedEvent = {
        eventId: 'test-uuid-stock-fail',
        eventType: 'stock_deducted',
        schemaVersion: SCHEMA_VERSION,
        occurredAt: now,
        aggregateId: 'product-4',
        payload: {
          id: 'product-4',
          deductedQuantity: 5,
          remainingStock: 95,
          occurredAt: now,
        },
      };

      const { client } = createMockKafkaClient(
        throwError(() => new Error('Kafka unavailable')),
      );

      await expect(
        builder.emitEvent(client, 'stock_deducted', event),
      ).rejects.toThrow(KafkaEmitError);
    });

    it('should log error details on failure', async () => {
      const now = new Date().toISOString();
      const event: ProductCreatedEvent = {
        eventId: 'test-uuid-error',
        eventType: 'product_created',
        schemaVersion: SCHEMA_VERSION,
        occurredAt: now,
        aggregateId: 'product-error',
        payload: {
          id: 'product-error',
          name: 'Test',
          description: 'Test',
          price: 10,
          stock: 10,
          createdAt: now,
          updatedAt: now,
        },
      };

      const originalError = new Error('Network error');
      const { client } = createMockKafkaClient(throwError(() => originalError));

      const loggerErrorSpy = jest.spyOn(Logger.prototype, 'error');

      await expect(
        builder.emitEvent(client, 'product_created', event),
      ).rejects.toThrow();

      expect(loggerErrorSpy).toHaveBeenCalled();
    });
  });

  describe('KafkaEmitError', () => {
    it('should create error with correct properties', () => {
      const now = new Date().toISOString();
      const event: ProductDeletedEvent = {
        eventId: 'test-uuid',
        eventType: 'product_deleted',
        schemaVersion: SCHEMA_VERSION,
        occurredAt: now,
        aggregateId: 'product-1',
        payload: { id: 'product-1' },
      };
      const cause = new Error('Connection failed');

      const error = new KafkaEmitError(
        'Test error message',
        'product_deleted',
        event,
        cause,
      );

      expect(error.name).toBe('KafkaEmitError');
      expect(error.message).toBe('Test error message');
      expect(error.topic).toBe('product_deleted');
      expect(error.event).toEqual(event);
      expect(error.cause).toBe(cause);
    });

    it('should be instanceof Error', () => {
      const now = new Date().toISOString();
      const event: ProductCreatedEvent = {
        eventId: 'test-uuid',
        eventType: 'product_created',
        schemaVersion: SCHEMA_VERSION,
        occurredAt: now,
        aggregateId: 'product-1',
        payload: {
          id: 'product-1',
          name: 'Test',
          description: 'Test',
          price: 10,
          stock: 10,
          createdAt: now,
          updatedAt: now,
        },
      };

      const error = new KafkaEmitError('Failed', 'product_created', event);

      expect(error).toBeInstanceOf(Error);
    });

    it('should allow optional cause parameter', () => {
      const now = new Date().toISOString();
      const event: ProductUpdatedEvent = {
        eventId: 'test-uuid',
        eventType: 'product_updated',
        schemaVersion: SCHEMA_VERSION,
        occurredAt: now,
        aggregateId: 'product-1',
        payload: {
          id: 'product-1',
          name: 'Test',
          description: 'Test',
          price: 10,
          stock: 10,
          createdAt: now,
          updatedAt: now,
        },
      };

      const errorWithoutCause = new KafkaEmitError(
        'Failed',
        'product_updated',
        event,
      );
      expect(errorWithoutCause.cause).toBeUndefined();

      const errorWithCause = new KafkaEmitError(
        'Failed',
        'product_updated',
        event,
        new Error('Root cause'),
      );
      expect(errorWithCause.cause).toBeDefined();
    });
  });
});
