import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { ProductsService } from './products.service';
import { ProductCacheService } from './product-cache.service';
import { Product } from './entities/product.entity';
import { ProductEventPublisher } from './events/product-event.publisher';

describe('ProductsService', () => {
  let service: ProductsService;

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

    service = module.get<ProductsService>(ProductsService);
    jest.clearAllMocks();

    mockCacheGetAllProducts.mockResolvedValue(null);
    mockCacheGetProduct.mockResolvedValue(null);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create a product and refresh cache', async () => {
      const createDto = {
        name: 'Test Product',
        description: 'Test Description',
        price: 100,
        stock: 10,
      };
      const createdProduct = {
        id: '1',
        ...createDto,
        deletedAt: null,
      } as Product;

      mockCreate.mockReturnValue(createdProduct);
      mockSave.mockResolvedValue(createdProduct);

      const result = await service.create(createDto);

      expect(result).toEqual(createdProduct);
      expect(mockCreate).toHaveBeenCalledWith(createDto);
      expect(mockSave).toHaveBeenCalledWith(createdProduct);
      expect(mockCacheRefreshProduct).toHaveBeenCalledWith(createdProduct);
      expect(mockPublishProductCreated).toHaveBeenCalledWith(createdProduct);
    });
  });

  describe('findAll', () => {
    it('should return all products from cache', async () => {
      const cachedProducts = [
        { id: '1', name: 'Product 1', deletedAt: null },
        { id: '2', name: 'Product 2', deletedAt: null },
      ];
      mockCacheGetAllProducts.mockResolvedValue(cachedProducts);

      const result = await service.findAll();

      expect(result).toEqual(cachedProducts);
      expect(mockCacheGetAllProducts).toHaveBeenCalled();
      expect(mockFind).not.toHaveBeenCalled();
    });

    it('should return all products from database when cache miss', async () => {
      const products = [
        { id: '1', name: 'Product 1', deletedAt: null } as Product,
        { id: '2', name: 'Product 2', deletedAt: null } as Product,
      ];
      mockCacheGetAllProducts.mockResolvedValue(null);
      mockFind.mockResolvedValue(products);

      const result = await service.findAll();

      expect(result).toEqual(products);
      expect(mockFind).toHaveBeenCalled();
      expect(mockCacheSetAllProducts).toHaveBeenCalledWith(products);
    });
  });

  describe('findOne', () => {
    it('should return a product from cache', async () => {
      const product = { id: '1', name: 'Test Product', deletedAt: null };
      mockCacheGetProduct.mockResolvedValue(product);

      const result = await service.findOne('1');

      expect(result).toEqual(product);
      expect(mockCacheGetProduct).toHaveBeenCalledWith('1');
      expect(mockFindOneBy).not.toHaveBeenCalled();
    });

    it('should return a product from database when cache miss', async () => {
      const product = {
        id: '1',
        name: 'Test Product',
        deletedAt: null,
      } as Product;
      mockCacheGetProduct.mockResolvedValue(null);
      mockFindOneBy.mockResolvedValue(product);

      const result = await service.findOne('1');

      expect(result).toEqual(product);
      expect(mockFindOneBy).toHaveBeenCalledWith({ id: '1' });
      expect(mockCacheSetProduct).toHaveBeenCalledWith(product);
    });

    it('should throw NotFoundException when product does not exist', async () => {
      mockCacheGetProduct.mockResolvedValue(null);
      mockFindOneBy.mockResolvedValue(null);

      await expect(service.findOne('non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('should update a product and refresh cache', async () => {
      const updateDto = { name: 'Updated Name' };
      const existingProduct = {
        id: '1',
        name: 'Original Name',
        description: 'Test',
        price: 100,
        stock: 10,
        deletedAt: null,
      } as Product;
      const updatedProduct = { ...existingProduct, ...updateDto } as Product;

      mockPreload.mockResolvedValue(updatedProduct);
      mockSave.mockResolvedValue(updatedProduct);

      const result = await service.update('1', updateDto);

      expect(result).toEqual(updatedProduct);
      expect(mockPreload).toHaveBeenCalledWith({
        id: '1',
        ...updateDto,
      });
      expect(mockCacheRefreshProduct).toHaveBeenCalledWith(updatedProduct);
      expect(mockPublishProductUpdated).toHaveBeenCalledWith(updatedProduct);
    });

    it('should throw NotFoundException when updating non-existent product', async () => {
      mockPreload.mockResolvedValue(null);

      await expect(
        service.update('non-existent', { name: 'test' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('should remove a product and invalidate cache', async () => {
      const product = {
        id: '1',
        name: 'Test Product',
        deletedAt: null,
      } as Product;

      mockCacheGetProduct.mockResolvedValue(product);
      mockSave.mockResolvedValue(product);

      await service.remove('1');

      expect(mockCacheInvalidateProductAndAll).toHaveBeenCalledWith('1');
      expect(mockPublishProductDeleted).toHaveBeenCalledWith('1');
    });

    it('should throw NotFoundException when removing non-existent product', async () => {
      mockCacheGetProduct.mockResolvedValue(null);
      mockFindOneBy.mockResolvedValue(null);

      await expect(service.remove('non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
