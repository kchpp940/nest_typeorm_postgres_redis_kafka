import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { ProductsService } from './products.service';
import { ProductsController } from './products.controller';
import { Product } from './entities/product.entity';

describe('ProductsController (Integration)', () => {
  let app: INestApplication<App>;

  const mockFind = jest.fn();
  const mockFindOneBy = jest.fn();
  const mockCreate = jest.fn();
  const mockSave = jest.fn();
  const mockPreload = jest.fn();
  const mockRemove = jest.fn();

  const mockRedisGet = jest.fn();
  const mockRedisSet = jest.fn();
  const mockRedisDel = jest.fn();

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

    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    await app.init();

    jest.clearAllMocks();
    mockRedisGet.mockResolvedValue(null);
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  describe('GET /products', () => {
    it('should return all products from database', async () => {
      const product: Product = {
        id: '1',
        name: 'Test Product',
        description: 'Test',
        price: 100,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockFind.mockResolvedValue([product]);

      const response = await request(app.getHttpServer())
        .get('/products')
        .expect(200);

      const body = response.body as Product[];
      expect(body).toHaveLength(1);
      expect(body[0].id).toBe('1');
    });

    it('should return empty array when no products exist', async () => {
      mockFind.mockResolvedValue([]);

      const response = await request(app.getHttpServer())
        .get('/products')
        .expect(200);

      const body = response.body as Product[];
      expect(body).toHaveLength(0);
    });
  });

  describe('GET /products/:id', () => {
    it('should return product when it exists', async () => {
      const product: Product = {
        id: '1',
        name: 'Test Product',
        description: 'Test',
        price: 100,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockFindOneBy.mockResolvedValue(product);

      const response = await request(app.getHttpServer())
        .get('/products/1')
        .expect(200);

      const body = response.body as Product;
      expect(body.id).toBe('1');
    });

    it('should return 404 when product does not exist', async () => {
      mockFindOneBy.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .get('/products/non-existent')
        .expect(404);

      const body = response.body as { message: string };
      expect(body.message).toBe('Product with ID non-existent not found');
    });
  });

  describe('PATCH /products/:id', () => {
    it('should update an existing product', async () => {
      const existingProduct: Product = {
        id: '1',
        name: 'Original',
        description: 'Original',
        price: 100,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const updatedProduct: Product = {
        ...existingProduct,
        name: 'Updated Name',
      };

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
      mockPreload.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .patch('/products/non-existent')
        .send({ name: 'Test' })
        .expect(404);

      const body = response.body as { message: string };
      expect(body.message).toBe('Product with ID non-existent not found');
    });
  });

  describe('DELETE /products/:id', () => {
    it('should delete product from database and emit Kafka event', async () => {
      const product: Product = {
        id: '1',
        name: 'Test Product',
        description: 'Test',
        price: 100,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockFindOneBy.mockResolvedValue(product);
      mockRemove.mockResolvedValue(undefined);

      await request(app.getHttpServer()).delete('/products/1').expect(200);

      expect(mockFindOneBy).toHaveBeenCalledWith({ id: '1' });
      expect(mockRemove).toHaveBeenCalledWith(product);
      expect(mockKafkaEmit).toHaveBeenCalledTimes(1);
      expect(mockKafkaEmit).toHaveBeenCalledWith('product_deleted', {
        id: '1',
      });
    });

    it('should clear both products:all and products:${id} caches on delete', async () => {
      const product: Product = {
        id: 'test-uuid',
        name: 'Test Product',
        description: 'Test',
        price: 100,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockFindOneBy.mockResolvedValue(product);
      mockRemove.mockResolvedValue(undefined);

      await request(app.getHttpServer())
        .delete('/products/test-uuid')
        .expect(200);

      expect(mockRedisDel).toHaveBeenCalledTimes(2);
      expect(mockRedisDel).toHaveBeenCalledWith('products:all');
      expect(mockRedisDel).toHaveBeenCalledWith('products:test-uuid');
    });

    it('should return 404 when deleting non-existent product', async () => {
      mockFindOneBy.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .delete('/products/non-existent')
        .expect(404);

      const body = response.body as { message: string };
      expect(body.message).toBe('Product with ID non-existent not found');
      expect(mockRemove).not.toHaveBeenCalled();
      expect(mockRedisDel).not.toHaveBeenCalled();
      expect(mockKafkaEmit).not.toHaveBeenCalled();
    });

    it('should return 404 on duplicate delete (hard delete)', async () => {
      const product: Product = {
        id: 'duplicate-test',
        name: 'Test Product',
        description: 'Test',
        price: 100,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockFindOneBy.mockResolvedValueOnce(product).mockResolvedValueOnce(null);
      mockRemove.mockResolvedValue(undefined);

      await request(app.getHttpServer())
        .delete('/products/duplicate-test')
        .expect(200);

      const response = await request(app.getHttpServer())
        .delete('/products/duplicate-test')
        .expect(404);

      const body = response.body as { message: string };
      expect(body.message).toBe('Product with ID duplicate-test not found');
      expect(mockRemove).toHaveBeenCalledTimes(1);
      expect(mockKafkaEmit).toHaveBeenCalledTimes(1);
    });

    it('should verify entity exists in database before deletion', async () => {
      const product: Product = {
        id: 'db-verify-id',
        name: 'DB Verify Product',
        description: 'Test',
        price: 100,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockFindOneBy.mockResolvedValue(product);
      mockRemove.mockResolvedValue(undefined);

      await request(app.getHttpServer())
        .delete('/products/db-verify-id')
        .expect(200);

      expect(mockFindOneBy).toHaveBeenCalledTimes(1);
      expect(mockRedisGet).not.toHaveBeenCalledWith('products:db-verify-id');
      expect(mockRemove).toHaveBeenCalledWith(product);
    });

    it('should NOT delete when cache exists but database entity does not', async () => {
      const cachedProduct = {
        id: 'stale-cache-id',
        name: 'Stale Cache Product',
        description: 'This should not be deleted',
        price: 100,
        stock: 10,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      mockRedisGet.mockResolvedValue(JSON.stringify(cachedProduct));
      mockFindOneBy.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .delete('/products/stale-cache-id')
        .expect(404);

      const body = response.body as { message: string };
      expect(body.message).toBe('Product with ID stale-cache-id not found');
      expect(mockFindOneBy).toHaveBeenCalledWith({ id: 'stale-cache-id' });
      expect(mockRemove).not.toHaveBeenCalled();
      expect(mockRedisDel).not.toHaveBeenCalled();
      expect(mockKafkaEmit).not.toHaveBeenCalled();
    });
  });
});
