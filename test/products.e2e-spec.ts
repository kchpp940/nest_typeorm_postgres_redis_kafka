import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { ProductsController } from './../src/products/products.controller';
import { ProductsService } from './../src/products/products.service';
import { Product } from './../src/products/entities/product.entity';

interface ProductResponse {
  id: string;
  name: string;
  description: string;
  price: number;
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

describe('ProductsController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [ProductsController],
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

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
  });

  afterEach(async () => {
    jest.clearAllMocks();
    if (app) {
      await app.close();
    }
  });

  describe('POST /products - Create with price input', () => {
    const baseProduct: ProductResponse = {
      id: '123e4567-e89b-12d3-a456-426614174000',
      name: 'Test Product',
      description: 'Test Description',
      price: 0,
      stock: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    it('should accept number price and return number in response', async () => {
      const requestData = {
        name: 'Test Product',
        description: 'Test Description',
        price: 99.99,
        stock: 10,
      };

      const createdProduct: ProductResponse = {
        ...baseProduct,
        price: 99.99,
        stock: 10,
      };

      mockProductRepository.create.mockReturnValue(createdProduct);
      mockProductRepository.save.mockResolvedValue(createdProduct);

      const response = await request(app.getHttpServer())
        .post('/products')
        .send(requestData)
        .expect(201);

      const body = response.body as ProductResponse;
      expect(typeof body.price).toBe('number');
      expect(body.price).toBe(99.99);
    });

    it('should accept string price "99.99" and return number in response', async () => {
      const requestData = {
        name: 'Test Product',
        description: 'Test Description',
        price: '99.99',
        stock: '10',
      };

      mockProductRepository.create.mockImplementation(
        (dto: Partial<ProductResponse>) => ({
          ...baseProduct,
          ...dto,
          price: typeof dto.price === 'string' ? Number(dto.price) : dto.price,
          stock: typeof dto.stock === 'string' ? Number(dto.stock) : dto.stock,
        }),
      );
      mockProductRepository.save.mockImplementation(
        (product: ProductResponse) => Promise.resolve(product),
      );

      const response = await request(app.getHttpServer())
        .post('/products')
        .send(requestData)
        .expect(201);

      const body = response.body as ProductResponse;
      expect(typeof body.price).toBe('number');
      expect(body.price).toBe(99.99);
    });

    it('should accept string price "  199.99  " (with whitespace) and return number', async () => {
      const requestData = {
        name: 'Test Product',
        description: 'Test Description',
        price: '  199.99  ',
        stock: 10,
      };

      mockProductRepository.create.mockImplementation(
        (dto: Partial<ProductResponse>) => ({
          ...baseProduct,
          ...dto,
          price:
            typeof dto.price === 'string'
              ? Number((dto.price as string).trim())
              : dto.price,
        }),
      );
      mockProductRepository.save.mockImplementation(
        (product: ProductResponse) => Promise.resolve(product),
      );

      const response = await request(app.getHttpServer())
        .post('/products')
        .send(requestData)
        .expect(201);

      const body = response.body as ProductResponse;
      expect(typeof body.price).toBe('number');
      expect(body.price).toBe(199.99);
    });

    it('should reject empty string price with 400 Bad Request', async () => {
      const requestData = {
        name: 'Test Product',
        description: 'Test Description',
        price: '',
        stock: 10,
      };

      await request(app.getHttpServer())
        .post('/products')
        .send(requestData)
        .expect(400);
    });

    it('should reject invalid string price "abc" with 400 Bad Request', async () => {
      const requestData = {
        name: 'Test Product',
        description: 'Test Description',
        price: 'abc',
        stock: 10,
      };

      await request(app.getHttpServer())
        .post('/products')
        .send(requestData)
        .expect(400);
    });

    it('should reject null price with 400 Bad Request', async () => {
      const requestData = {
        name: 'Test Product',
        description: 'Test Description',
        price: null,
        stock: 10,
      };

      await request(app.getHttpServer())
        .post('/products')
        .send(requestData)
        .expect(400);
    });

    it('should reject negative price with 400 Bad Request', async () => {
      const requestData = {
        name: 'Test Product',
        description: 'Test Description',
        price: -100,
        stock: 10,
      };

      await request(app.getHttpServer())
        .post('/products')
        .send(requestData)
        .expect(400);
    });

    it('should reject mixed alphanumeric price "123abc" with 400 Bad Request', async () => {
      const requestData = {
        name: 'Test Product',
        description: 'Test Description',
        price: '123abc',
        stock: 10,
      };

      await request(app.getHttpServer())
        .post('/products')
        .send(requestData)
        .expect(400);
    });

    it('should reject boolean price with 400 Bad Request', async () => {
      const requestData = {
        name: 'Test Product',
        description: 'Test Description',
        price: true,
        stock: 10,
      };

      await request(app.getHttpServer())
        .post('/products')
        .send(requestData)
        .expect(400);
    });

    it('should reject object price with 400 Bad Request', async () => {
      const requestData = {
        name: 'Test Product',
        description: 'Test Description',
        price: { value: 99.99 },
        stock: 10,
      };

      await request(app.getHttpServer())
        .post('/products')
        .send(requestData)
        .expect(400);
    });
  });

  describe('PATCH /products/:id - Update with price input', () => {
    const baseProduct: ProductResponse = {
      id: '123e4567-e89b-12d3-a456-426614174000',
      name: 'Test Product',
      description: 'Test Description',
      stock: 10,
      price: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    it('should accept number price in partial update and return number', async () => {
      const requestData = {
        price: 299.99,
      };

      const updatedProduct: ProductResponse = {
        ...baseProduct,
        price: 299.99,
      };

      mockProductRepository.preload.mockResolvedValue(updatedProduct);
      mockProductRepository.save.mockResolvedValue(updatedProduct);

      const response = await request(app.getHttpServer())
        .patch('/products/123e4567-e89b-12d3-a456-426614174000')
        .send(requestData)
        .expect(200);

      const body = response.body as ProductResponse;
      expect(typeof body.price).toBe('number');
      expect(body.price).toBe(299.99);
    });

    it('should accept string price "399.99" in partial update and return number', async () => {
      const requestData = {
        price: '399.99',
      };

      mockProductRepository.preload.mockImplementation(
        (data: Partial<ProductResponse>) =>
          Promise.resolve({
            ...baseProduct,
            ...data,
            price:
              typeof data.price === 'string' ? Number(data.price) : data.price,
          }),
      );
      mockProductRepository.save.mockImplementation(
        (product: ProductResponse) => Promise.resolve(product),
      );

      const response = await request(app.getHttpServer())
        .patch('/products/123e4567-e89b-12d3-a456-426614174000')
        .send(requestData)
        .expect(200);

      const body = response.body as ProductResponse;
      expect(typeof body.price).toBe('number');
      expect(body.price).toBe(399.99);
    });

    it('should reject invalid string price in partial update with 400', async () => {
      const requestData = {
        price: 'invalid',
      };

      await request(app.getHttpServer())
        .patch('/products/123e4567-e89b-12d3-a456-426614174000')
        .send(requestData)
        .expect(400);
    });

    it('should reject empty string price in partial update with 400', async () => {
      const requestData = {
        price: '',
      };

      await request(app.getHttpServer())
        .patch('/products/123e4567-e89b-12d3-a456-426614174000')
        .send(requestData)
        .expect(400);
    });

    it('should reject negative price in partial update with 400', async () => {
      const requestData = {
        price: -50,
      };

      await request(app.getHttpServer())
        .patch('/products/123e4567-e89b-12d3-a456-426614174000')
        .send(requestData)
        .expect(400);
    });

    it('should allow partial update without price field', async () => {
      const requestData = {
        name: 'Updated Name',
      };

      const updatedProduct: ProductResponse = {
        ...baseProduct,
        name: 'Updated Name',
        price: 99.99,
      };

      mockProductRepository.preload.mockResolvedValue(updatedProduct);
      mockProductRepository.save.mockResolvedValue(updatedProduct);

      const response = await request(app.getHttpServer())
        .patch('/products/123e4567-e89b-12d3-a456-426614174000')
        .send(requestData)
        .expect(200);

      const body = response.body as ProductResponse;
      expect(body.name).toBe('Updated Name');
      expect(typeof body.price).toBe('number');
      expect(body.price).toBe(99.99);
    });
  });

  describe('GET /products - Query responses', () => {
    it('should return price as number in findAll response', async () => {
      const products: ProductResponse[] = [
        {
          id: '123e4567-e89b-12d3-a456-426614174000',
          name: 'Product 1',
          description: 'Desc 1',
          price: 99.99,
          stock: 10,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: '123e4567-e89b-12d3-a456-426614174001',
          name: 'Product 2',
          description: 'Desc 2',
          price: 199.99,
          stock: 5,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      mockRedis.get.mockResolvedValue(null);
      mockProductRepository.find.mockResolvedValue(products);

      const response = await request(app.getHttpServer())
        .get('/products')
        .expect(200);

      const body = response.body as ProductResponse[];
      expect(Array.isArray(body)).toBe(true);
      expect(body.length).toBe(2);
      body.forEach((product: ProductResponse) => {
        expect(typeof product.price).toBe('number');
      });
    });

    it('should return price as number in findOne response', async () => {
      const product: ProductResponse = {
        id: '123e4567-e89b-12d3-a456-426614174000',
        name: 'Product 1',
        description: 'Desc 1',
        price: 299.99,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockRedis.get.mockResolvedValue(null);
      mockProductRepository.findOneBy.mockResolvedValue(product);

      const response = await request(app.getHttpServer())
        .get('/products/123e4567-e89b-12d3-a456-426614174000')
        .expect(200);

      const body = response.body as ProductResponse;
      expect(typeof body.price).toBe('number');
      expect(body.price).toBe(299.99);
    });

    it('should return consistent number type from cache with string price (legacy data)', async () => {
      const productWithStringPrice = {
        id: '123e4567-e89b-12d3-a456-426614174000',
        name: 'Product 1',
        description: 'Desc 1',
        price: '399.99',
        stock: 10,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      mockRedis.get.mockResolvedValue(JSON.stringify(productWithStringPrice));

      const response = await request(app.getHttpServer())
        .get('/products/123e4567-e89b-12d3-a456-426614174000')
        .expect(200);

      const body = response.body as ProductResponse;
      expect(typeof body.price).toBe('number');
      expect(body.price).toBe(399.99);
    });

    it('should return consistent number type from db and cache', async () => {
      const product: ProductResponse = {
        id: '123e4567-e89b-12d3-a456-426614174000',
        name: 'Product 1',
        description: 'Desc 1',
        price: 499.99,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockRedis.get
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(JSON.stringify(product));
      mockProductRepository.findOneBy.mockResolvedValue(product);

      const dbResponse = await request(app.getHttpServer())
        .get('/products/123e4567-e89b-12d3-a456-426614174000')
        .expect(200);

      const cacheResponse = await request(app.getHttpServer())
        .get('/products/123e4567-e89b-12d3-a456-426614174000')
        .expect(200);

      const dbBody = dbResponse.body as ProductResponse;
      const cacheBody = cacheResponse.body as ProductResponse;
      expect(typeof dbBody.price).toBe('number');
      expect(typeof cacheBody.price).toBe('number');
      expect(dbBody.price).toBe(cacheBody.price);
    });
  });
});
