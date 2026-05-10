import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { ProductsService } from './products.service';
import { ProductsController } from './products.controller';
import { Product } from './entities/product.entity';
import { DatabaseExceptionFilter } from '../common/filters/database-exception.filter';

describe('ProductsController (Integration)', () => {
  let app: INestApplication<App>;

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
      controllers: [ProductsController],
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

    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    app.useGlobalFilters(new DatabaseExceptionFilter());
    await app.init();

    jest.clearAllMocks();

    mockRedisScan.mockResolvedValue(['0', []] as [string, string[]]);
    mockRedisGet.mockResolvedValue(null);

    mockCreateQueryBuilder.mockReturnValue({
      where: mockWhere.mockReturnThis(),
      andWhere: mockAndWhere.mockReturnThis(),
      getOne: mockGetOne.mockResolvedValue(null),
    });
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  describe('GET /products - should not return deleted products', () => {
    it('should return active products only', async () => {
      const activeProduct: Product = {
        id: '1',
        name: 'Active Product',
        description: 'Active',
        price: 100,
        stock: 10,
        deletedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockFind.mockResolvedValue([activeProduct]);

      const response = await request(app.getHttpServer())
        .get('/products')
        .expect(200);

      const body = response.body as Product[];
      expect(body).toHaveLength(1);
      expect(body[0].id).toBe('1');
      expect(body[0].deletedAt).toBeNull();
      expect(mockFind).toHaveBeenCalledWith({ withDeleted: false });
    });

    it('should return empty array when all products are deleted', async () => {
      mockFind.mockResolvedValue([]);

      const response = await request(app.getHttpServer())
        .get('/products')
        .expect(200);

      const body = response.body as Product[];
      expect(body).toHaveLength(0);
    });
  });

  describe('GET /products/:id - should return 404 for deleted products', () => {
    it('should return product when it exists and is not deleted', async () => {
      const product: Product = {
        id: '1',
        name: 'Test Product',
        description: 'Test',
        price: 100,
        stock: 10,
        deletedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockFindOne.mockResolvedValue(product);

      const response = await request(app.getHttpServer())
        .get('/products/1')
        .expect(200);

      const body = response.body as Product;
      expect(body.id).toBe('1');
      expect(body.deletedAt).toBeNull();
    });

    it('should return 404 when product does not exist', async () => {
      mockFindOne.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .get('/products/non-existent')
        .expect(404);

      const body = response.body as { message: string };
      expect(body.message).toBe('Product with ID non-existent not found');
    });

    it('should return 404 when product is soft deleted', async () => {
      mockFindOne.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .get('/products/soft-deleted-id')
        .expect(404);

      const body = response.body as { message: string };
      expect(body.message).toContain('not found');
    });

    it('should return 404 when deleted product is in cache', async () => {
      const deletedProduct = {
        id: '1',
        name: 'Deleted Product',
        deletedAt: new Date().toISOString(),
      };
      mockRedisGet.mockResolvedValue(JSON.stringify(deletedProduct));

      const response = await request(app.getHttpServer())
        .get('/products/1')
        .expect(404);

      const body = response.body as { message: string };
      expect(body.message).toBe('Product with ID 1 not found');
    });
  });

  describe('PATCH /products/:id - cannot update deleted products', () => {
    it('should update a non-deleted product', async () => {
      const existingProduct: Product = {
        id: '1',
        name: 'Original',
        description: 'Original',
        price: 100,
        stock: 10,
        deletedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const updatedProduct: Product = {
        ...existingProduct,
        name: 'Updated Name',
      };

      mockFindOne.mockResolvedValue(existingProduct);
      mockPreload.mockResolvedValue(updatedProduct);
      mockSave.mockResolvedValue(updatedProduct);

      const response = await request(app.getHttpServer())
        .patch('/products/1')
        .send({ name: 'Updated Name' })
        .expect(200);

      const body = response.body as { name: string };
      expect(body.name).toBe('Updated Name');
    });

    it('should return 404 when updating non-existent product', async () => {
      mockFindOne.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .patch('/products/non-existent')
        .send({ name: 'Test' })
        .expect(404);

      const body = response.body as { message: string };
      expect(body.message).toBe('Product with ID non-existent not found');
      expect(mockPreload).not.toHaveBeenCalled();
    });

    it('should return 404 when updating soft deleted product', async () => {
      mockFindOne.mockResolvedValue(null);

      await request(app.getHttpServer())
        .patch('/products/deleted-product')
        .send({ name: 'Test' })
        .expect(404);

      expect(mockPreload).not.toHaveBeenCalled();
    });
  });

  describe('DELETE /products/:id - duplicate delete should not repeat Kafka event', () => {
    it('should delete product and emit Kafka event on first delete', async () => {
      const product = {
        id: '1',
        name: 'Test Product',
        deletedAt: null,
      } as Product;

      mockFindOne.mockResolvedValue(product);
      mockSoftDelete.mockResolvedValue({ affected: 1 });

      await request(app.getHttpServer()).delete('/products/1').expect(200);

      expect(mockKafkaEmit).toHaveBeenCalledTimes(1);
      expect(mockKafkaEmit).toHaveBeenCalledWith('product_deleted', {
        id: '1',
      });
    });

    it('should be idempotent and NOT emit Kafka event on duplicate delete', async () => {
      const deletedProduct = {
        id: '1',
        name: 'Deleted Product',
        deletedAt: new Date(),
      } as Product;

      mockFindOne.mockResolvedValue(deletedProduct);

      await request(app.getHttpServer()).delete('/products/1').expect(200);

      expect(mockSoftDelete).not.toHaveBeenCalled();
      expect(mockKafkaEmit).not.toHaveBeenCalled();
    });

    it('should emit product_deleted event exactly once when called twice', async () => {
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

      await request(app.getHttpServer()).delete('/products/1').expect(200);
      await request(app.getHttpServer()).delete('/products/1').expect(200);

      expect(mockKafkaEmit).toHaveBeenCalledTimes(1);
      expect(mockKafkaEmit).toHaveBeenCalledWith('product_deleted', {
        id: '1',
      });
    });

    it('should return 404 when deleting non-existent product', async () => {
      mockFindOne.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .delete('/products/non-existent')
        .expect(404);

      const body = response.body as { message: string };
      expect(body.message).toBe('Product with ID non-existent not found');
      expect(mockSoftDelete).not.toHaveBeenCalled();
      expect(mockKafkaEmit).not.toHaveBeenCalled();
    });

    it('should clear all product caches including pagination caches on delete', async () => {
      const product = {
        id: '1',
        name: 'Test Product',
        deletedAt: null,
      } as Product;

      mockFindOne.mockResolvedValue(product);
      mockSoftDelete.mockResolvedValue({ affected: 1 });
      mockRedisScan
        .mockResolvedValueOnce([
          '10',
          ['products:all', 'products:list:page:1'],
        ] as [string, string[]])
        .mockResolvedValueOnce([
          '0',
          ['products:1', 'products:list:category:books'],
        ] as [string, string[]]);

      await request(app.getHttpServer()).delete('/products/1').expect(200);

      expect(mockRedisScan).toHaveBeenCalledTimes(2);
      expect(mockRedisDel).toHaveBeenCalledWith(
        'products:all',
        'products:list:page:1',
        'products:1',
        'products:list:category:books',
      );
    });
  });

  describe('POST /products - product name uniqueness', () => {
    it('should return 409 when creating product with duplicate name', async () => {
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

      const response = await request(app.getHttpServer())
        .post('/products')
        .send(createDto)
        .expect(409);

      const body = response.body as { message: string; statusCode: number };
      expect(body.statusCode).toBe(409);
      expect(body.message).toContain('Existing Product');
      expect(mockCreate).not.toHaveBeenCalled();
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
        createdAt: new Date(),
        updatedAt: new Date(),
      } as Product;

      mockGetOne.mockResolvedValue(null);
      mockCreate.mockReturnValue(createdProduct);
      mockSave.mockResolvedValue(createdProduct);

      const response = await request(app.getHttpServer())
        .post('/products')
        .send(createDto)
        .expect(201);

      const body = response.body as { id: string; name: string };
      expect(body.id).toBe('new-id');
      expect(body.name).toBe('Deleted Product');
    });
  });

  describe('PATCH /products/:id - product name uniqueness on update', () => {
    it('should allow updating while keeping the same name', async () => {
      const updateDto = { description: 'Updated Description' };
      const existingProduct: Product = {
        id: '1',
        name: 'Original Name',
        description: 'Original',
        price: 100,
        stock: 10,
        deletedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      const updatedProduct: Product = {
        ...existingProduct,
        description: 'Updated Description',
      };

      mockFindOne.mockResolvedValue(existingProduct);
      mockPreload.mockResolvedValue(updatedProduct);
      mockSave.mockResolvedValue(updatedProduct);

      const response = await request(app.getHttpServer())
        .patch('/products/1')
        .send(updateDto)
        .expect(200);

      const body = response.body as { description: string };
      expect(body.description).toBe('Updated Description');
    });

    it('should return 409 when updating to another existing product name', async () => {
      const updateDto = { name: 'Existing Product' };
      const existingProduct: Product = {
        id: '1',
        name: 'Original Name',
        description: 'Test',
        price: 100,
        stock: 10,
        deletedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      const conflictProduct: Product = {
        id: '2',
        name: 'Existing Product',
        description: 'Conflict',
        price: 200,
        stock: 5,
        deletedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockFindOne.mockResolvedValue(existingProduct);
      mockGetOne.mockResolvedValue(conflictProduct);

      const response = await request(app.getHttpServer())
        .patch('/products/1')
        .send(updateDto)
        .expect(409);

      const body = response.body as { message: string; statusCode: number };
      expect(body.statusCode).toBe(409);
      expect(body.message).toContain('Existing Product');
      expect(mockPreload).not.toHaveBeenCalled();
    });
  });

  describe('Database unique constraint exception handling', () => {
    it('should convert database unique constraint violation to 409 Conflict', async () => {
      const createDto = {
        name: 'Concurrent Product',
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
      mockSave.mockRejectedValue(
        new QueryFailedError(
          'INSERT INTO product (name) VALUES ($1)',
          ['Concurrent Product'],
          {
            code: '23505',
            detail: 'Key (name)=(Concurrent Product) already exists.',
          } as unknown as Error,
        ),
      );

      const response = await request(app.getHttpServer())
        .post('/products')
        .send(createDto)
        .expect(409);

      const body = response.body as {
        statusCode: number;
        message: string;
        error: string;
      };
      expect(body.statusCode).toBe(409);
      expect(body.message).toContain('Concurrent Product');
      expect(body.error).toBe('CONFLICT');
      expect(body).toHaveProperty('timestamp');
      expect(body).toHaveProperty('path');
    });

    it('should convert update unique constraint violation to 409 Conflict', async () => {
      const updateDto = { name: 'Conflict Name' };
      const existingProduct: Product = {
        id: '1',
        name: 'Original',
        description: 'Test',
        price: 100,
        stock: 10,
        deletedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      const preloadedProduct: Product = {
        ...existingProduct,
        name: 'Conflict Name',
      };

      mockFindOne.mockResolvedValue(existingProduct);
      mockGetOne.mockResolvedValue(null);
      mockPreload.mockResolvedValue(preloadedProduct);
      mockSave.mockRejectedValue(
        new QueryFailedError(
          'UPDATE product SET name = $1 WHERE id = $2',
          ['Conflict Name', '1'],
          {
            code: '23505',
            detail: 'Key (name)=(Conflict Name) already exists.',
          } as unknown as Error,
        ),
      );

      const response = await request(app.getHttpServer())
        .patch('/products/1')
        .send(updateDto)
        .expect(409);

      const body = response.body as {
        statusCode: number;
        message: string;
      };
      expect(body.statusCode).toBe(409);
      expect(body.message).toContain('Conflict Name');
    });
  });
});
