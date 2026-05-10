import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { ProductsService } from './products.service';
import { Product } from './entities/product.entity';

describe('ProductsService', () => {
  let service: ProductsService;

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

    service = module.get<ProductsService>(ProductsService);
    jest.clearAllMocks();

    mockRedisGet.mockResolvedValue(null);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create a product, set cache and emit event', async () => {
      const createDto = {
        name: 'Test Product',
        description: 'Test Description',
        price: 100,
        stock: 10,
      };
      const createdProduct = {
        id: '1',
        ...createDto,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as Product;

      mockCreate.mockReturnValue(createdProduct);
      mockSave.mockResolvedValue(createdProduct);

      const result = await service.create(createDto);

      expect(result).toEqual(createdProduct);
      expect(mockCreate).toHaveBeenCalledWith(createDto);
      expect(mockSave).toHaveBeenCalledWith(createdProduct);
      expect(mockRedisDel).toHaveBeenCalledWith('products:all');
      expect(mockRedisSet).toHaveBeenCalledWith(
        'products:1',
        JSON.stringify(createdProduct),
        'EX',
        3600,
      );
      expect(mockKafkaEmit).toHaveBeenCalledWith(
        'product_created',
        JSON.stringify(createdProduct),
      );
    });
  });

  describe('findAll', () => {
    it('should return all products from cache', async () => {
      const cachedProducts = [
        { id: '1', name: 'Product 1' },
        { id: '2', name: 'Product 2' },
      ];
      mockRedisGet.mockResolvedValue(JSON.stringify(cachedProducts));

      const result = await service.findAll();

      expect(result).toEqual(cachedProducts);
      expect(mockRedisGet).toHaveBeenCalledWith('products:all');
      expect(mockFind).not.toHaveBeenCalled();
    });

    it('should return all products from database when cache miss', async () => {
      const products = [
        { id: '1', name: 'Product 1' } as Product,
        { id: '2', name: 'Product 2' } as Product,
      ];
      mockRedisGet.mockResolvedValue(null);
      mockFind.mockResolvedValue(products);

      const result = await service.findAll();

      expect(result).toEqual(products);
      expect(mockFind).toHaveBeenCalled();
      expect(mockRedisSet).toHaveBeenCalledWith(
        'products:all',
        JSON.stringify(products),
        'EX',
        3600,
      );
    });
  });

  describe('findOne', () => {
    it('should return a product from cache (cache优先)', async () => {
      const product = { id: '1', name: 'Test Product' };
      mockRedisGet.mockResolvedValue(JSON.stringify(product));

      const result = await service.findOne('1');

      expect(result).toEqual(product);
      expect(mockRedisGet).toHaveBeenCalledWith('products:1');
      expect(mockFindOneBy).not.toHaveBeenCalled();
    });

    it('should return a product from database when cache miss', async () => {
      const product = {
        id: '1',
        name: 'Test Product',
      } as Product;
      mockRedisGet.mockResolvedValue(null);
      mockFindOneBy.mockResolvedValue(product);

      const result = await service.findOne('1');

      expect(result).toEqual(product);
      expect(mockFindOneBy).toHaveBeenCalledWith({ id: '1' });
      expect(mockRedisSet).toHaveBeenCalledWith(
        'products:1',
        JSON.stringify(product),
        'EX',
        3600,
      );
    });

    it('should throw NotFoundException when product does not exist', async () => {
      mockRedisGet.mockResolvedValue(null);
      mockFindOneBy.mockResolvedValue(null);

      await expect(service.findOne('non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('should update a product, update cache and emit event', async () => {
      const updateDto = { name: 'Updated Name' };
      const existingProduct = {
        id: '1',
        name: 'Original Name',
        description: 'Test',
        price: 100,
        stock: 10,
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
      expect(mockSave).toHaveBeenCalledWith(updatedProduct);
      expect(mockRedisDel).toHaveBeenCalledWith('products:all');
      expect(mockRedisSet).toHaveBeenCalledWith(
        'products:1',
        JSON.stringify(updatedProduct),
        'EX',
        3600,
      );
      expect(mockKafkaEmit).toHaveBeenCalledWith(
        'product_updated',
        JSON.stringify(updatedProduct),
      );
    });

    it('should throw NotFoundException when product does not exist', async () => {
      mockPreload.mockResolvedValue(null);

      await expect(
        service.update('non-existent', { name: 'test' }),
      ).rejects.toThrow(NotFoundException);
      expect(mockSave).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('should get entity from DB (not cache), delete from DB, clear cache and emit event', async () => {
      const product = {
        id: '1',
        name: 'Test Product',
      } as Product;

      mockFindOneBy.mockResolvedValue(product);
      mockRemove.mockResolvedValue(undefined);

      await service.remove('1');

      expect(mockFindOneBy).toHaveBeenCalledWith({ id: '1' });
      expect(mockRedisGet).not.toHaveBeenCalled();
      expect(mockRemove).toHaveBeenCalledWith(product);
      expect(mockRedisDel).toHaveBeenCalledWith('products:all');
      expect(mockRedisDel).toHaveBeenCalledWith('products:1');
      expect(mockKafkaEmit).toHaveBeenCalledWith('product_deleted', {
        id: '1',
      });
    });

    it('should throw NotFoundException when product does not exist in DB', async () => {
      mockFindOneBy.mockResolvedValue(null);

      await expect(service.remove('non-existent')).rejects.toThrow(
        NotFoundException,
      );
      expect(mockRemove).not.toHaveBeenCalled();
      expect(mockRedisDel).not.toHaveBeenCalled();
      expect(mockKafkaEmit).not.toHaveBeenCalled();
    });

    it('should not use cached product for deletion (查询和删除分离)', async () => {
      const cachedProduct = { id: '1', name: 'Cached Product' };
      const dbProduct = {
        id: '1',
        name: 'DB Product',
      } as Product;

      mockRedisGet.mockResolvedValue(JSON.stringify(cachedProduct));
      mockFindOneBy.mockResolvedValue(dbProduct);

      await service.remove('1');

      expect(mockFindOneBy).toHaveBeenCalledWith({ id: '1' });
      expect(mockRemove).toHaveBeenCalledWith(dbProduct);
      expect(mockRemove).not.toHaveBeenCalledWith(cachedProduct);
    });
  });
});
