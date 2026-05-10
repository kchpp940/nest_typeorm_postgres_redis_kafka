import { Test, TestingModule } from '@nestjs/testing';
import { ProductsConsumer } from './products.consumer';
import {
  ProductCreatedEvent,
  ProductDeletedEvent,
  ProductUpdatedEvent,
  StockDeductedEvent,
  SCHEMA_VERSION,
} from './events/domain-event.types';

describe('ProductsConsumer', () => {
  let consumer: ProductsConsumer;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ProductsConsumer],
    }).compile();

    consumer = module.get<ProductsConsumer>(ProductsConsumer);
  });

  it('should be defined', () => {
    expect(consumer).toBeDefined();
  });

  describe('handleProductCreated', () => {
    it('should handle new format product_created event', () => {
      const now = new Date().toISOString();
      const event: ProductCreatedEvent = {
        eventId: '123e4567-e89b-12d3-a456-426614174000',
        eventType: 'product_created',
        schemaVersion: SCHEMA_VERSION,
        occurredAt: now,
        aggregateId: 'product-id-1',
        payload: {
          id: 'product-id-1',
          name: 'Test Product',
          description: 'Test Description',
          price: 99.99,
          stock: 100,
          createdAt: now,
          updatedAt: now,
        },
      };

      expect(() => consumer.handleProductCreated(event)).not.toThrow();
    });

    it('should handle legacy format product_created event (JSON string)', () => {
      const legacyEvent = JSON.stringify({
        id: 'product-id-1',
        name: 'Legacy Product',
        price: 50,
        stock: 10,
      });

      expect(() => consumer.handleProductCreated(legacyEvent)).not.toThrow();
    });

    it('should handle legacy format product_created event (plain object)', () => {
      const legacyEvent = {
        id: 'product-id-1',
        name: 'Legacy Product',
        price: 50,
        stock: 10,
      };

      expect(() => consumer.handleProductCreated(legacyEvent)).not.toThrow();
    });

    it('should handle invalid payload gracefully', () => {
      expect(() => consumer.handleProductCreated(null)).not.toThrow();
      expect(() => consumer.handleProductCreated(undefined)).not.toThrow();
      expect(() =>
        consumer.handleProductCreated('invalid-json-{'),
      ).not.toThrow();
    });
  });

  describe('handleProductUpdated', () => {
    it('should handle new format product_updated event', () => {
      const now = new Date().toISOString();
      const event: ProductUpdatedEvent = {
        eventId: '123e4567-e89b-12d3-a456-426614174001',
        eventType: 'product_updated',
        schemaVersion: SCHEMA_VERSION,
        occurredAt: now,
        aggregateId: 'product-id-2',
        payload: {
          id: 'product-id-2',
          name: 'Updated Product',
          description: 'Updated Description',
          price: 199.99,
          stock: 50,
          createdAt: now,
          updatedAt: now,
        },
      };

      expect(() => consumer.handleProductUpdated(event)).not.toThrow();
    });

    it('should handle legacy format product_updated event', () => {
      const legacyEvent = JSON.stringify({
        id: 'product-id-2',
        name: 'Legacy Updated Product',
        price: 60,
      });

      expect(() => consumer.handleProductUpdated(legacyEvent)).not.toThrow();
    });
  });

  describe('handleProductDeleted', () => {
    it('should handle new format product_deleted event', () => {
      const now = new Date().toISOString();
      const event: ProductDeletedEvent = {
        eventId: '123e4567-e89b-12d3-a456-426614174002',
        eventType: 'product_deleted',
        schemaVersion: SCHEMA_VERSION,
        occurredAt: now,
        aggregateId: 'product-id-3',
        payload: {
          id: 'product-id-3',
        },
      };

      expect(() => consumer.handleProductDeleted(event)).not.toThrow();
    });

    it('should handle legacy format product_deleted event (object with id)', () => {
      const legacyEvent = { id: 'product-id-3' };

      expect(() => consumer.handleProductDeleted(legacyEvent)).not.toThrow();
    });

    it('should handle legacy format product_deleted event (JSON string)', () => {
      const legacyEvent = JSON.stringify({ id: 'product-id-3' });

      expect(() => consumer.handleProductDeleted(legacyEvent)).not.toThrow();
    });

    it('should handle legacy format product_deleted event (string id)', () => {
      expect(() => consumer.handleProductDeleted('product-id-3')).not.toThrow();
    });

    it('should handle invalid deleted payload gracefully', () => {
      expect(() => consumer.handleProductDeleted(null)).not.toThrow();
      expect(() => consumer.handleProductDeleted(undefined)).not.toThrow();
      expect(() => consumer.handleProductDeleted({})).not.toThrow();
      expect(() =>
        consumer.handleProductDeleted({ name: 'no-id' }),
      ).not.toThrow();
    });
  });

  describe('handleStockDeducted', () => {
    it('should handle new format stock_deducted event', () => {
      const now = new Date().toISOString();
      const event: StockDeductedEvent = {
        eventId: '123e4567-e89b-12d3-a456-426614174003',
        eventType: 'stock_deducted',
        schemaVersion: SCHEMA_VERSION,
        occurredAt: now,
        aggregateId: 'product-id-4',
        payload: {
          id: 'product-id-4',
          deductedQuantity: 5,
          remainingStock: 95,
          reason: 'order-placed',
          occurredAt: now,
        },
      };

      expect(() => consumer.handleStockDeducted(event)).not.toThrow();
    });

    it('should handle legacy format stock_deducted event (JSON string)', () => {
      const legacyEvent = JSON.stringify({
        id: 'product-id-4',
        deductedQuantity: 10,
        remainingStock: 90,
      });

      expect(() => consumer.handleStockDeducted(legacyEvent)).not.toThrow();
    });

    it('should handle legacy format stock_deducted event (plain object)', () => {
      const legacyEvent = {
        id: 'product-id-4',
        quantity: 5,
      };

      expect(() => consumer.handleStockDeducted(legacyEvent)).not.toThrow();
    });

    it('should handle invalid stock_deducted payload gracefully', () => {
      expect(() => consumer.handleStockDeducted(null)).not.toThrow();
      expect(() => consumer.handleStockDeducted(undefined)).not.toThrow();
      expect(() => consumer.handleStockDeducted({})).not.toThrow();
      expect(() => consumer.handleStockDeducted('invalid-json-')).not.toThrow();
    });
  });
});
