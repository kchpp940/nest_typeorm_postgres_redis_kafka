import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { ProductsService } from './products.service';
import { Product } from './entities/product.entity';
import { ProductNameConflictException } from './exceptions/product-name-conflict.exception';

describe('ProductsService', () => {
  let service: ProductsService;

  const mockFind = jest.fn();
  const mockFindOne = jest.fn();
  const mockCreate = jest.fn();
  const mockSave = jest.fn();
  const mockPreload = jest.fn();
  const mockSoftDelete = jest.fn();
  const mockCreateQueryBuilder = jest.fn();
  const mockWhere = jest.fn();
  const mockAndWhere = jest.fn();
  const mockGetOne = jest.fn();

  const mockRedisGet = jest.fn();
  const mockRedisSet = jest.fn();
  const mockRedisDel = jest.fn();
  const mockRedisScan = jest.fn();

  const mockKafkaEmit = jest.fn();

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductsService,
        {
          provide: getRepositoryToken(Product),
          useValue: {
            find: mockFind,
            findOne: mockFindOne,
            create: mockCreate,
            save: mockSave,
            preload: mockPreload,
            softDelete: mockSoftDelete,
            createQueryBuilder: mockCreateQueryBuilder,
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
      ],
    }).compile();

    service = module.get<ProductsService>(ProductsService);
    jest.clearAllMocks();

    mockRedisScan.mockResolvedValue(['0', []] as [string, string[]]);
    mockRedisGet.mockResolvedValue(null);

    mockCreateQueryBuilder.mockReturnValue({
      where: mockWhere.mockReturnThis(),
      andWhere: mockAndWhere.mockReturnThis(),
      getOne: mockGetOne.mockResolvedValue(null),
    });
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create a product and clear all product caches', async () => {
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
      expect(mockRedisScan).toHaveBeenCalled();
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
  });

  describe('clearAllProductCaches', () => {
    it('should clear all products:* cache keys using SCAN', async () => {
      mockRedisScan
        .mockResolvedValueOnce([
          '10',
          ['products:all', 'products:list:page:1'],
        ] as [string, string[]])
        .mockResolvedValueOnce([
          '0',
          ['products:1', 'products:list:category:electronics'],
        ] as [string, string[]]);

      const createDto = {
        name: 'Test',
        description: 'Test',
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

      await service.create(createDto);

      expect(mockRedisScan).toHaveBeenCalledTimes(2);
      expect(mockRedisDel).toHaveBeenCalledWith(
        'products:all',
        'products:list:page:1',
        'products:1',
        'products:list:category:electronics',
      );
    });

    it('should use products:* pattern to match only product-related cache keys', async () => {
      mockRedisScan
        .mockResolvedValueOnce([
          '10',
          ['products:all', 'products:list:page:1'],
        ] as [string, string[]])
        .mockResolvedValueOnce([
          '0',
          ['products:1', 'products:list:category:books'],
        ] as [string, string[]]);

      const createDto = {
        name: 'Test',
        description: 'Test',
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

      await service.create(createDto);

      expect(mockRedisScan).toHaveBeenCalledWith(
        '0',
        'MATCH',
        'products:*',
        'COUNT',
        '100',
      );
    });

    it('should handle no matching keys gracefully', async () => {
      mockRedisScan.mockResolvedValue(['0', []] as [string, string[]]);

      const createDto = {
        name: 'Test',
        description: 'Test',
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

      await service.create(createDto);

      expect(mockRedisDel).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('should return all non-deleted products from cache', async () => {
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

    it('should return all non-deleted products from database when cache miss', async () => {
      const products = [
        { id: '1', name: 'Product 1', deletedAt: null } as Product,
        { id: '2', name: 'Product 2', deletedAt: null } as Product,
      ];
      mockRedisGet.mockResolvedValue(null);
      mockFind.mockResolvedValue(products);

      const result = await service.findAll();

      expect(result).toEqual(products);
      expect(mockFind).toHaveBeenCalledWith({ withDeleted: false });
      expect(mockRedisSet).toHaveBeenCalledWith(
        'products:all',
        JSON.stringify(products),
        'EX',
        3600,
      );
    });

    it('should not include deleted products in results', async () => {
      const activeProducts = [
        { id: '1', name: 'Active Product', deletedAt: null } as Product,
      ];
      mockRedisGet.mockResolvedValue(null);
      mockFind.mockResolvedValue(activeProducts);

      const result = await service.findAll();

      expect(result).toHaveLength(1);
      expect(result[0].deletedAt).toBeNull();
    });
  });

  describe('findOne', () => {
    it('should return a non-deleted product from cache', async () => {
      const product = { id: '1', name: 'Test Product', deletedAt: null };
      mockRedisGet.mockResolvedValue(JSON.stringify(product));

      const result = await service.findOne('1');

      expect(result).toEqual(product);
      expect(mockRedisGet).toHaveBeenCalledWith('products:1');
      expect(mockFindOne).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException when product is deleted in cache', async () => {
      const deletedProduct = {
        id: '1',
        name: 'Deleted Product',
        deletedAt: new Date().toISOString(),
      };
      mockRedisGet.mockResolvedValue(JSON.stringify(deletedProduct));

      await expect(service.findOne('1')).rejects.toThrow(NotFoundException);
      await expect(service.findOne('1')).rejects.toThrow(
        'Product with ID 1 not found',
      );
    });

    it('should return a non-deleted product from database when cache miss', async () => {
      const product = {
        id: '1',
        name: 'Test Product',
        deletedAt: null,
      } as Product;
      mockRedisGet.mockResolvedValue(null);
      mockFindOne.mockResolvedValue(product);

      const result = await service.findOne('1');

      expect(result).toEqual(product);
      expect(mockFindOne).toHaveBeenCalledWith({
        where: { id: '1' },
        withDeleted: false,
      });
    });

    it('should throw NotFoundException when product does not exist', async () => {
      mockRedisGet.mockResolvedValue(null);
      mockFindOne.mockResolvedValue(null);

      await expect(service.findOne('non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('should update a non-deleted product and clear all product caches', async () => {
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

      mockFindOne.mockResolvedValue(existingProduct);
      mockPreload.mockResolvedValue(updatedProduct);
      mockSave.mockResolvedValue(updatedProduct);

      const result = await service.update('1', updateDto);

      expect(result).toEqual(updatedProduct);
      expect(mockFindOne).toHaveBeenCalledWith({
        where: { id: '1' },
        withDeleted: false,
      });
      expect(mockRedisScan).toHaveBeenCalled();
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

    it('should throw NotFoundException when updating deleted product', async () => {
      mockFindOne.mockResolvedValue(null);

      await expect(
        service.update('deleted-id', { name: 'test' }),
      ).rejects.toThrow(NotFoundException);
      expect(mockPreload).not.toHaveBeenCalled();
    });
  });

  describe('remove (soft delete)', () => {
    it('should soft delete a product and clear all product caches', async () => {
      const product = {
        id: '1',
        name: 'Test Product',
        deletedAt: null,
      } as Product;

      mockFindOne.mockResolvedValue(product);
      mockSoftDelete.mockResolvedValue({ affected: 1 });
      mockRedisScan.mockResolvedValue([
        '0',
        ['products:all', 'products:1', 'products:list:page:1'],
      ] as [string, string[]]);

      await service.remove('1');

      expect(mockFindOne).toHaveBeenCalledWith({
        where: { id: '1' },
        withDeleted: true,
      });
      expect(mockSoftDelete).toHaveBeenCalledWith('1');
      expect(mockRedisDel).toHaveBeenCalledWith(
        'products:all',
        'products:1',
        'products:list:page:1',
      );
      expect(mockKafkaEmit).toHaveBeenCalledWith('product_deleted', {
        id: '1',
      });
    });

    it('should clear products:all cache on soft delete', async () => {
      const product = {
        id: '1',
        name: 'Test Product',
        deletedAt: null,
      } as Product;

      mockFindOne.mockResolvedValue(product);
      mockSoftDelete.mockResolvedValue({ affected: 1 });
      mockRedisScan.mockResolvedValue(['0', ['products:all']] as [
        string,
        string[],
      ]);

      await service.remove('1');

      expect(mockRedisDel).toHaveBeenCalledWith('products:all');
    });

    it('should clear products:list:* pagination caches on soft delete', async () => {
      const product = {
        id: '1',
        name: 'Test Product',
        deletedAt: null,
      } as Product;

      mockFindOne.mockResolvedValue(product);
      mockSoftDelete.mockResolvedValue({ affected: 1 });
      mockRedisScan.mockResolvedValue([
        '0',
        [
          'products:list:page:1',
          'products:list:page:2',
          'products:list:filter:active',
        ],
      ] as [string, string[]]);

      await service.remove('1');

      expect(mockRedisDel).toHaveBeenCalledWith(
        'products:list:page:1',
        'products:list:page:2',
        'products:list:filter:active',
      );
    });

    it('should clear products:{id} individual cache on soft delete', async () => {
      const product = {
        id: 'abc-123',
        name: 'Test Product',
        deletedAt: null,
      } as Product;

      mockFindOne.mockResolvedValue(product);
      mockSoftDelete.mockResolvedValue({ affected: 1 });
      mockRedisScan.mockResolvedValue(['0', ['products:abc-123']] as [
        string,
        string[],
      ]);

      await service.remove('abc-123');

      expect(mockRedisDel).toHaveBeenCalledWith('products:abc-123');
    });

    it('should be idempotent when deleting already deleted product', async () => {
      const deletedProduct = {
        id: '1',
        name: 'Deleted Product',
        deletedAt: new Date(),
      } as Product;

      mockFindOne.mockResolvedValue(deletedProduct);

      await service.remove('1');

      expect(mockSoftDelete).not.toHaveBeenCalled();
      expect(mockRedisScan).not.toHaveBeenCalled();
      expect(mockRedisDel).not.toHaveBeenCalled();
      expect(mockKafkaEmit).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException when deleting non-existent product', async () => {
      mockFindOne.mockResolvedValue(null);

      await expect(service.remove('non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should emit product_deleted event exactly once on repeated deletes', async () => {
      const activeProduct = {
        id: '1',
        name: 'Test Product',
        deletedAt: null,
      } as Product;

      const deletedProduct = {
        ...activeProduct,
        deletedAt: new Date(),
      } as Product;

      mockFindOne
        .mockResolvedValueOnce(activeProduct)
        .mockResolvedValueOnce(deletedProduct);
      mockSoftDelete.mockResolvedValue({ affected: 1 });

      await service.remove('1');
      await service.remove('1');

      expect(mockKafkaEmit).toHaveBeenCalledTimes(1);
      expect(mockKafkaEmit).toHaveBeenCalledWith('product_deleted', {
        id: '1',
      });
    });
  });

  describe('product name uniqueness constraint', () => {
    describe('create', () => {
      it('should throw ProductNameConflictException when creating product with duplicate name', async () => {
        const createDto = {
          name: 'Existing Product',
          description: 'Test',
          price: 100,
          stock: 10,
        };
        const existingProduct = {
          id: 'existing-id',
          name: 'Existing Product',
          deletedAt: null,
        } as Product;

        mockGetOne.mockResolvedValue(existingProduct);

        await expect(service.create(createDto)).rejects.toThrow(
          ProductNameConflictException,
        );
        await expect(service.create(createDto)).rejects.toThrow(
          'Product name "Existing Product" already exists',
        );
        expect(mockCreate).not.toHaveBeenCalled();
        expect(mockSave).not.toHaveBeenCalled();
      });

      it('should allow creating product with name of soft-deleted product', async () => {
        const createDto = {
          name: 'Deleted Product',
          description: 'Test',
          price: 100,
          stock: 10,
        };
        const createdProduct = {
          id: 'new-id',
          ...createDto,
          deletedAt: null,
        } as Product;

        mockGetOne.mockResolvedValue(null);
        mockCreate.mockReturnValue(createdProduct);
        mockSave.mockResolvedValue(createdProduct);

        const result = await service.create(createDto);

        expect(result).toEqual(createdProduct);
        expect(mockCreate).toHaveBeenCalledWith(createDto);
        expect(mockSave).toHaveBeenCalledWith(createdProduct);
      });

      it('should not count soft-deleted products as name conflict in checkNameConflict query', async () => {
        const createDto = {
          name: 'Same Name',
          description: 'Test',
          price: 100,
          stock: 10,
        };
        const createdProduct = {
          id: 'new-id',
          ...createDto,
          deletedAt: null,
        } as Product;

        mockGetOne.mockResolvedValue(null);
        mockCreate.mockReturnValue(createdProduct);
        mockSave.mockResolvedValue(createdProduct);

        const result = await service.create(createDto);

        expect(result).toEqual(createdProduct);
        expect(mockAndWhere).toHaveBeenCalledWith('product.deletedAt IS NULL');
      });
    });

    describe('update', () => {
      it('should allow keeping the same name when updating', async () => {
        const updateDto = { description: 'Updated Description' };
        const existingProduct = {
          id: '1',
          name: 'Original Name',
          description: 'Original',
          price: 100,
          stock: 10,
          deletedAt: null,
        } as Product;
        const updatedProduct = {
          ...existingProduct,
          description: 'Updated Description',
        } as Product;

        mockFindOne.mockResolvedValue(existingProduct);
        mockPreload.mockResolvedValue(updatedProduct);
        mockSave.mockResolvedValue(updatedProduct);

        const result = await service.update('1', updateDto);

        expect(result).toEqual(updatedProduct);
        expect(mockCreateQueryBuilder).not.toHaveBeenCalled();
      });

      it('should allow updating to a name that was previously deleted', async () => {
        const updateDto = { name: 'Deleted Product Name' };
        const existingProduct = {
          id: '1',
          name: 'Original Name',
          description: 'Test',
          price: 100,
          stock: 10,
          deletedAt: null,
        } as Product;
        const updatedProduct = {
          ...existingProduct,
          name: 'Deleted Product Name',
        } as Product;

        mockFindOne.mockResolvedValue(existingProduct);
        mockGetOne.mockResolvedValue(null);
        mockPreload.mockResolvedValue(updatedProduct);
        mockSave.mockResolvedValue(updatedProduct);

        const result = await service.update('1', updateDto);

        expect(result).toEqual(updatedProduct);
      });

      it('should throw ProductNameConflictException when updating to existing product name', async () => {
        const updateDto = { name: 'Existing Product' };
        const existingProduct = {
          id: '1',
          name: 'Original Name',
          description: 'Test',
          price: 100,
          stock: 10,
          deletedAt: null,
        } as Product;
        const conflictProduct = {
          id: '2',
          name: 'Existing Product',
          deletedAt: null,
        } as Product;

        mockFindOne.mockResolvedValue(existingProduct);
        mockGetOne.mockResolvedValue(conflictProduct);

        await expect(service.update('1', updateDto)).rejects.toThrow(
          ProductNameConflictException,
        );
        await expect(service.update('1', updateDto)).rejects.toThrow(
          'Product name "Existing Product" already exists',
        );
        expect(mockPreload).not.toHaveBeenCalled();
        expect(mockSave).not.toHaveBeenCalled();
      });
    });
  });
});
