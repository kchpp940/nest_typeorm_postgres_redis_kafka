import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { ProductsService } from './products.service';
import { ProductCacheService } from './product-cache.service';
import { ProductsController } from './products.controller';
import { Product } from './entities/product.entity';
import { ProductEventPublisher } from './events/product-event.publisher';

describe('ProductsController (Integration)', () => {
  let app: INestApplication<App>;

  const mockFind = jest.fn();
  const mockFindOneBy = jest.fn();
  const mockCreate = jest.fn();
  const mockSave = jest.fn();
  const mockPreload = jest.fn();
  const mockRemove = jest.fn();

  const mockCacheGetAllProducts = jest.fn();
  const mockCacheSetAllProducts = jest.fn();
  const mockCacheGetProduct = jest.fn();
  const mockCacheSetProduct = jest.fn();
  const mockCacheInvalidateAllProducts = jest.fn();
  const mockCacheInvalidateProduct = jest.fn();
  const mockCacheInvalidateProductAndAll = jest.fn();
  const mockCacheRefreshProduct = jest.fn();

  const mockPublishProductCreated = jest.fn();
  const mockPublishProductUpdated = jest.fn();
  const mockPublishProductDeleted = jest.fn();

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
          provide: ProductCacheService,
          useValue: {
            getAllProducts: mockCacheGetAllProducts,
            setAllProducts: mockCacheSetAllProducts,
            getProduct: mockCacheGetProduct,
            setProduct: mockCacheSetProduct,
            invalidateAllProducts: mockCacheInvalidateAllProducts,
            invalidateProduct: mockCacheInvalidateProduct,
            invalidateProductAndAll: mockCacheInvalidateProductAndAll,
            refreshProduct: mockCacheRefreshProduct,
          },
        },
        {
          provide: ProductEventPublisher,
          useValue: {
            publishProductCreated: mockPublishProductCreated,
            publishProductUpdated: mockPublishProductUpdated,
            publishProductDeleted: mockPublishProductDeleted,
          },
        },
      ],
    }).compile();

    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    await app.init();

    jest.clearAllMocks();

    mockCacheGetAllProducts.mockResolvedValue(null);
    mockCacheGetProduct.mockResolvedValue(null);
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  describe('GET /products', () => {
    it('should return products from cache', async () => {
      const cachedProducts: Product[] = [
        {
          id: '1',
          name: 'Cached Product',
          description: 'Cached',
          price: 100,
          stock: 10,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      mockCacheGetAllProducts.mockResolvedValue(cachedProducts);

      const response = await request(app.getHttpServer())
        .get('/products')
        .expect(200);

      const body = response.body as Product[];
      expect(body).toHaveLength(1);
      expect(body[0].id).toBe('1');
      expect(body[0].name).toBe('Cached Product');
      expect(mockFind).not.toHaveBeenCalled();
    });

    it('should return products from database when cache miss', async () => {
      const product: Product = {
        id: '1',
        name: 'Database Product',
        description: 'Database',
        price: 100,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockCacheGetAllProducts.mockResolvedValue(null);
      mockFind.mockResolvedValue([product]);

      const response = await request(app.getHttpServer())
        .get('/products')
        .expect(200);

      const body = response.body as Product[];
      expect(body).toHaveLength(1);
      expect(body[0].id).toBe('1');
      expect(mockFind).toHaveBeenCalled();
      expect(mockCacheSetAllProducts).toHaveBeenCalledWith([product]);
    });
  });

  describe('GET /products/:id', () => {
    it('should return product from cache', async () => {
      const product: Product = {
        id: '1',
        name: 'Cached Product',
        description: 'Test',
        price: 100,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockCacheGetProduct.mockResolvedValue(product);

      const response = await request(app.getHttpServer())
        .get('/products/1')
        .expect(200);

      const body = response.body as Product;
      expect(body.id).toBe('1');
      expect(body.name).toBe('Cached Product');
      expect(mockFindOneBy).not.toHaveBeenCalled();
    });

    it('should return product from database when cache miss', async () => {
      const product: Product = {
        id: '1',
        name: 'Database Product',
        description: 'Test',
        price: 100,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockCacheGetProduct.mockResolvedValue(null);
      mockFindOneBy.mockResolvedValue(product);

      const response = await request(app.getHttpServer())
        .get('/products/1')
        .expect(200);

      const body = response.body as Product;
      expect(body.id).toBe('1');
      expect(body.name).toBe('Database Product');
      expect(mockFindOneBy).toHaveBeenCalled();
      expect(mockCacheSetProduct).toHaveBeenCalledWith(product);
    });

    it('should return 404 when product does not exist', async () => {
      mockCacheGetProduct.mockResolvedValue(null);
      mockFindOneBy.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .get('/products/non-existent')
        .expect(404);

      const body = response.body as { message: string };
      expect(body.message).toBe('Product with ID non-existent not found');
    });
  });

  describe('POST /products', () => {
    it('should create a product and refresh cache', async () => {
      const createDto = {
        name: 'New Product',
        description: 'Test',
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

      const response = await request(app.getHttpServer())
        .post('/products')
        .send(createDto)
        .expect(201);

      const body = response.body as Product;
      expect(body.id).toBe('1');
      expect(body.name).toBe('New Product');
      expect(mockCacheRefreshProduct).toHaveBeenCalledWith(createdProduct);
      expect(mockPublishProductCreated).toHaveBeenCalledWith(createdProduct);
    });
  });

  describe('PATCH /products/:id', () => {
    it('should update a product and refresh cache', async () => {
      const updateDto = { name: 'Updated Name' };

      const updatedProduct: Product = {
        id: '1',
        name: 'Updated Name',
        description: 'Original',
        price: 100,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPreload.mockResolvedValue(updatedProduct);
      mockSave.mockResolvedValue(updatedProduct);

      const response = await request(app.getHttpServer())
        .patch('/products/1')
        .send(updateDto)
        .expect(200);

      const body = response.body as { name: string };
      expect(body.name).toBe('Updated Name');
      expect(mockCacheRefreshProduct).toHaveBeenCalledWith(updatedProduct);
      expect(mockPublishProductUpdated).toHaveBeenCalledWith(updatedProduct);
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
    it('should delete product and invalidate cache', async () => {
      const product: Product = {
        id: '1',
        name: 'Test Product',
        description: 'Test',
        price: 100,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockCacheGetProduct.mockResolvedValue(product);
      mockRemove.mockResolvedValue(product);

      await request(app.getHttpServer()).delete('/products/1').expect(200);

      expect(mockCacheInvalidateProductAndAll).toHaveBeenCalledWith('1');
      expect(mockPublishProductDeleted).toHaveBeenCalledWith('1');
    });

    it('should return 404 when deleting non-existent product', async () => {
      mockCacheGetProduct.mockResolvedValue(null);
      mockFindOneBy.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .delete('/products/non-existent')
        .expect(404);

      const body = response.body as { message: string };
      expect(body.message).toBe('Product with ID non-existent not found');
      expect(mockPublishProductDeleted).not.toHaveBeenCalled();
    });
  });
});
