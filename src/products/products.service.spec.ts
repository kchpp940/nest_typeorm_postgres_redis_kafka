import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { ProductsService } from './products.service';
import { Product } from './entities/product.entity';
import { ProductRepository } from './product.repository';
import { ProductCacheService } from './product-cache.service';
import { ProductEventPublisher } from './product-event.publisher';

describe('ProductsService', () => {
  let service: ProductsService;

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

    service = module.get<ProductsService>(ProductsService);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create a product, invalidate all cache, set individual cache, and publish event', async () => {
      const createDto = {
        name: 'Test Product',
        description: 'Test Description',
        price: 100,
        stock: 10,
      };
      const createdProduct = {
        id: '1',
        ...createDto,
      } as Product;

      mockProductRepository.create.mockResolvedValue(createdProduct);

      const result = await service.create(createDto);

      expect(result).toEqual(createdProduct);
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

  describe('findAll', () => {
    it('should return all products from cache', async () => {
      const cachedProducts = [
        { id: '1', name: 'Product 1' },
        { id: '2', name: 'Product 2' },
      ];
      mockProductCacheService.getAllProducts.mockResolvedValue(cachedProducts);

      const result = await service.findAll();

      expect(result).toEqual(cachedProducts);
      expect(mockProductCacheService.getAllProducts).toHaveBeenCalled();
      expect(mockProductRepository.findAll).not.toHaveBeenCalled();
    });

    it('should return all products from database when cache miss', async () => {
      const products = [
        { id: '1', name: 'Product 1' } as Product,
        { id: '2', name: 'Product 2' } as Product,
      ];
      mockProductCacheService.getAllProducts.mockResolvedValue(null);
      mockProductRepository.findAll.mockResolvedValue(products);

      const result = await service.findAll();

      expect(result).toEqual(products);
      expect(mockProductRepository.findAll).toHaveBeenCalled();
      expect(mockProductCacheService.setAllProducts).toHaveBeenCalledWith(
        products,
      );
    });
  });

  describe('findOne', () => {
    it('should return a product from cache', async () => {
      const product = { id: '1', name: 'Test Product' };
      mockProductCacheService.getProduct.mockResolvedValue(product);

      const result = await service.findOne('1');

      expect(result).toEqual(product);
      expect(mockProductCacheService.getProduct).toHaveBeenCalledWith('1');
      expect(mockProductRepository.findOneOrThrow).not.toHaveBeenCalled();
    });

    it('should return a product from database when cache miss', async () => {
      const product = {
        id: '1',
        name: 'Test Product',
      } as Product;
      mockProductCacheService.getProduct.mockResolvedValue(null);
      mockProductRepository.findOneOrThrow.mockResolvedValue(product);

      const result = await service.findOne('1');

      expect(result).toEqual(product);
      expect(mockProductRepository.findOneOrThrow).toHaveBeenCalledWith('1');
      expect(mockProductCacheService.setProduct).toHaveBeenCalledWith(product);
    });

    it('should throw NotFoundException when product does not exist', async () => {
      mockProductCacheService.getProduct.mockResolvedValue(null);
      mockProductRepository.findOneOrThrow.mockRejectedValue(
        new NotFoundException('Product with ID non-existent not found'),
      );

      await expect(service.findOne('non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('should update a product, refresh cache, and publish event', async () => {
      const updateDto = { name: 'Updated Name' };
      const updatedProduct = {
        id: '1',
        name: 'Updated Name',
        description: 'Test',
        price: 100,
        stock: 10,
      } as Product;

      mockProductRepository.update.mockResolvedValue(updatedProduct);

      const result = await service.update('1', updateDto);

      expect(result).toEqual(updatedProduct);
      expect(mockProductRepository.update).toHaveBeenCalledWith('1', updateDto);
      expect(mockProductCacheService.refreshProduct).toHaveBeenCalledWith(
        updatedProduct,
      );
      expect(mockProductEventPublisher.publishUpdated).toHaveBeenCalledWith(
        updatedProduct,
      );
    });

    it('should throw NotFoundException when updating non-existent product', async () => {
      mockProductRepository.update.mockRejectedValue(
        new NotFoundException('Product with ID deleted-id not found'),
      );

      await expect(
        service.update('deleted-id', { name: 'test' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('should remove a product, invalidate cache, and publish event', async () => {
      const product = {
        id: '1',
        name: 'Test Product',
      } as Product;

      mockProductRepository.findOneOrThrow.mockResolvedValue(product);

      await service.remove('1');

      expect(mockProductRepository.findOneOrThrow).toHaveBeenCalledWith('1');
      expect(mockProductRepository.remove).toHaveBeenCalledWith(product);
      expect(
        mockProductCacheService.invalidateProductAndAll,
      ).toHaveBeenCalledWith('1');
      expect(mockProductEventPublisher.publishDeleted).toHaveBeenCalledWith(
        '1',
      );
    });

    it('should throw NotFoundException when removing non-existent product', async () => {
      mockProductCacheService.getProduct.mockResolvedValue(null);
      mockProductRepository.findOneOrThrow.mockRejectedValue(
        new NotFoundException('Product with ID non-existent not found'),
      );

      await expect(service.remove('non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
