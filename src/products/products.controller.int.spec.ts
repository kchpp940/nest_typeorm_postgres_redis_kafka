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
  const mockFindOne = jest.fn();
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
            findOneBy: mockFindOne,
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
    it('should return all products', async () => {
      const products: Product[] = [
        {
          id: '1',
          name: 'Test Product',
          description: 'Test',
          price: 100,
          stock: 10,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      mockFind.mockResolvedValue(products);

      const response = await request(app.getHttpServer())
        .get('/products')
        .expect(200);

      const body = response.body as Product[];
      expect(body).toHaveLength(1);
      expect(body[0].id).toBe('1');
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

      mockFindOne.mockResolvedValue(product);

      const response = await request(app.getHttpServer())
        .get('/products/1')
        .expect(200);

      const body = response.body as Product;
      expect(body.id).toBe('1');
    });

    it('should return 404 when product does not exist', async () => {
      mockFindOne.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .get('/products/non-existent')
        .expect(404);

      const body = response.body as { message: string };
      expect(body.message).toBe('Product with ID non-existent not found');
    });
  });

  describe('POST /products', () => {
    it('should create a product', async () => {
      const createDto = {
        name: 'New Product',
        description: 'New Description',
        price: 99.99,
        stock: 50,
      };

      const createdProduct: Product = {
        id: '1',
        ...createDto,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockCreate.mockReturnValue(createdProduct);
      mockSave.mockResolvedValue(createdProduct);

      const response = await request(app.getHttpServer())
        .post('/products')
        .send(createDto)
        .expect(201);

      const body = response.body as Product;
      expect(body.id).toBe('1');
      expect(body.name).toBe('New Product');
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
    });
  });

  describe('DELETE /products/:id', () => {
    it('should delete a product', async () => {
      const product = {
        id: '1',
        name: 'Test Product',
      } as Product;

      mockFindOne.mockResolvedValue(product);
      mockRemove.mockResolvedValue(undefined);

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
    });
  });
});
