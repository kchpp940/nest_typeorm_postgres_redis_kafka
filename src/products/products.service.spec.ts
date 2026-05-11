import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { ProductsService } from './products.service';
import { Product } from './entities/product.entity';

describe('ProductsService', () => {
  let service: ProductsService;

  const mockFind = jest.fn();
  const mockFindOneBy = jest.fn();
  const mockCreate = jest.fn();
  const mockSave = jest.fn();
  const mockPreload = jest.fn();
  const mockRemove = jest.fn();

  const mockRedisGet = jest.fn();
  const mockRedisSet = jest.fn();
  const mockRedisDel = jest.fn();

  const mockKafkaEmit = jest.fn<
    unknown,
    [topic: string, payload: string | Record<string, unknown>]
  >();

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductsService,
        {
          provide: getRepositoryToken(Product),
          useValue: {
            find: mockFind,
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
          },
        },
        {
          provide: 'KAFKA_SERVICE',
          useValue: {
            emit: mockKafkaEmit,
          },
        },
      ],
    }).compile();

    service = module.get<ProductsService>(ProductsService);
    jest.clearAllMocks();

    mockRedisGet.mockResolvedValue(null);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create a product and invalidate list cache', async () => {
      const createDto = {
        name: 'Test Product',
        description: 'Test Description',
        price: 100,
        stock: 10,
      };
      const createdProduct = {
        id: '1',
        ...createDto,
        deletedAt: null,
      } as Product;

      mockCreate.mockReturnValue(createdProduct);
      mockSave.mockResolvedValue(createdProduct);

      const result = await service.create(createDto);

      expect(result).toEqual(createdProduct);
      expect(mockCreate).toHaveBeenCalledWith(createDto);
      expect(mockSave).toHaveBeenCalledWith(createdProduct);
      expect(mockRedisDel).toHaveBeenCalledWith('products:all');
      expect(mockRedisSet).toHaveBeenCalledWith(
        'products:1',
        JSON.stringify(createdProduct),
        'EX',
        3600,
      );
      expect(mockKafkaEmit).toHaveBeenCalledWith(
        'product_created',
        JSON.stringify(createdProduct),
      );
    });

    it('should emit product_created event with JSON.stringify(product) payload', async () => {
      const createDto = {
        name: 'Kafka Test Product',
        description: 'Kafka Test Description',
        price: 99.99,
        stock: 50,
      };
      const createdProduct: Product = {
        id: 'kafka-create-id',
        ...createDto,
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-01-01'),
      };

      mockCreate.mockReturnValue(createdProduct);
      mockSave.mockResolvedValue(createdProduct);

      await service.create(createDto);

      expect(mockKafkaEmit).toHaveBeenCalledTimes(1);
      expect(mockKafkaEmit).toHaveBeenCalledWith(
        'product_created',
        JSON.stringify(createdProduct),
      );

      const emittedPayload = mockKafkaEmit.mock.calls[0][1] as string;
      expect(typeof emittedPayload).toBe('string');
      const parsedPayload = JSON.parse(emittedPayload) as Record<
        string,
        unknown
      >;
      expect(parsedPayload).toEqual(
        expect.objectContaining({
          id: createdProduct.id,
          name: createdProduct.name,
          description: createdProduct.description,
          price: createdProduct.price,
          stock: createdProduct.stock,
        }),
      );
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
      expect(mockFind).not.toHaveBeenCalled();
    });

    it('should return all products from database when cache miss', async () => {
      const products = [
        { id: '1', name: 'Product 1', deletedAt: null } as Product,
        { id: '2', name: 'Product 2', deletedAt: null } as Product,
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
      const product = { id: '1', name: 'Test Product', deletedAt: null };
      mockRedisGet.mockResolvedValue(JSON.stringify(product));

      const result = await service.findOne('1');

      expect(result).toEqual(product);
      expect(mockRedisGet).toHaveBeenCalledWith('products:1');
      expect(mockFindOneBy).not.toHaveBeenCalled();
    });

    it('should return a product from database when cache miss', async () => {
      const product = {
        id: '1',
        name: 'Test Product',
        deletedAt: null,
      } as Product;
      mockRedisGet.mockResolvedValue(null);
      mockFindOneBy.mockResolvedValue(product);

      const result = await service.findOne('1');

      expect(result).toEqual(product);
      expect(mockFindOneBy).toHaveBeenCalledWith({ id: '1' });
    });

    it('should throw NotFoundException when product does not exist', async () => {
      mockRedisGet.mockResolvedValue(null);
      mockFindOneBy.mockResolvedValue(null);

      await expect(service.findOne('non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('should update a product and invalidate list cache', async () => {
      const updateDto = { name: 'Updated Name' };
      const existingProduct = {
        id: '1',
        name: 'Original Name',
        description: 'Test',
        price: 100,
        stock: 10,
        deletedAt: null,
      } as Product;
      const updatedProduct = { ...existingProduct, ...updateDto } as Product;

      mockPreload.mockResolvedValue(updatedProduct);
      mockSave.mockResolvedValue(updatedProduct);

      const result = await service.update('1', updateDto);

      expect(result).toEqual(updatedProduct);
      expect(mockPreload).toHaveBeenCalledWith({
        id: '1',
        ...updateDto,
      });
      expect(mockRedisDel).toHaveBeenCalledWith('products:all');
      expect(mockRedisSet).toHaveBeenCalledWith(
        'products:1',
        JSON.stringify(updatedProduct),
        'EX',
        3600,
      );
      expect(mockKafkaEmit).toHaveBeenCalledWith(
        'product_updated',
        JSON.stringify(updatedProduct),
      );
    });

    it('should emit product_updated event with JSON.stringify(product) payload', async () => {
      const updateDto = {
        name: 'Updated Kafka Product',
        price: 199.99,
      };
      const existingProduct: Product = {
        id: 'kafka-update-id',
        name: 'Original Kafka Product',
        description: 'Original Description',
        price: 99.99,
        stock: 50,
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-01-01'),
      };
      const updatedProduct: Product = {
        ...existingProduct,
        ...updateDto,
        updatedAt: new Date('2024-01-02'),
      };

      mockPreload.mockResolvedValue(updatedProduct);
      mockSave.mockResolvedValue(updatedProduct);

      await service.update('kafka-update-id', updateDto);

      expect(mockKafkaEmit).toHaveBeenCalledTimes(1);
      expect(mockKafkaEmit).toHaveBeenCalledWith(
        'product_updated',
        JSON.stringify(updatedProduct),
      );

      const emittedPayload = mockKafkaEmit.mock.calls[0][1] as string;
      expect(typeof emittedPayload).toBe('string');
      const parsedPayload = JSON.parse(emittedPayload) as Record<
        string,
        unknown
      >;
      expect(parsedPayload).toEqual(
        expect.objectContaining({
          id: updatedProduct.id,
          name: updatedProduct.name,
          description: updatedProduct.description,
          price: updatedProduct.price,
          stock: updatedProduct.stock,
        }),
      );
    });

    it('should throw NotFoundException when updating non-existent product', async () => {
      mockPreload.mockResolvedValue(null);

      await expect(
        service.update('non-existent', { name: 'test' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should NOT emit product_updated event when updating non-existent product', async () => {
      mockPreload.mockResolvedValue(null);

      await expect(
        service.update('non-existent', { name: 'test' }),
      ).rejects.toThrow(NotFoundException);

      expect(mockKafkaEmit).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('should remove a product and invalidate caches', async () => {
      const product = {
        id: '1',
        name: 'Test Product',
        deletedAt: null,
      } as Product;

      mockFindOneBy.mockResolvedValue(product);
      mockRemove.mockResolvedValue(undefined);

      await service.remove('1');

      expect(mockFindOneBy).toHaveBeenCalledWith({ id: '1' });
      expect(mockRedisGet).not.toHaveBeenCalled();
      expect(mockRemove).toHaveBeenCalledWith(product);
      expect(mockRedisDel).toHaveBeenCalledWith('products:all');
      expect(mockRedisDel).toHaveBeenCalledWith('products:1');
      expect(mockKafkaEmit).toHaveBeenCalledWith('product_deleted', {
        id: '1',
      });
    });

    it('should throw NotFoundException when deleting non-existent product', async () => {
      mockFindOneBy.mockResolvedValue(null);

      await expect(service.remove('non-existent')).rejects.toThrow(
        NotFoundException,
      );
      expect(mockRedisGet).not.toHaveBeenCalled();
      expect(mockRemove).not.toHaveBeenCalled();
      expect(mockRedisDel).not.toHaveBeenCalled();
      expect(mockKafkaEmit).not.toHaveBeenCalled();
    });

    it('should NOT delete cached object when database entity does not exist', async () => {
      const cachedProduct = {
        id: '1',
        name: 'Stale Cache Product',
        description: 'This should not be deleted',
        price: 100,
        stock: 10,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      mockRedisGet.mockResolvedValue(JSON.stringify(cachedProduct));
      mockFindOneBy.mockResolvedValue(null);

      await expect(service.remove('1')).rejects.toThrow(NotFoundException);

      expect(mockFindOneBy).toHaveBeenCalledWith({ id: '1' });
      expect(mockRemove).not.toHaveBeenCalled();
      expect(mockRedisDel).not.toHaveBeenCalled();
      expect(mockKafkaEmit).not.toHaveBeenCalled();
    });

    it('should clear both products:all and products:${id} caches on successful delete', async () => {
      const product = {
        id: 'test-uuid-123',
        name: 'Test Product',
        description: 'Test',
        price: 100,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as Product;

      mockFindOneBy.mockResolvedValue(product);
      mockRemove.mockResolvedValue(undefined);

      await service.remove('test-uuid-123');

      expect(mockRedisDel).toHaveBeenCalledTimes(2);
      expect(mockRedisDel).toHaveBeenCalledWith('products:all');
      expect(mockRedisDel).toHaveBeenCalledWith('products:test-uuid-123');
    });

    it('should emit product_deleted event with correct id on successful delete', async () => {
      const product = {
        id: 'event-test-id',
        name: 'Event Test Product',
        description: 'Test',
        price: 100,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as Product;

      mockFindOneBy.mockResolvedValue(product);
      mockRemove.mockResolvedValue(undefined);

      await service.remove('event-test-id');

      expect(mockKafkaEmit).toHaveBeenCalledTimes(1);
      expect(mockKafkaEmit).toHaveBeenCalledWith('product_deleted', {
        id: 'event-test-id',
      });
    });

    it('should emit product_deleted event with { id } payload (not JSON.stringify)', async () => {
      const product: Product = {
        id: 'kafka-delete-id',
        name: 'Delete Test Product',
        description: 'This will be deleted',
        price: 50.0,
        stock: 25,
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-01-01'),
      };

      mockFindOneBy.mockResolvedValue(product);
      mockRemove.mockResolvedValue(undefined);

      await service.remove('kafka-delete-id');

      expect(mockKafkaEmit).toHaveBeenCalledTimes(1);
      expect(mockKafkaEmit).toHaveBeenCalledWith('product_deleted', {
        id: 'kafka-delete-id',
      });

      const emittedPayload = mockKafkaEmit.mock.calls[0][1] as Record<
        string,
        unknown
      >;
      expect(typeof emittedPayload).toBe('object');
      expect(emittedPayload).toEqual({ id: 'kafka-delete-id' });
      expect(Object.keys(emittedPayload)).toEqual(['id']);
    });

    it('should verify entity exists in database before deletion', async () => {
      const product = {
        id: 'db-verify-id',
        name: 'DB Verify Product',
        description: 'Test',
        price: 100,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as Product;

      mockFindOneBy.mockResolvedValue(product);
      mockRemove.mockResolvedValue(undefined);

      await service.remove('db-verify-id');

      expect(mockFindOneBy).toHaveBeenCalledTimes(1);
      expect(mockRedisGet).not.toHaveBeenCalledWith('products:db-verify-id');
      expect(mockRemove).toHaveBeenCalledWith(product);
    });
  });
});
