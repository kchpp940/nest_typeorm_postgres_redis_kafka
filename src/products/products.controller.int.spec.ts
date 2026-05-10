import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { ProductsService } from './products.service';
import { ProductsController } from './products.controller';
import { Product } from './entities/product.entity';
import { ProductEventBuilder } from './events/product-event.builder';

describe('ProductsController (Integration)', () => {
  let app: INestApplication<App>;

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
      controllers: [ProductsController],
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

    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    await app.init();

    jest.clearAllMocks();

    mockRedisScan.mockResolvedValue(['0', []] as [string, string[]]);
    mockRedisGet.mockResolvedValue(null);
    mockEmitEvent.mockResolvedValue(undefined);
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  describe('POST /products', () => {
    it('should create a product successfully', async () => {
      const createDto = {
        name: 'Test Product',
        description: 'Test Description',
        price: 100,
        stock: 10,
      };
      const createdProduct: Product = {
        id: '1',
        ...createDto,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockCreate.mockReturnValue(createdProduct);
      mockSave.mockResolvedValue(createdProduct);
      mockBuildCreatedEvent.mockReturnValue({
        eventId: 'test-uuid',
        eventType: 'product_created',
        schemaVersion: '1.0.0',
        occurredAt: new Date().toISOString(),
        aggregateId: '1',
        payload: {
          id: '1',
          name: 'Test Product',
          description: 'Test Description',
          price: 100,
          stock: 10,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      });

      const response = await request(app.getHttpServer())
        .post('/products')
        .send(createDto)
        .expect(201);

      const body = response.body as { id: string; name: string };
      expect(body.id).toBe('1');
      expect(body.name).toBe('Test Product');
      expect(mockBuildCreatedEvent).toHaveBeenCalled();
      expect(mockEmitEvent).toHaveBeenCalled();
    });
  });

  describe('GET /products', () => {
    it('should return all products from cache', async () => {
      const products = [
        { id: '1', name: 'Product 1' },
        { id: '2', name: 'Product 2' },
      ];
      mockRedisGet.mockResolvedValue(JSON.stringify(products));

      const response = await request(app.getHttpServer())
        .get('/products')
        .expect(200);

      const body = response.body as Array<{ id: string; name: string }>;
      expect(body).toHaveLength(2);
      expect(body[0].id).toBe('1');
      expect(mockFind).not.toHaveBeenCalled();
    });

    it('should return all products from database when cache miss', async () => {
      const products: Product[] = [
        {
          id: '1',
          name: 'Product 1',
          description: 'Test',
          price: 100,
          stock: 10,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];
      mockRedisGet.mockResolvedValue(null);
      mockFind.mockResolvedValue(products);

      const response = await request(app.getHttpServer())
        .get('/products')
        .expect(200);

      expect(response.body).toHaveLength(1);
      expect(mockFind).toHaveBeenCalled();
    });
  });

  describe('GET /products/:id', () => {
    it('should return product from cache', async () => {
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

      const body = response.body as { id: string; name: string };
      expect(body.id).toBe('1');
      expect(body.name).toBe('Test Product');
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
      mockRedisGet.mockResolvedValue(null);
      mockFindOneBy.mockResolvedValue(product);

      const response = await request(app.getHttpServer())
        .get('/products/1')
        .expect(200);

      const body = response.body as { id: string };
      expect(body.id).toBe('1');
      expect(mockFindOneBy).toHaveBeenCalledWith({ id: '1' });
    });

    it('should return 404 when product does not exist', async () => {
      mockRedisGet.mockResolvedValue(null);
      mockFindOneBy.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .get('/products/non-existent')
        .expect(404);

      const body = response.body as { message: string };
      expect(body.message).toContain('not found');
    });
  });

  describe('PATCH /products/:id', () => {
    it('should update a product successfully', async () => {
      const updateDto = { name: 'Updated Name' };
      const updatedProduct: Product = {
        id: '1',
        name: 'Updated Name',
        description: 'Test',
        price: 100,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPreload.mockResolvedValue(updatedProduct);
      mockSave.mockResolvedValue(updatedProduct);
      mockBuildUpdatedEvent.mockReturnValue({
        eventId: 'test-uuid',
        eventType: 'product_updated',
        schemaVersion: '1.0.0',
        occurredAt: new Date().toISOString(),
        aggregateId: '1',
        payload: {
          id: '1',
          name: 'Updated Name',
          description: 'Test',
          price: 100,
          stock: 10,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      });

      const response = await request(app.getHttpServer())
        .patch('/products/1')
        .send(updateDto)
        .expect(200);

      const body = response.body as { name: string };
      expect(body.name).toBe('Updated Name');
      expect(mockPreload).toHaveBeenCalledWith({ id: '1', ...updateDto });
      expect(mockBuildUpdatedEvent).toHaveBeenCalled();
      expect(mockEmitEvent).toHaveBeenCalled();
    });

    it('should return 404 when updating non-existent product', async () => {
      mockPreload.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .patch('/products/non-existent')
        .send({ name: 'Test' })
        .expect(404);

      const body = response.body as { message: string };
      expect(body.message).toContain('not found');
      expect(mockSave).not.toHaveBeenCalled();
    });
  });

  describe('DELETE /products/:id', () => {
    it('should delete product and emit Kafka event', async () => {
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
      mockRemove.mockResolvedValue(product);
      mockBuildDeletedEvent.mockReturnValue({
        eventId: 'test-uuid',
        eventType: 'product_deleted',
        schemaVersion: '1.0.0',
        occurredAt: new Date().toISOString(),
        aggregateId: '1',
        payload: { id: '1' },
      });

      await request(app.getHttpServer()).delete('/products/1').expect(200);

      expect(mockFindOneBy).toHaveBeenCalledWith({ id: '1' });
      expect(mockRemove).toHaveBeenCalledWith(product);
      expect(mockBuildDeletedEvent).toHaveBeenCalledWith('1');
      expect(mockEmitEvent).toHaveBeenCalledTimes(1);
    });

    it('should return 404 when deleting non-existent product', async () => {
      mockRedisGet.mockResolvedValue(null);
      mockFindOneBy.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .delete('/products/non-existent')
        .expect(404);

      const body = response.body as { message: string };
      expect(body.message).toContain('not found');
      expect(mockRemove).not.toHaveBeenCalled();
      expect(mockBuildDeletedEvent).not.toHaveBeenCalled();
    });

    it('should clear product caches on delete', async () => {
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
      mockRemove.mockResolvedValue(product);
      mockBuildDeletedEvent.mockReturnValue({
        eventId: 'test-uuid',
        eventType: 'product_deleted',
        schemaVersion: '1.0.0',
        occurredAt: new Date().toISOString(),
        aggregateId: '1',
        payload: { id: '1' },
      });

      await request(app.getHttpServer()).delete('/products/1').expect(200);

      expect(mockRedisDel).toHaveBeenCalled();
    });

    it('should emit product_deleted event exactly once per delete', async () => {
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
      mockRemove.mockResolvedValue(product);
      mockBuildDeletedEvent.mockReturnValue({
        eventId: 'test-uuid',
        eventType: 'product_deleted',
        schemaVersion: '1.0.0',
        occurredAt: new Date().toISOString(),
        aggregateId: '1',
        payload: { id: '1' },
      });

      await request(app.getHttpServer()).delete('/products/1').expect(200);

      expect(mockEmitEvent).toHaveBeenCalledTimes(1);
    });
  });
});
