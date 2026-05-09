import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ProductsService } from './products.service';
import { Product } from './entities/product.entity';
import { SearchProductsDto, SortOrder } from './dto/search-products.dto';

describe('ProductsService', () => {
  let service: ProductsService;
  let mockProductRepository: Partial<Repository<Product>>;
  let mockRedis: Record<string, jest.Mock>;
  let mockKafka: Record<string, jest.Mock>;
  let mockQb: Partial<SelectQueryBuilder<Product>>;

  const mockProducts: Product[] = [
    {
      id: '1',
      name: 'Test Product 1',
      description: 'Description 1',
      price: 100,
      stock: 50,
      createdAt: new Date('2024-01-03T00:00:00Z'),
      updatedAt: new Date('2024-01-03T00:00:00Z'),
    },
    {
      id: '2',
      name: 'Test Product 2',
      description: 'Description 2',
      price: 200,
      stock: 10,
      createdAt: new Date('2024-01-02T00:00:00Z'),
      updatedAt: new Date('2024-01-02T00:00:00Z'),
    },
    {
      id: '3',
      name: 'Another Item',
      description: 'Different product',
      price: 50,
      stock: 5,
      createdAt: new Date('2024-01-01T00:00:00Z'),
      updatedAt: new Date('2024-01-01T00:00:00Z'),
    },
  ];

  const encodeCursor = (product: Product): string => {
    const data = {
      createdAt: product.createdAt.toISOString(),
      id: product.id,
    };
    return Buffer.from(JSON.stringify(data)).toString('base64');
  };

  const setupQbChain = (products: Product[]) => {
    mockQb = {
      andWhere: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue(products),
      createQueryBuilder: jest.fn().mockReturnThis(),
    } as unknown as Partial<SelectQueryBuilder<Product>>;
    (mockProductRepository.createQueryBuilder as jest.Mock).mockReturnValue(
      mockQb,
    );
  };

  beforeEach(async () => {
    mockProductRepository = {
      create: jest.fn().mockImplementation((dto) => dto as Product),
      save: jest.fn().mockImplementation((product) =>
        Promise.resolve({
          ...product,
          id: 'new-id',
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      ),
      find: jest.fn().mockResolvedValue(mockProducts),
      findOneBy: jest
        .fn()
        .mockImplementation(({ id }) =>
          Promise.resolve(mockProducts.find((p) => p.id === id)),
        ),
      preload: jest.fn().mockImplementation(({ id, ...dto }) => {
        const existing = mockProducts.find((p) => p.id === id);
        return Promise.resolve(existing ? { ...existing, ...dto } : null);
      }),
      remove: jest.fn().mockResolvedValue(undefined),
      createQueryBuilder: jest.fn(),
    };

    mockRedis = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue('OK'),
      del: jest.fn().mockResolvedValue(1),
      scan: jest.fn().mockResolvedValue(['0', []] as [string, string[]]),
    };

    mockKafka = {
      emit: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductsService,
        {
          provide: getRepositoryToken(Product),
          useValue: mockProductRepository,
        },
        {
          provide: 'REDIS_CLIENT',
          useValue: mockRedis,
        },
        {
          provide: 'KAFKA_SERVICE',
          useValue: mockKafka,
        },
      ],
    }).compile();

    service = module.get<ProductsService>(ProductsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('search', () => {
    it('should return paginated result with cache miss', async () => {
      setupQbChain(mockProducts.slice(0, 2));

      const searchDto: SearchProductsDto = { limit: 2 };
      const result = await service.search(searchDto);

      expect(mockRedis.get).toHaveBeenCalled();
      expect(mockRedis.set).toHaveBeenCalled();
      expect(result.items.length).toBe(2);
      expect(result.hasMore).toBe(false);
      expect(result.nextCursor).toBeNull();
    });

    it('should return cached result on cache hit', async () => {
      const cachedResult = {
        items: mockProducts.slice(0, 1),
        nextCursor: null,
        hasMore: false,
      };
      mockRedis.get.mockResolvedValue(JSON.stringify(cachedResult));

      const result = await service.search({});

      expect(mockRedis.get).toHaveBeenCalled();
      expect(mockRedis.set).not.toHaveBeenCalled();
      expect(mockProductRepository.createQueryBuilder).not.toHaveBeenCalled();
      expect(result.items.length).toBe(1);
    });

    it('should use default limit when not specified', async () => {
      setupQbChain(mockProducts);

      await service.search({});

      expect(mockQb.limit).toHaveBeenCalledWith(21);
    });

    it('should cap limit to max 100', async () => {
      setupQbChain(mockProducts);

      await service.search({ limit: 200 });

      expect(mockQb.limit).toHaveBeenCalledWith(101);
    });

    it('should return next cursor when has more items', async () => {
      setupQbChain(mockProducts.slice(0, 3));

      const result = await service.search({ limit: 2 });

      expect(result.items.length).toBe(2);
      expect(result.hasMore).toBe(true);
      expect(result.nextCursor).toBeDefined();
    });

    it('should handle empty results', async () => {
      setupQbChain([]);

      const result = await service.search({ keyword: 'nonexistent' });

      expect(result.items.length).toBe(0);
      expect(result.hasMore).toBe(false);
      expect(result.nextCursor).toBeNull();
    });

    it('should throw BadRequestException for invalid cursor', async () => {
      await expect(
        service.search({ cursor: 'invalid-base64!!' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should apply cursor pagination with DESC order', async () => {
      setupQbChain(mockProducts.slice(1, 3));

      const cursor = encodeCursor(mockProducts[0]);
      await service.search({ cursor, sortOrder: SortOrder.DESC, limit: 10 });

      expect(mockQb.andWhere).toHaveBeenCalled();
    });

    it('should apply cursor pagination with ASC order', async () => {
      setupQbChain(mockProducts.slice(0, 2));

      const cursor = encodeCursor(mockProducts[2]);
      await service.search({ cursor, sortOrder: SortOrder.ASC, limit: 10 });

      expect(mockQb.andWhere).toHaveBeenCalled();
    });

    it('should generate different cache keys for different parameters', async () => {
      setupQbChain([]);

      const dto1: SearchProductsDto = { keyword: 'test' };
      const dto2: SearchProductsDto = { keyword: 'other' };

      await service.search(dto1);
      const firstCall = mockRedis.set.mock.calls[0] as unknown[];
      const firstCallKey = firstCall[0] as string;

      mockRedis.get.mockClear();
      mockRedis.set.mockClear();
      setupQbChain([]);

      await service.search(dto2);
      const secondCall = mockRedis.set.mock.calls[0] as unknown[];
      const secondCallKey = secondCall[0] as string;

      expect(firstCallKey).not.toBe(secondCallKey);
    });
  });

  describe('findAll', () => {
    it('should delegate to search with empty params', async () => {
      setupQbChain(mockProducts);
      const spy = jest.spyOn(service, 'search');

      await service.findAll();

      expect(spy).toHaveBeenCalledWith({});
    });
  });

  describe('create', () => {
    it('should create product and invalidate list caches', async () => {
      const createDto = {
        name: 'New Product',
        description: 'New Description',
        price: 99,
        stock: 10,
      };

      const result = await service.create(createDto);

      expect(mockProductRepository.create).toHaveBeenCalledWith(createDto);
      expect(mockProductRepository.save).toHaveBeenCalled();
      expect(mockRedis.scan).toHaveBeenCalled();
      expect(mockKafka.emit).toHaveBeenCalled();
      expect(result).toBeDefined();
    });
  });

  describe('findOne', () => {
    it('should find product from cache', async () => {
      const product = mockProducts[0];
      mockRedis.get.mockResolvedValue(JSON.stringify(product));

      const result = await service.findOne(product.id);

      expect(mockRedis.get).toHaveBeenCalledWith(`products:${product.id}`);
      expect(mockProductRepository.findOneBy).not.toHaveBeenCalled();
      expect(result.id).toBe(product.id);
      expect(result.name).toBe(product.name);
      expect(result.createdAt).toBe(product.createdAt.toISOString());
    });

    it('should find product from database and cache it', async () => {
      const product = mockProducts[0];
      mockRedis.get.mockResolvedValue(null);

      const result = await service.findOne(product.id);

      expect(mockProductRepository.findOneBy).toHaveBeenCalledWith({
        id: product.id,
      });
      expect(mockRedis.set).toHaveBeenCalled();
      expect(result).toEqual(product);
    });

    it('should throw NotFoundException when product not found', async () => {
      mockRedis.get.mockResolvedValue(null);
      (mockProductRepository.findOneBy as jest.Mock).mockResolvedValue(null);

      await expect(service.findOne('non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('should update product and invalidate list caches', async () => {
      const updateDto = { name: 'Updated Name' };
      const existingProduct = mockProducts[0];

      const result = await service.update(existingProduct.id, updateDto);

      expect(mockProductRepository.preload).toHaveBeenCalledWith({
        id: existingProduct.id,
        ...updateDto,
      });
      expect(mockRedis.scan).toHaveBeenCalled();
      expect(mockKafka.emit).toHaveBeenCalled();
      expect(result.name).toBe('Updated Name');
    });

    it('should throw NotFoundException when product not found', async () => {
      (mockProductRepository.preload as jest.Mock).mockResolvedValue(null);

      await expect(
        service.update('non-existent', { name: 'test' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('should remove product and clear caches', async () => {
      const product = mockProducts[0];
      mockRedis.get.mockResolvedValue(JSON.stringify(product));

      await service.remove(product.id);

      expect(mockRedis.scan).toHaveBeenCalled();
      expect(mockRedis.del).toHaveBeenCalledWith(`products:${product.id}`);
      expect(mockKafka.emit).toHaveBeenCalled();
    });
  });

  describe('cache invalidation', () => {
    it('should scan and delete all list caches including old products:all', async () => {
      mockRedis.scan
        .mockResolvedValueOnce([
          '1',
          ['products:list:abc123', 'products:list:def456'],
        ])
        .mockResolvedValueOnce(['0', ['products:list:ghi789']]);

      const createDto = {
        name: 'Test',
        description: 'Test',
        price: 10,
        stock: 10,
      };
      await service.create(createDto);

      expect(mockRedis.scan).toHaveBeenCalledTimes(2);
      const delCalls = mockRedis.del.mock.calls;
      const allDelKeys = delCalls.flat();
      expect(allDelKeys).toContain('products:all');
      expect(allDelKeys).toContain('products:list:abc123');
      expect(allDelKeys).toContain('products:list:def456');
      expect(allDelKeys).toContain('products:list:ghi789');
    });

    it('should always delete products:all even when no new list caches exist', async () => {
      mockRedis.scan.mockResolvedValue(['0', []]);

      const createDto = {
        name: 'Test',
        description: 'Test',
        price: 10,
        stock: 10,
      };
      await service.create(createDto);

      expect(mockRedis.del).toHaveBeenCalledWith('products:all');
    });

    it('should invalidate list caches on update', async () => {
      mockRedis.scan.mockResolvedValue(['0', ['products:list:abc123']]);
      const product = mockProducts[0];
      mockRedis.get.mockResolvedValue(JSON.stringify(product));

      await service.update(product.id, { name: 'Updated' });

      const delCalls = mockRedis.del.mock.calls;
      const allDelKeys = delCalls.flat();
      expect(allDelKeys).toContain('products:all');
      expect(allDelKeys).toContain('products:list:abc123');
    });

    it('should invalidate list caches on remove', async () => {
      mockRedis.scan.mockResolvedValue(['0', ['products:list:abc123']]);
      const product = mockProducts[0];
      mockRedis.get.mockResolvedValue(JSON.stringify(product));

      await service.remove(product.id);

      const delCalls = mockRedis.del.mock.calls;
      const allDelKeys = delCalls.flat();
      expect(allDelKeys).toContain('products:all');
      expect(allDelKeys).toContain('products:list:abc123');
      expect(allDelKeys).toContain(`products:${product.id}`);
    });

    it('should handle empty scan results gracefully', async () => {
      mockRedis.scan.mockResolvedValue(['0', []]);

      const createDto = {
        name: 'Test',
        description: 'Test',
        price: 10,
        stock: 10,
      };
      await expect(service.create(createDto)).resolves.not.toThrow();
    });

    it('should NOT scan with products:* pattern (avoid accidental item cache deletion)', async () => {
      mockRedis.scan.mockResolvedValue(['0', []]);

      const createDto = {
        name: 'Test',
        description: 'Test',
        price: 10,
        stock: 10,
      };
      await service.create(createDto);

      const scanCalls = mockRedis.scan.mock.calls as unknown[][];
      for (const call of scanCalls) {
        const matchPattern = call[2] as string;
        expect(matchPattern).not.toBe('products:*');
        expect(matchPattern).toBe('products:list:*');
      }
    });
  });
});
