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
      expect(mockFind).toHaveBeenCalled();
    });

    it('should return empty array when no products', async () => {
      mockFind.mockResolvedValue([]);

      const response = await request(app.getHttpServer())
        .get('/products')
        .expect(200);

      const body = response.body as Product[];
      expect(body).toHaveLength(0);
    });
  });

  describe('GET /products/:id', () => {
    it('should return product from cache (查询流程保持缓存优先', async () => {
      const product = {
        id: '1',
        name: 'Test Product',
        description: 'Test',
        price: 100,
        stock: 10,
      };
      mockRedisGet.mockResolvedValue(JSON.stringify(product));

      const response = await request(app.getHttpServer())
        .get('/products/1')
        .expect(200);

      const body = response.body as Product;
      expect(body.id).toBe('1');
      expect(mockFindOneBy).not.toHaveBeenCalled();
    });

    it('should return product from database when cache miss', async () => {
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
      expect(mockFindOneBy).toHaveBeenCalledWith({ id: '1' });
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
    it('should update a product', async () => {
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
      expect(mockSave).not.toHaveBeenCalled();
    });
  });

  describe('DELETE /products/:id', () => {
    it('should get entity from DB (not cache), delete, clear cache and emit Kafka event', async () => {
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
      expect(mockRedisGet).not.toHaveBeenCalled();
      expect(mockRemove).toHaveBeenCalledWith(product);
      expect(mockRedisDel).toHaveBeenCalledWith('products:all');
      expect(mockRedisDel).toHaveBeenCalledWith('products:1');
      expect(mockKafkaEmit).toHaveBeenCalledTimes(1);
      expect(mockKafkaEmit).toHaveBeenCalledWith('product_deleted', {
        id: '1',
      });
    });

    it('should not use cached product for deletion (删除流程不使用缓存', async () => {
      const cachedProduct = { id: '1', name: 'Cached Product' };
      const dbProduct: Product = {
        id: '1',
        name: 'DB Product',
        description: 'Test',
        price: 100,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockRedisGet.mockResolvedValue(JSON.stringify(cachedProduct));
      mockFindOneBy.mockResolvedValue(dbProduct);
      mockRemove.mockResolvedValue(undefined);

      await request(app.getHttpServer()).delete('/products/1').expect(200);

      expect(mockFindOneBy).toHaveBeenCalledWith({ id: '1' });
      expect(mockRemove).toHaveBeenCalledWith(dbProduct);
      expect(mockRemove).not.toHaveBeenCalledWith(cachedProduct);
    });

    it('should return 404 when deleting non-existent product (NotFound响应语义不变', async () => {
      mockFindOneBy.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .delete('/products/non-existent')
        .expect(404);

      const body = response.body as { message: string };
      expect(body.message).toBe('Product with ID non-existent not found');
      expect(mockRemove).not.toHaveBeenCalled();
      expect(mockKafkaEmit).not.toHaveBeenCalled();
    });

    it('should clear the same cache keys on delete (缓存key语义不变', async () => {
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

      expect(mockRedisDel).toHaveBeenCalledWith('products:all');
      expect(mockRedisDel).toHaveBeenCalledWith('products:1');
    });

    it('should emit product_deleted event with correct payload (Kafka topic/payload语义不变', async () => {
      const product: Product = {
        id: 'abc-123',
        name: 'Test Product',
        description: 'Test',
        price: 100,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockFindOneBy.mockResolvedValue(product);
      mockRemove.mockResolvedValue(undefined);

      await request(app.getHttpServer()).delete('/products/abc-123').expect(200);

      expect(mockKafkaEmit).toHaveBeenCalledWith('product_deleted', { id: 'abc-123' });
    });
  });
});