import { Test, TestingModule } from '@nestjs/testing';
import { ProductsConsumer } from './products.consumer';
import { Product } from './entities/product.entity';

jest.mock('../observability/structured-logger', () => ({
  logInfo: jest.fn(),
  logError: jest.fn(),
  LogCategory: {
    HTTP: 'http',
    DB: 'db',
    REDIS: 'redis',
    KAFKA: 'kafka',
  },
}));

import {
  logInfo,
  logError,
  LogCategory,
} from '../observability/structured-logger';

describe('ProductsConsumer', () => {
  let consumer: ProductsConsumer;
  let loggerLogSpy: jest.SpyInstance;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProductsConsumer],
    }).compile();

    consumer = module.get<ProductsConsumer>(ProductsConsumer);
    loggerLogSpy = jest.spyOn(consumer['logger'], 'log');
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(consumer).toBeDefined();
  });

  describe('handleProductCreated', () => {
    it('should handle product_created event with string payload (JSON.stringify) and extract entityId', () => {
      const testProduct: Product = {
        id: 'product-id-1',
        name: 'Test Product',
        description: 'Test Description',
        price: 99.99,
        stock: 100,
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-01-01'),
      };
      const payload = JSON.stringify(testProduct);

      expect(() => consumer.handleProductCreated(payload)).not.toThrow();

      expect(loggerLogSpy).toHaveBeenCalledWith(
        `📢 [KAFKA] Produto Criado: ${JSON.stringify(payload)}`,
      );

      expect(logInfo).toHaveBeenCalledWith(
        expect.objectContaining({
          category: LogCategory.KAFKA,
          operation: 'consume',
          entityId: 'product-id-1',
          topic: 'product_created',
          status: 'success',
        }),
      );

      expect(logError).not.toHaveBeenCalled();
    });

    it('should handle product_created event with object payload', () => {
      const objectPayload = { id: 'obj-payload-id', name: 'Test' };

      expect(() => consumer.handleProductCreated(objectPayload)).not.toThrow();

      expect(logInfo).toHaveBeenCalledWith(
        expect.objectContaining({
          category: LogCategory.KAFKA,
          operation: 'consume',
          entityId: 'obj-payload-id',
          topic: 'product_created',
          status: 'success',
        }),
      );

      expect(logError).not.toHaveBeenCalled();
    });
  });

  describe('handleProductUpdated', () => {
    it('should handle product_updated event with string payload (JSON.stringify) and extract entityId', () => {
      const testProduct: Product = {
        id: 'product-id-2',
        name: 'Updated Product',
        description: 'Updated Description',
        price: 149.99,
        stock: 50,
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-01-02'),
      };
      const payload = JSON.stringify(testProduct);

      expect(() => consumer.handleProductUpdated(payload)).not.toThrow();

      expect(loggerLogSpy).toHaveBeenCalledWith(
        `📢 [KAFKA] Produto Atualizado: ${JSON.stringify(payload)}`,
      );

      expect(logInfo).toHaveBeenCalledWith(
        expect.objectContaining({
          category: LogCategory.KAFKA,
          operation: 'consume',
          entityId: 'product-id-2',
          topic: 'product_updated',
          status: 'success',
        }),
      );

      expect(logError).not.toHaveBeenCalled();
    });

    it('should handle product_updated event with object payload', () => {
      const objectPayload = { id: 'update-obj-id', name: 'Updated' };

      expect(() => consumer.handleProductUpdated(objectPayload)).not.toThrow();

      expect(logInfo).toHaveBeenCalledWith(
        expect.objectContaining({
          category: LogCategory.KAFKA,
          operation: 'consume',
          entityId: 'update-obj-id',
          topic: 'product_updated',
          status: 'success',
        }),
      );

      expect(logError).not.toHaveBeenCalled();
    });
  });

  describe('handleProductDeleted', () => {
    it('should handle product_deleted event with { id } object payload', () => {
      const payload = { id: 'deleted-product-id' };

      expect(() => consumer.handleProductDeleted(payload)).not.toThrow();

      expect(loggerLogSpy).toHaveBeenCalledWith(
        `📢 [KAFKA] Produto Removido - ID: ${payload.id}`,
      );

      expect(logInfo).toHaveBeenCalledWith(
        expect.objectContaining({
          category: LogCategory.KAFKA,
          operation: 'consume',
          entityId: payload.id,
          topic: 'product_deleted',
          status: 'success',
        }),
      );

      expect(logError).not.toHaveBeenCalled();
    });

    it('should handle product_deleted event with only id field', () => {
      const payload = { id: 'simple-delete-id' };

      expect(() => consumer.handleProductDeleted(payload)).not.toThrow();

      expect(loggerLogSpy).toHaveBeenCalledWith(
        `📢 [KAFKA] Produto Removido - ID: simple-delete-id`,
      );

      expect(logInfo).toHaveBeenCalledWith(
        expect.objectContaining({
          category: LogCategory.KAFKA,
          operation: 'consume',
          entityId: 'simple-delete-id',
          topic: 'product_deleted',
          status: 'success',
        }),
      );
    });
  });
});
