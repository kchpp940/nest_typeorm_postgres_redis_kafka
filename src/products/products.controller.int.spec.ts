import { Test, TestingModule } from '@nestjs/testing';
import {
  INestApplication,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { ProductsService } from './products.service';
import { ProductsController } from './products.controller';
import { Product } from './entities/product.entity';
import { ProductRepository } from './product.repository';
import { ProductCacheService } from './product-cache.service';
import { ProductEventPublisher } from './product-event.publisher';

describe('ProductsController (Integration)', () => {
  let app: INestApplication<App>;

  const mockProductRepository = {
    create: jest.fn(),
    findAll: jest.fn(),
    findOne: jest.fn(),
    findOneOrThrow: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };

  const mockProductCacheService = {
    getAllProducts: jest.fn(),
    setAllProducts: jest.fn(),
    getProduct: jest.fn(),
    setProduct: jest.fn(),
    invalidateAllProducts: jest.fn(),
    invalidateProduct: jest.fn(),
    invalidateProductAndAll: jest.fn(),
    refreshProduct: jest.fn(),
  };

  const mockProductEventPublisher = {
    publishCreated: jest.fn(),
    publishUpdated: jest.fn(),
    publishDeleted: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProductsController],
      providers: [
        ProductsService,
        {
          provide: ProductRepository,
          useValue: mockProductRepository,
        },
        {
          provide: ProductCacheService,
          useValue: mockProductCacheService,
        },
        {
          provide: ProductEventPublisher,
          useValue: mockProductEventPublisher,
        },
      ],
    }).compile();

    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    await app.init();
    jest.clearAllMocks();
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  describe('GET /products', () => {
    it('should return all products from database when cache miss', async () => {
      const product: Product = {
        id: '1',
        name: 'Active Product',
        description: 'Active',
        price: 100,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockProductCacheService.getAllProducts.mockResolvedValue(null);
      mockProductRepository.findAll.mockResolvedValue([product]);

      const response = await request(app.getHttpServer())
        .get('/products')
        .expect(200);

      const body = response.body as Product[];
      expect(body).toHaveLength(1);
      expect(body[0].id).toBe('1');
    });

    it('should return all products from cache', async () => {
      const product: Product = {
        id: '1',
        name: 'Cached Product',
        description: 'Cached',
        price: 200,
        stock: 20,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockProductCacheService.getAllProducts.mockResolvedValue([product]);

      const response = await request(app.getHttpServer())
        .get('/products')
        .expect(200);

      const body = response.body as Product[];
      expect(body).toHaveLength(1);
      expect(body[0].id).toBe('1');
      expect(mockProductRepository.findAll).not.toHaveBeenCalled();
    });

    it('should return empty array when no products exist', async () => {
      mockProductCacheService.getAllProducts.mockResolvedValue(null);
      mockProductRepository.findAll.mockResolvedValue([]);

      const response = await request(app.getHttpServer())
        .get('/products')
        .expect(200);

      const body = response.body as Product[];
      expect(body).toHaveLength(0);
    });
  });

  describe('GET /products/:id', () => {
    it('should return product from cache', async () => {
      const product: Product = {
        id: '1',
        name: 'Test Product',
        description: 'Test',
        price: 100,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockProductCacheService.getProduct.mockResolvedValue(product);

      const response = await request(app.getHttpServer())
        .get('/products/1')
        .expect(200);

      const body = response.body as Product;
      expect(body.id).toBe('1');
      expect(mockProductRepository.findOneOrThrow).not.toHaveBeenCalled();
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

      mockProductCacheService.getProduct.mockResolvedValue(null);
      mockProductRepository.findOneOrThrow.mockResolvedValue(product);

      const response = await request(app.getHttpServer())
        .get('/products/1')
        .expect(200);

      const body = response.body as Product;
      expect(body.id).toBe('1');
      expect(mockProductCacheService.setProduct).toHaveBeenCalledWith(product);
    });

    it('should return 404 when product does not exist', async () => {
      mockProductCacheService.getProduct.mockResolvedValue(null);
      mockProductRepository.findOneOrThrow.mockRejectedValue(
        new NotFoundException('Product with ID non-existent not found'),
      );

      const response = await request(app.getHttpServer())
        .get('/products/non-existent')
        .expect(404);

      const body = response.body as { message: string };
      expect(body.message).toBe('Product with ID non-existent not found');
    });
  });

  describe('POST /products', () => {
    it('should create a product and invalidate cache', async () => {
      const createDto = {
        name: 'New Product',
        description: 'New Description',
        price: 99.99,
        stock: 50,
      };

      const createdProduct: Product = {
        id: 'new-123',
        ...createDto,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockProductRepository.create.mockResolvedValue(createdProduct);

      const response = await request(app.getHttpServer())
        .post('/products')
        .send(createDto)
        .expect(201);

      const body = response.body as Product;
      expect(body.id).toBe('new-123');
      expect(mockProductRepository.create).toHaveBeenCalledWith(createDto);
      expect(mockProductCacheService.invalidateAllProducts).toHaveBeenCalled();
      expect(mockProductCacheService.setProduct).toHaveBeenCalledWith(
        createdProduct,
      );
      expect(mockProductEventPublisher.publishCreated).toHaveBeenCalledWith(
        createdProduct,
      );
    });
  });

  describe('PATCH /products/:id', () => {
    it('should update a product and refresh cache', async () => {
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

      mockProductRepository.update.mockResolvedValue(updatedProduct);

      const response = await request(app.getHttpServer())
        .patch('/products/1')
        .send({ name: 'Updated Name' })
        .expect(200);

      const body = response.body as { name: string };
      expect(body.name).toBe('Updated Name');
      expect(mockProductCacheService.refreshProduct).toHaveBeenCalledWith(
        updatedProduct,
      );
      expect(mockProductEventPublisher.publishUpdated).toHaveBeenCalledWith(
        updatedProduct,
      );
    });

    it('should return 404 when updating non-existent product', async () => {
      mockProductRepository.update.mockRejectedValue(
        new NotFoundException('Product with ID non-existent not found'),
      );

      const response = await request(app.getHttpServer())
        .patch('/products/non-existent')
        .send({ name: 'Test' })
        .expect(404);

      const body = response.body as { message: string };
      expect(body.message).toBe('Product with ID non-existent not found');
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

      mockProductRepository.findOneOrThrow.mockResolvedValue(product);

      await request(app.getHttpServer()).delete('/products/1').expect(200);

      expect(mockProductRepository.remove).toHaveBeenCalledWith(product);
      expect(
        mockProductCacheService.invalidateProductAndAll,
      ).toHaveBeenCalledWith('1');
      expect(mockProductEventPublisher.publishDeleted).toHaveBeenCalledWith(
        '1',
      );
    });

    it('should return 404 when deleting non-existent product', async () => {
      mockProductCacheService.getProduct.mockResolvedValue(null);
      mockProductRepository.findOneOrThrow.mockRejectedValue(
        new NotFoundException('Product with ID non-existent not found'),
      );

      const response = await request(app.getHttpServer())
        .delete('/products/non-existent')
        .expect(404);

      const body = response.body as { message: string };
      expect(body.message).toBe('Product with ID non-existent not found');
      expect(mockProductRepository.remove).not.toHaveBeenCalled();
      expect(mockProductEventPublisher.publishDeleted).not.toHaveBeenCalled();
    });
  });
});
