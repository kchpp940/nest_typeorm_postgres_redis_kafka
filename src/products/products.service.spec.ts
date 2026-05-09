import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { ProductsService } from './products.service';
import { Product } from './entities/product.entity';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

interface CachedProduct {
  id: string;
  name: string;
  description: string;
  price: number | string;
  stock: number;
  createdAt: string | Date;
  updatedAt: string | Date;
}

const mockProductRepository = {
  create: jest.fn(),
  save: jest.fn(),
  find: jest.fn(),
  findOneBy: jest.fn(),
  preload: jest.fn(),
  remove: jest.fn(),
};

const mockRedis = {
  get: jest.fn(),
  set: jest.fn(),
  del: jest.fn(),
};

const mockKafkaClient = {
  emit: jest.fn(),
};

describe('ProductsService', () => {
  let service: ProductsService;

  beforeEach(async () => {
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
          useValue: mockKafkaClient,
        },
      ],
    }).compile();

    service = module.get<ProductsService>(ProductsService);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('Price type consistency', () => {
    const testProduct = {
      id: '123e4567-e89b-12d3-a456-426614174000',
      name: 'Test Product',
      description: 'Test Description',
      price: 99.99,
      stock: 10,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const testProductWithStringPrice = {
      ...testProduct,
      price: '99.99' as unknown as number,
    };

    describe('create', () => {
      it('should return price as number type after creation', async () => {
        const createProductDto: CreateProductDto = {
          name: 'Test Product',
          description: 'Test Description',
          price: 99.99,
          stock: 10,
        };

        mockProductRepository.create.mockReturnValue(testProduct);
        mockProductRepository.save.mockResolvedValue(testProduct);

        const result = await service.create(createProductDto);

        expect(typeof result.price).toBe('number');
        expect(result.price).toBe(99.99);
      });
    });

    describe('findAll', () => {
      it('should return price as number type from database', async () => {
        mockRedis.get.mockResolvedValue(null);
        mockProductRepository.find.mockResolvedValue([testProduct]);

        const result = await service.findAll();

        expect(result[0].price).toBe(99.99);
        expect(typeof result[0].price).toBe('number');
      });

      it('should normalize price from string to number when cached with string price', async () => {
        mockRedis.get.mockResolvedValue(
          JSON.stringify([testProductWithStringPrice]),
        );

        const result = await service.findAll();

        expect(result[0].price).toBe(99.99);
        expect(typeof result[0].price).toBe('number');
      });

      it('should return price as number from cache with correct number type', async () => {
        mockRedis.get.mockResolvedValue(JSON.stringify([testProduct]));

        const result = await service.findAll();

        expect(result[0].price).toBe(99.99);
        expect(typeof result[0].price).toBe('number');
      });
    });

    describe('findOne', () => {
      it('should return price as number type from database', async () => {
        mockRedis.get.mockResolvedValue(null);
        mockProductRepository.findOneBy.mockResolvedValue(testProduct);

        const result = await service.findOne(testProduct.id);

        expect(result.price).toBe(99.99);
        expect(typeof result.price).toBe('number');
      });

      it('should normalize price from string to number when cached with string price', async () => {
        mockRedis.get.mockResolvedValue(
          JSON.stringify(testProductWithStringPrice),
        );

        const result = await service.findOne(testProduct.id);

        expect(result.price).toBe(99.99);
        expect(typeof result.price).toBe('number');
      });

      it('should return price as number from cache with correct number type', async () => {
        mockRedis.get.mockResolvedValue(JSON.stringify(testProduct));

        const result = await service.findOne(testProduct.id);

        expect(result.price).toBe(99.99);
        expect(typeof result.price).toBe('number');
      });

      it('should throw NotFoundException when product not found', async () => {
        mockRedis.get.mockResolvedValue(null);
        mockProductRepository.findOneBy.mockResolvedValue(null);

        await expect(service.findOne('non-existent-id')).rejects.toThrow(
          NotFoundException,
        );
      });
    });

    describe('update', () => {
      it('should return price as number type after update', async () => {
        const updateProductDto: UpdateProductDto = {
          price: 199.99,
        };

        const updatedProduct = { ...testProduct, price: 199.99 };

        mockProductRepository.preload.mockResolvedValue(updatedProduct);
        mockProductRepository.save.mockResolvedValue(updatedProduct);

        const result = await service.update(testProduct.id, updateProductDto);

        expect(typeof result.price).toBe('number');
        expect(result.price).toBe(199.99);
      });

      it('should throw NotFoundException when product not found', async () => {
        mockProductRepository.preload.mockResolvedValue(null);

        await expect(
          service.update('non-existent-id', { name: 'Test' }),
        ).rejects.toThrow(NotFoundException);
      });
    });

    describe('consistency between database and cache', () => {
      it('should return same price type from database first call and cache second call', async () => {
        mockRedis.get.mockResolvedValueOnce(null);
        mockProductRepository.find.mockResolvedValue([testProduct]);

        const dbResult = await service.findAll();
        expect(typeof dbResult[0].price).toBe('number');
        expect(dbResult[0].price).toBe(99.99);

        mockRedis.get.mockResolvedValueOnce(JSON.stringify([testProduct]));

        const cacheResult = await service.findAll();
        expect(typeof cacheResult[0].price).toBe('number');
        expect(cacheResult[0].price).toBe(99.99);

        expect(typeof dbResult[0].price).toBe(typeof cacheResult[0].price);
      });

      it('should handle legacy cached data with string price consistently', async () => {
        mockRedis.get.mockResolvedValue(
          JSON.stringify(testProductWithStringPrice),
        );

        const cacheResult = await service.findOne(testProduct.id);

        expect(typeof cacheResult.price).toBe('number');
        expect(cacheResult.price).toBe(99.99);
      });
    });

    describe('full integration chain: database string → normalize → redis → cache hit → controller returns number', () => {
      it('findOne: should normalize database string price, write to redis, and return consistent number on cache hit', async () => {
        const productFromDb = {
          id: '123e4567-e89b-12d3-a456-426614174000',
          name: 'Test Product',
          description: 'Test Description',
          price: '99.99' as unknown as number,
          stock: 10,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        let writtenToRedis: string | null = null;
        mockRedis.get.mockResolvedValueOnce(null);
        mockProductRepository.findOneBy.mockResolvedValue(productFromDb);
        mockRedis.set.mockImplementation((key: string, value: string) => {
          writtenToRedis = value;
          return Promise.resolve('OK');
        });

        const firstCall = await service.findOne(productFromDb.id);

        expect(writtenToRedis).not.toBeNull();
        const parsedWritten = JSON.parse(
          writtenToRedis as string,
        ) as CachedProduct;
        expect(typeof parsedWritten.price).toBe('number');
        expect(parsedWritten.price).toBe(99.99);

        expect(typeof firstCall.price).toBe('number');
        expect(firstCall.price).toBe(99.99);

        mockRedis.get.mockResolvedValueOnce(writtenToRedis);

        const secondCall = await service.findOne(productFromDb.id);

        expect(typeof secondCall.price).toBe('number');
        expect(secondCall.price).toBe(99.99);

        expect(typeof firstCall.price).toBe(typeof secondCall.price);
        expect(firstCall.price).toBe(secondCall.price);
      });

      it('findOne: should normalize legacy cached data (with string price) to number', async () => {
        const legacyCachedData = JSON.stringify({
          id: '123e4567-e89b-12d3-a456-426614174000',
          name: 'Test Product',
          description: 'Test Description',
          price: '199.99',
          stock: 10,
          createdAt: '2024-01-01T00:00:00.000Z',
          updatedAt: '2024-01-01T00:00:00.000Z',
        });

        mockRedis.get.mockResolvedValue(legacyCachedData);

        const result = await service.findOne(
          '123e4567-e89b-12d3-a456-426614174000',
        );

        expect(typeof result.price).toBe('number');
        expect(result.price).toBe(199.99);
      });

      it('findAll: should normalize database string prices, write to redis, and return consistent numbers on cache hit', async () => {
        const productsFromDb = [
          {
            id: '123e4567-e89b-12d3-a456-426614174000',
            name: 'Product 1',
            description: 'Desc 1',
            price: '99.99' as unknown as number,
            stock: 10,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
          {
            id: '123e4567-e89b-12d3-a456-426614174001',
            name: 'Product 2',
            description: 'Desc 2',
            price: '199.99' as unknown as number,
            stock: 5,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ];

        let writtenToRedis: string | null = null;
        mockRedis.get.mockResolvedValueOnce(null);
        mockProductRepository.find.mockResolvedValue(productsFromDb);
        mockRedis.set.mockImplementation((key: string, value: string) => {
          writtenToRedis = value;
          return Promise.resolve('OK');
        });

        const firstCall = await service.findAll();

        expect(writtenToRedis).not.toBeNull();
        const parsedWritten = JSON.parse(
          writtenToRedis as string,
        ) as CachedProduct[];
        parsedWritten.forEach((p: CachedProduct) => {
          expect(typeof p.price).toBe('number');
        });

        firstCall.forEach((p) => {
          expect(typeof p.price).toBe('number');
        });
        expect(firstCall[0].price).toBe(99.99);
        expect(firstCall[1].price).toBe(199.99);

        mockRedis.get.mockResolvedValueOnce(writtenToRedis);

        const secondCall = await service.findAll();

        secondCall.forEach((p) => {
          expect(typeof p.price).toBe('number');
        });
        expect(secondCall[0].price).toBe(99.99);
        expect(secondCall[1].price).toBe(199.99);

        firstCall.forEach((p, idx) => {
          expect(typeof p.price).toBe(typeof secondCall[idx].price);
          expect(p.price).toBe(secondCall[idx].price);
        });
      });

      it('update: should normalize database string price after update and write number to redis', async () => {
        const productAfterUpdate = {
          id: '123e4567-e89b-12d3-a456-426614174000',
          name: 'Updated Product',
          description: 'Updated Description',
          price: '299.99' as unknown as number,
          stock: 20,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        let writtenToRedis: string | null = null;
        mockProductRepository.preload.mockResolvedValue(productAfterUpdate);
        mockProductRepository.save.mockResolvedValue(productAfterUpdate);
        mockRedis.set.mockImplementation((key: string, value: string) => {
          writtenToRedis = value;
          return Promise.resolve('OK');
        });

        const result = await service.update(
          '123e4567-e89b-12d3-a456-426614174000',
          { price: 299.99 },
        );

        expect(writtenToRedis).not.toBeNull();
        const parsedWritten = JSON.parse(
          writtenToRedis as string,
        ) as CachedProduct;
        expect(typeof parsedWritten.price).toBe('number');
        expect(parsedWritten.price).toBe(299.99);

        expect(typeof result.price).toBe('number');
        expect(result.price).toBe(299.99);

        mockRedis.get.mockResolvedValue(writtenToRedis);

        const cachedResult = await service.findOne(
          '123e4567-e89b-12d3-a456-426614174000',
        );

        expect(typeof cachedResult.price).toBe('number');
        expect(cachedResult.price).toBe(299.99);
      });
    });
  });

  describe('Cache operations', () => {
    const testProduct: Product = {
      id: '123e4567-e89b-12d3-a456-426614174000',
      name: 'Test Product',
      description: 'Test Description',
      price: 99.99,
      stock: 10,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    it('should invalidate list cache and set individual cache on create', async () => {
      const createProductDto: CreateProductDto = {
        name: 'Test Product',
        description: 'Test Description',
        price: 99.99,
        stock: 10,
      };

      mockProductRepository.create.mockReturnValue(testProduct);
      mockProductRepository.save.mockResolvedValue(testProduct);

      await service.create(createProductDto);

      expect(mockRedis.del).toHaveBeenCalledWith('products:all');
      expect(mockRedis.set).toHaveBeenCalledWith(
        `products:${testProduct.id}`,
        JSON.stringify(testProduct),
        'EX',
        3600,
      );
    });

    it('should invalidate list cache and update individual cache on update', async () => {
      mockProductRepository.preload.mockResolvedValue(testProduct);
      mockProductRepository.save.mockResolvedValue(testProduct);

      await service.update(testProduct.id, { name: 'Updated' });

      expect(mockRedis.del).toHaveBeenCalledWith('products:all');
      expect(mockRedis.set).toHaveBeenCalledWith(
        `products:${testProduct.id}`,
        expect.any(String),
        'EX',
        3600,
      );
    });

    it('should invalidate both caches on remove', async () => {
      mockRedis.get.mockResolvedValue(JSON.stringify(testProduct));

      await service.remove(testProduct.id);

      expect(mockRedis.del).toHaveBeenCalledWith('products:all');
      expect(mockRedis.del).toHaveBeenCalledWith(`products:${testProduct.id}`);
    });
  });
});
