import { Test, TestingModule } from '@nestjs/testing';
import {
  INestApplication,
  ValidationPipe,
  BadRequestException,
} from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { Product } from './entities/product.entity';
import { SortOrder } from './dto/search-products.dto';
import { PaginatedResult } from './types/paginated-result.type';

interface PaginatedResponse {
  items: Product[];
  nextCursor: string | null;
  hasMore: boolean;
}

interface ErrorResponse {
  message: string | string[];
  error: string;
  statusCode: number;
}

describe('ProductsController (Integration)', () => {
  let app: INestApplication<App>;
  let mockProductsService: jest.Mocked<Partial<ProductsService>>;
  let mockRepository: jest.Mocked<{
    createQueryBuilder: jest.Mock;
  }>;
  let mockRedis: jest.Mocked<{
    get: jest.Mock;
    set: jest.Mock;
    del: jest.Mock;
    scan: jest.Mock;
  }>;
  let mockKafka: jest.Mocked<{
    emit: jest.Mock;
  }>;

  const mockProducts: Product[] = [
    {
      id: '123e4567-e89b-12d3-a456-426614174001',
      name: 'Test Product 1',
      description: 'Description 1',
      price: 100,
      stock: 50,
      createdAt: new Date('2024-01-03T00:00:00Z'),
      updatedAt: new Date('2024-01-03T00:00:00Z'),
    },
    {
      id: '123e4567-e89b-12d3-a456-426614174002',
      name: 'Test Product 2',
      description: 'Description 2',
      price: 200,
      stock: 10,
      createdAt: new Date('2024-01-02T00:00:00Z'),
      updatedAt: new Date('2024-01-02T00:00:00Z'),
    },
  ];

  const createMockPaginatedResult = (
    items: Product[],
    hasMore = false,
  ): PaginatedResult<Product> => ({
    items,
    nextCursor: hasMore
      ? Buffer.from(
          JSON.stringify({
            createdAt: items[items.length - 1].createdAt.toISOString(),
            id: items[items.length - 1].id,
          }),
        ).toString('base64')
      : null,
    hasMore,
  });

  beforeEach(async () => {
    mockProductsService = {
      search: jest
        .fn()
        .mockResolvedValue(createMockPaginatedResult(mockProducts)),
      findAll: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
    };

    mockRepository = {
      createQueryBuilder: jest.fn(),
    };

    mockRedis = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue('OK'),
      del: jest.fn().mockResolvedValue(1),
      scan: jest.fn().mockResolvedValue(['0', []]),
    };

    mockKafka = {
      emit: jest.fn(),
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [ProductsController],
      providers: [
        {
          provide: ProductsService,
          useValue: mockProductsService,
        },
        {
          provide: getRepositoryToken(Product),
          useValue: mockRepository,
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

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  describe('GET /products - Valid Parameters', () => {
    it('should return 200 with paginated result when no parameters', async () => {
      const response = await request(app.getHttpServer())
        .get('/products')
        .expect(200);

      const body = response.body as PaginatedResponse;
      expect(body).toHaveProperty('items');
      expect(body).toHaveProperty('nextCursor');
      expect(body).toHaveProperty('hasMore');
      expect(Array.isArray(body.items)).toBe(true);
      expect(mockProductsService.search).toHaveBeenCalledWith({});
    });

    it('should return 200 with keyword parameter', async () => {
      await request(app.getHttpServer())
        .get('/products?keyword=laptop')
        .expect(200);

      expect(mockProductsService.search).toHaveBeenCalledWith({
        keyword: 'laptop',
      });
    });

    it('should return 200 with price range parameters', async () => {
      await request(app.getHttpServer())
        .get('/products?minPrice=100&maxPrice=500')
        .expect(200);

      expect(mockProductsService.search).toHaveBeenCalledWith({
        minPrice: 100,
        maxPrice: 500,
      });
    });

    it('should return 200 with stock range parameters', async () => {
      await request(app.getHttpServer())
        .get('/products?minStock=10&maxStock=100')
        .expect(200);

      expect(mockProductsService.search).toHaveBeenCalledWith({
        minStock: 10,
        maxStock: 100,
      });
    });

    it('should return 200 with valid sortOrder ASC', async () => {
      await request(app.getHttpServer())
        .get('/products?sortOrder=ASC')
        .expect(200);

      expect(mockProductsService.search).toHaveBeenCalledWith({
        sortOrder: SortOrder.ASC,
      });
    });

    it('should return 200 with valid sortOrder DESC', async () => {
      await request(app.getHttpServer())
        .get('/products?sortOrder=DESC')
        .expect(200);

      expect(mockProductsService.search).toHaveBeenCalledWith({
        sortOrder: SortOrder.DESC,
      });
    });

    it('should return 200 with valid cursor', async () => {
      const validCursor = Buffer.from(
        JSON.stringify({
          createdAt: '2024-01-01T00:00:00.000Z',
          id: 'test-uuid',
        }),
      ).toString('base64');

      await request(app.getHttpServer())
        .get(`/products?cursor=${validCursor}`)
        .expect(200);

      expect(mockProductsService.search).toHaveBeenCalledWith({
        cursor: validCursor,
      });
    });

    it('should return 200 with valid limit (1)', async () => {
      await request(app.getHttpServer()).get('/products?limit=1').expect(200);

      expect(mockProductsService.search).toHaveBeenCalledWith({ limit: 1 });
    });

    it('should return 200 with valid limit (100)', async () => {
      await request(app.getHttpServer()).get('/products?limit=100').expect(200);

      expect(mockProductsService.search).toHaveBeenCalledWith({ limit: 100 });
    });

    it('should return 200 with default limit (20)', async () => {
      await request(app.getHttpServer()).get('/products').expect(200);

      expect(mockProductsService.search).toHaveBeenCalledWith({});
    });

    it('should return 200 with all parameters combined', async () => {
      const validCursor = Buffer.from(
        JSON.stringify({
          createdAt: '2024-01-01T00:00:00.000Z',
          id: 'test-uuid',
        }),
      ).toString('base64');

      await request(app.getHttpServer())
        .get(
          `/products?keyword=phone&minPrice=200&maxPrice=800&minStock=5&maxStock=50&sortOrder=DESC&cursor=${validCursor}&limit=10`,
        )
        .expect(200);

      expect(mockProductsService.search).toHaveBeenCalledWith({
        keyword: 'phone',
        minPrice: 200,
        maxPrice: 800,
        minStock: 5,
        maxStock: 50,
        sortOrder: SortOrder.DESC,
        cursor: validCursor,
        limit: 10,
      });
    });
  });

  describe('GET /products - Invalid Parameters (ValidationPipe)', () => {
    it('should return 400 when limit is 0', async () => {
      const response = await request(app.getHttpServer())
        .get('/products?limit=0')
        .expect(400);

      const body = response.body as ErrorResponse;
      expect(body).toHaveProperty('message');
      expect(body.error).toBe('Bad Request');
      expect(body.statusCode).toBe(400);
    });

    it('should return 400 when limit is negative', async () => {
      const response = await request(app.getHttpServer())
        .get('/products?limit=-1')
        .expect(400);

      const body = response.body as ErrorResponse;
      expect(body.statusCode).toBe(400);
    });

    it('should return 400 when limit exceeds 100', async () => {
      const response = await request(app.getHttpServer())
        .get('/products?limit=101')
        .expect(400);

      const body = response.body as ErrorResponse;
      expect(body.statusCode).toBe(400);
    });

    it('should return 400 when limit is a very large number', async () => {
      await request(app.getHttpServer())
        .get('/products?limit=9999')
        .expect(400);
    });

    it('should return 400 when sortOrder is invalid', async () => {
      const response = await request(app.getHttpServer())
        .get('/products?sortOrder=INVALID')
        .expect(400);

      const body = response.body as ErrorResponse;
      expect(body.statusCode).toBe(400);
    });

    it('should return 400 when sortOrder is not ASC/DESC', async () => {
      await request(app.getHttpServer())
        .get('/products?sortOrder=ascending')
        .expect(400);
    });

    it('should return 400 when minPrice is not a number', async () => {
      const response = await request(app.getHttpServer())
        .get('/products?minPrice=abc')
        .expect(400);

      const body = response.body as ErrorResponse;
      expect(body.statusCode).toBe(400);
    });

    it('should return 400 when maxPrice is not a number', async () => {
      await request(app.getHttpServer())
        .get('/products?maxPrice=xyz')
        .expect(400);
    });

    it('should return 400 when minPrice is negative', async () => {
      await request(app.getHttpServer())
        .get('/products?minPrice=-10')
        .expect(400);
    });

    it('should return 400 when maxPrice is negative', async () => {
      await request(app.getHttpServer())
        .get('/products?maxPrice=-5')
        .expect(400);
    });

    it('should return 400 when minStock is not a number', async () => {
      await request(app.getHttpServer())
        .get('/products?minStock=notanumber')
        .expect(400);
    });

    it('should return 400 when maxStock is not a number', async () => {
      await request(app.getHttpServer())
        .get('/products?maxStock=invalid')
        .expect(400);
    });

    it('should return 400 when minStock is negative', async () => {
      await request(app.getHttpServer())
        .get('/products?minStock=-1')
        .expect(400);
    });

    it('should return 400 when maxStock is negative', async () => {
      await request(app.getHttpServer())
        .get('/products?maxStock=-100')
        .expect(400);
    });

    it('should return 400 when limit is not an integer', async () => {
      await request(app.getHttpServer())
        .get('/products?limit=10.5')
        .expect(400);
    });

    it('should return 400 when limit is not a number', async () => {
      await request(app.getHttpServer()).get('/products?limit=abc').expect(400);
    });
  });

  describe('GET /products - Invalid Cursor (Service Layer)', () => {
    it('should return 400 when cursor format is invalid (service throws BadRequestException)', async () => {
      (mockProductsService.search as jest.Mock).mockRejectedValue(
        new BadRequestException('Invalid cursor format'),
      );

      const invalidCursor = '!!!invalid-base64!!!';
      const response = await request(app.getHttpServer())
        .get(`/products?cursor=${invalidCursor}`)
        .expect(400);

      const body = response.body as ErrorResponse;
      expect(body.statusCode).toBe(400);
      expect(body.error).toBe('Bad Request');
    });
  });

  describe('Response Structure Contract', () => {
    it('should always return items, nextCursor, and hasMore fields', async () => {
      (mockProductsService.search as jest.Mock).mockResolvedValue({
        items: mockProducts,
        nextCursor: null,
        hasMore: false,
      });

      const response = await request(app.getHttpServer())
        .get('/products')
        .expect(200);

      const body = response.body as PaginatedResponse;
      expect(body).toHaveProperty('items');
      expect(body).toHaveProperty('nextCursor');
      expect(body).toHaveProperty('hasMore');
      expect(Array.isArray(body.items)).toBe(true);
      expect(typeof body.hasMore).toBe('boolean');
    });

    it('should return nextCursor as null when no more items', async () => {
      (mockProductsService.search as jest.Mock).mockResolvedValue({
        items: mockProducts.slice(0, 1),
        nextCursor: null,
        hasMore: false,
      });

      const response = await request(app.getHttpServer())
        .get('/products?limit=1')
        .expect(200);

      const body = response.body as PaginatedResponse;
      expect(body.nextCursor).toBeNull();
      expect(body.hasMore).toBe(false);
    });

    it('should return nextCursor as string when there are more items', async () => {
      const nextCursorValue = 'base64encodedcursorstring';
      (mockProductsService.search as jest.Mock).mockResolvedValue({
        items: mockProducts.slice(0, 1),
        nextCursor: nextCursorValue,
        hasMore: true,
      });

      const response = await request(app.getHttpServer())
        .get('/products?limit=1')
        .expect(200);

      const body = response.body as PaginatedResponse;
      expect(typeof body.nextCursor).toBe('string');
      expect(body.nextCursor).toBe(nextCursorValue);
      expect(body.hasMore).toBe(true);
    });

    it('should return empty items array when no products match', async () => {
      (mockProductsService.search as jest.Mock).mockResolvedValue({
        items: [],
        nextCursor: null,
        hasMore: false,
      });

      const response = await request(app.getHttpServer())
        .get('/products?keyword=nonexistent')
        .expect(200);

      const body = response.body as PaginatedResponse;
      expect(body.items).toEqual([]);
      expect(body.items.length).toBe(0);
      expect(body.hasMore).toBe(false);
      expect(body.nextCursor).toBeNull();
    });
  });
});
