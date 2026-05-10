import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { ProductsService } from './products.service';
import { Product } from './entities/product.entity';
import {
  ProductEventBuilder,
  KafkaEmitError,
} from './events/product-event.builder';
import {
  ProductCreatedEvent,
  ProductDeletedEvent,
  ProductUpdatedEvent,
  SCHEMA_VERSION,
} from './events/domain-event.types';

describe('ProductsService', () => {
  let service: ProductsService;

  const mockFind = jest.fn();
  const mockFindOne = jest.fn();
  const mockFindOneBy = jest.fn();
  const mockCreate = jest.fn();
  const mockSave = jest.fn();
  const mockPreload = jest.fn();
  const mockRemove = jest.fn();

  const mockRedisGet = jest.fn();
  const mockRedisSet = jest.fn();
  const mockRedisDel = jest.fn();
  const mockRedisScan = jest.fn();

  const mockKafkaEmit = jest.fn();

  const mockBuildCreatedEvent = jest.fn();
  const mockBuildUpdatedEvent = jest.fn();
  const mockBuildDeletedEvent = jest.fn();
  const mockEmitEvent = jest.fn();

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductsService,
        {
          provide: getRepositoryToken(Product),
          useValue: {
            find: mockFind,
            findOne: mockFindOne,
            findOneBy: mockFindOneBy,
            create: mockCreate,
            save: mockSave,
            preload: mockPreload,
            remove: mockRemove,
          },
        },
        {
          provide: 'REDIS_CLIENT',
          useValue: {
            get: mockRedisGet,
            set: mockRedisSet,
            del: mockRedisDel,
            scan: mockRedisScan,
          },
        },
        {
          provide: 'KAFKA_SERVICE',
          useValue: {
            emit: mockKafkaEmit,
          },
        },
        {
          provide: ProductEventBuilder,
          useValue: {
            buildCreatedEvent: mockBuildCreatedEvent,
            buildUpdatedEvent: mockBuildUpdatedEvent,
            buildDeletedEvent: mockBuildDeletedEvent,
            emitEvent: mockEmitEvent,
          },
        },
      ],
    }).compile();

    service = module.get<ProductsService>(ProductsService);
    jest.clearAllMocks();

    mockRedisScan.mockResolvedValue(['0', []] as [string, string[]]);
    mockRedisGet.mockResolvedValue(null);
    mockEmitEvent.mockResolvedValue(undefined);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create a product and emit product_created event with correct structure', async () => {
      const createDto = {
        name: 'Test Product',
        description: 'Test Description',
        price: 100,
        stock: 10,
      };
      const now = new Date();
      const createdProduct = {
        id: '123e4567-e89b-12d3-a456-426614174000',
        ...createDto,
        createdAt: now,
        updatedAt: now,
      } as Product;

      const mockEvent: ProductCreatedEvent = {
        eventId: 'event-uuid-123',
        eventType: 'product_created',
        schemaVersion: SCHEMA_VERSION,
        occurredAt: now.toISOString(),
        aggregateId: createdProduct.id,
        payload: {
          id: createdProduct.id,
          name: createdProduct.name,
          description: createdProduct.description,
          price: createdProduct.price,
          stock: createdProduct.stock,
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
        },
      };

      mockCreate.mockReturnValue(createdProduct);
      mockSave.mockResolvedValue(createdProduct);
      mockBuildCreatedEvent.mockReturnValue(mockEvent);
      mockEmitEvent.mockResolvedValue(undefined);

      const result = await service.create(createDto);

      expect(result).toEqual(createdProduct);
      expect(mockCreate).toHaveBeenCalledWith(createDto);
      expect(mockSave).toHaveBeenCalledWith(createdProduct);
      expect(mockBuildCreatedEvent).toHaveBeenCalledWith(createdProduct);
      expect(mockEmitEvent).toHaveBeenCalledWith(
        expect.any(Object),
        'product_created',
        mockEvent,
      );
    });

    it('should throw KafkaEmitError when Kafka emit fails', async () => {
      const createDto = {
        name: 'Test Product',
        description: 'Test Description',
        price: 100,
        stock: 10,
      };
      const now = new Date();
      const createdProduct = {
        id: '123e4567-e89b-12d3-a456-426614174000',
        ...createDto,
        createdAt: now,
        updatedAt: now,
      } as Product;

      const mockEvent: ProductCreatedEvent = {
        eventId: 'event-uuid-123',
        eventType: 'product_created',
        schemaVersion: SCHEMA_VERSION,
        occurredAt: now.toISOString(),
        aggregateId: createdProduct.id,
        payload: {
          id: createdProduct.id,
          name: createdProduct.name,
          description: createdProduct.description,
          price: createdProduct.price,
          stock: createdProduct.stock,
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
        },
      };

      mockCreate.mockReturnValue(createdProduct);
      mockSave.mockResolvedValue(createdProduct);
      mockBuildCreatedEvent.mockReturnValue(mockEvent);
      mockEmitEvent.mockRejectedValue(
        new KafkaEmitError(
          'Failed to emit event to topic product_created',
          'product_created',
          mockEvent,
          new Error('Kafka connection error'),
        ),
      );

      await expect(service.create(createDto)).rejects.toThrow(KafkaEmitError);
      await expect(service.create(createDto)).rejects.toThrow(
        'Failed to emit event to topic product_created',
      );
    });

    it('should build event with correct field types', async () => {
      const createDto = {
        name: 'Test Product',
        description: 'Test Description',
        price: 99.99,
        stock: 100,
      };
      const now = new Date();
      const createdProduct: Product = {
        id: '123e4567-e89b-12d3-a456-426614174000',
        name: createDto.name,
        description: createDto.description,
        price: createDto.price,
        stock: createDto.stock,
        createdAt: now,
        updatedAt: now,
      };

      mockCreate.mockReturnValue(createdProduct);
      mockSave.mockResolvedValue(createdProduct);
      const realEventBuilder = new ProductEventBuilder();
      mockBuildCreatedEvent.mockImplementation(
        (product: Product): ProductCreatedEvent =>
          realEventBuilder.buildCreatedEvent(product),
      );
      mockEmitEvent.mockResolvedValue(undefined);

      await service.create(createDto);

      const result = mockBuildCreatedEvent.mock.results[0];
      const builtEvent: ProductCreatedEvent =
        result.value as ProductCreatedEvent;

      expect(typeof builtEvent.eventId).toBe('string');
      expect(builtEvent.eventId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
      expect(builtEvent.eventType).toBe('product_created');
      expect(builtEvent.schemaVersion).toBe(SCHEMA_VERSION);
      expect(typeof builtEvent.occurredAt).toBe('string');
      expect(() => new Date(builtEvent.occurredAt).toISOString()).not.toThrow();
      expect(builtEvent.aggregateId).toBe(createdProduct.id);
      expect(typeof builtEvent.payload.id).toBe('string');
      expect(typeof builtEvent.payload.name).toBe('string');
      expect(typeof builtEvent.payload.price).toBe('number');
      expect(typeof builtEvent.payload.stock).toBe('number');
    });
  });

  describe('update', () => {
    it('should update a product and emit product_updated event with correct structure', async () => {
      const updateDto = { name: 'Updated Name' };
      const now = new Date();
      const existingProduct = {
        id: '123e4567-e89b-12d3-a456-426614174000',
        name: 'Original Name',
        description: 'Test',
        price: 100,
        stock: 10,
        createdAt: now,
        updatedAt: now,
      } as Product;
      const updatedProduct = { ...existingProduct, ...updateDto } as Product;

      const mockEvent: ProductUpdatedEvent = {
        eventId: 'event-uuid-456',
        eventType: 'product_updated',
        schemaVersion: SCHEMA_VERSION,
        occurredAt: now.toISOString(),
        aggregateId: updatedProduct.id,
        payload: {
          id: updatedProduct.id,
          name: updatedProduct.name,
          description: updatedProduct.description,
          price: updatedProduct.price,
          stock: updatedProduct.stock,
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
        },
      };

      mockFindOne.mockResolvedValue(existingProduct);
      mockPreload.mockResolvedValue(updatedProduct);
      mockSave.mockResolvedValue(updatedProduct);
      mockBuildUpdatedEvent.mockReturnValue(mockEvent);
      mockEmitEvent.mockResolvedValue(undefined);

      const result = await service.update(
        '123e4567-e89b-12d3-a456-426614174000',
        updateDto,
      );

      expect(result).toEqual(updatedProduct);
      expect(mockBuildUpdatedEvent).toHaveBeenCalledWith(updatedProduct);
      expect(mockEmitEvent).toHaveBeenCalledWith(
        expect.any(Object),
        'product_updated',
        mockEvent,
      );
    });

    it('should throw KafkaEmitError when Kafka emit fails during update', async () => {
      const updateDto = { name: 'Updated Name' };
      const now = new Date();
      const existingProduct = {
        id: '123e4567-e89b-12d3-a456-426614174000',
        name: 'Original Name',
        description: 'Test',
        price: 100,
        stock: 10,
        createdAt: now,
        updatedAt: now,
      } as Product;
      const updatedProduct = { ...existingProduct, ...updateDto } as Product;

      const mockEvent: ProductUpdatedEvent = {
        eventId: 'event-uuid-456',
        eventType: 'product_updated',
        schemaVersion: SCHEMA_VERSION,
        occurredAt: now.toISOString(),
        aggregateId: updatedProduct.id,
        payload: {
          id: updatedProduct.id,
          name: updatedProduct.name,
          description: updatedProduct.description,
          price: updatedProduct.price,
          stock: updatedProduct.stock,
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
        },
      };

      mockFindOne.mockResolvedValue(existingProduct);
      mockPreload.mockResolvedValue(updatedProduct);
      mockSave.mockResolvedValue(updatedProduct);
      mockBuildUpdatedEvent.mockReturnValue(mockEvent);
      mockEmitEvent.mockRejectedValue(
        new KafkaEmitError(
          'Failed to emit event to topic product_updated',
          'product_updated',
          mockEvent,
          new Error('Kafka connection error'),
        ),
      );

      await expect(
        service.update('123e4567-e89b-12d3-a456-426614174000', updateDto),
      ).rejects.toThrow(KafkaEmitError);
    });

    it('should throw NotFoundException when updating non-existent product', async () => {
      mockPreload.mockResolvedValue(null);

      await expect(
        service.update('non-existent-id', { name: 'test' }),
      ).rejects.toThrow(NotFoundException);
      expect(mockPreload).toHaveBeenCalled();
      expect(mockBuildUpdatedEvent).not.toHaveBeenCalled();
      expect(mockEmitEvent).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('should remove a product and emit product_deleted event with correct structure', async () => {
      const now = new Date();
      const product = {
        id: '123e4567-e89b-12d3-a456-426614174000',
        name: 'Test Product',
        description: 'Test',
        price: 100,
        stock: 10,
        createdAt: now,
        updatedAt: now,
      } as Product;

      const mockEvent: ProductDeletedEvent = {
        eventId: 'event-uuid-789',
        eventType: 'product_deleted',
        schemaVersion: SCHEMA_VERSION,
        occurredAt: new Date().toISOString(),
        aggregateId: product.id,
        payload: {
          id: product.id,
        },
      };

      mockFindOneBy.mockResolvedValue(product);
      mockRemove.mockResolvedValue(product);
      mockBuildDeletedEvent.mockReturnValue(mockEvent);
      mockEmitEvent.mockResolvedValue(undefined);

      await service.remove('123e4567-e89b-12d3-a456-426614174000');

      expect(mockFindOneBy).toHaveBeenCalled();
      expect(mockRemove).toHaveBeenCalledWith(product);
      expect(mockBuildDeletedEvent).toHaveBeenCalledWith(product.id);
      expect(mockEmitEvent).toHaveBeenCalledWith(
        expect.any(Object),
        'product_deleted',
        mockEvent,
      );
    });

    it('should throw KafkaEmitError when Kafka emit fails during delete', async () => {
      const now = new Date();
      const product = {
        id: '123e4567-e89b-12d3-a456-426614174000',
        name: 'Test Product',
        description: 'Test',
        price: 100,
        stock: 10,
        createdAt: now,
        updatedAt: now,
      } as Product;

      const mockEvent: ProductDeletedEvent = {
        eventId: 'event-uuid-789',
        eventType: 'product_deleted',
        schemaVersion: SCHEMA_VERSION,
        occurredAt: new Date().toISOString(),
        aggregateId: product.id,
        payload: {
          id: product.id,
        },
      };

      mockFindOneBy.mockResolvedValue(product);
      mockRemove.mockResolvedValue(product);
      mockBuildDeletedEvent.mockReturnValue(mockEvent);
      mockEmitEvent.mockRejectedValue(
        new KafkaEmitError(
          'Failed to emit event to topic product_deleted',
          'product_deleted',
          mockEvent,
          new Error('Kafka connection error'),
        ),
      );

      await expect(
        service.remove('123e4567-e89b-12d3-a456-426614174000'),
      ).rejects.toThrow(KafkaEmitError);
    });

    it('should throw NotFoundException when deleting non-existent product', async () => {
      mockFindOneBy.mockResolvedValue(null);

      await expect(service.remove('non-existent')).rejects.toThrow(
        NotFoundException,
      );
      expect(mockBuildDeletedEvent).not.toHaveBeenCalled();
      expect(mockEmitEvent).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('should return all products from cache', async () => {
      const cachedProducts = [
        { id: '1', name: 'Product 1', deletedAt: null },
        { id: '2', name: 'Product 2', deletedAt: null },
      ];
      mockRedisGet.mockResolvedValue(JSON.stringify(cachedProducts));

      const result = await service.findAll();

      expect(result).toEqual(cachedProducts);
      expect(mockRedisGet).toHaveBeenCalledWith('products:all');
    });

    it('should return all products from database when cache miss', async () => {
      const products = [
        { id: '1', name: 'Product 1' } as Product,
        { id: '2', name: 'Product 2' } as Product,
      ];
      mockRedisGet.mockResolvedValue(null);
      mockFind.mockResolvedValue(products);

      const result = await service.findAll();

      expect(result).toEqual(products);
      expect(mockFind).toHaveBeenCalled();
      expect(mockRedisSet).toHaveBeenCalledWith(
        'products:all',
        JSON.stringify(products),
        'EX',
        3600,
      );
    });
  });

  describe('findOne', () => {
    it('should return a product from cache', async () => {
      const product = { id: '1', name: 'Test Product' };
      mockRedisGet.mockResolvedValue(JSON.stringify(product));

      const result = await service.findOne('1');

      expect(result).toEqual(product);
      expect(mockRedisGet).toHaveBeenCalledWith('products:1');
    });

    it('should return a product from database when cache miss', async () => {
      const product = {
        id: '1',
        name: 'Test Product',
      } as Product;
      mockRedisGet.mockResolvedValue(null);
      mockFindOneBy.mockResolvedValue(product);

      const result = await service.findOne('1');

      expect(result).toEqual(product);
      expect(mockRedisSet).toHaveBeenCalledWith(
        'products:1',
        JSON.stringify(product),
        'EX',
        3600,
      );
    });

    it('should throw NotFoundException when product does not exist', async () => {
      mockRedisGet.mockResolvedValue(null);
      mockFindOneBy.mockResolvedValue(null);

      await expect(service.findOne('non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
