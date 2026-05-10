import { Test, TestingModule } from '@nestjs/testing';
import { ProductCacheService } from './product-cache.service';
import { Product } from './entities/product.entity';

describe('ProductCacheService', () => {
  let service: ProductCacheService;

  const mockRedisGet = jest.fn();
  const mockRedisSet = jest.fn();
  const mockRedisDel = jest.fn();

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductCacheService,
        {
          provide: 'REDIS_CLIENT',
          useValue: {
            get: mockRedisGet,
            set: mockRedisSet,
            del: mockRedisDel,
          },
        },
      ],
    }).compile();

    service = module.get<ProductCacheService>(ProductCacheService);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getProductKey', () => {
    it('should generate correct product key', () => {
      expect(service.getProductKey('123')).toBe('products:123');
      expect(service.getProductKey('abc-123')).toBe('products:abc-123');
    });
  });

  describe('getAllProducts', () => {
    it('should return parsed products from cache', async () => {
      const products = [
        { id: '1', name: 'Product 1' },
        { id: '2', name: 'Product 2' },
      ];
      mockRedisGet.mockResolvedValue(JSON.stringify(products));

      const result = await service.getAllProducts();

      expect(result).toEqual(products);
      expect(mockRedisGet).toHaveBeenCalledWith('products:all');
    });

    it('should return null when cache miss', async () => {
      mockRedisGet.mockResolvedValue(null);

      const result = await service.getAllProducts();

      expect(result).toBeNull();
      expect(mockRedisGet).toHaveBeenCalledWith('products:all');
    });
  });

  describe('setAllProducts', () => {
    it('should set products in cache with 1 hour TTL', async () => {
      const products = [
        { id: '1', name: 'Product 1' },
        { id: '2', name: 'Product 2' },
      ] as Product[];

      await service.setAllProducts(products);

      expect(mockRedisSet).toHaveBeenCalledWith(
        'products:all',
        JSON.stringify(products),
        'EX',
        3600,
      );
    });
  });

  describe('getProduct', () => {
    it('should return parsed product from cache', async () => {
      const product = { id: '1', name: 'Test Product' };
      mockRedisGet.mockResolvedValue(JSON.stringify(product));

      const result = await service.getProduct('1');

      expect(result).toEqual(product);
      expect(mockRedisGet).toHaveBeenCalledWith('products:1');
    });

    it('should return null when cache miss', async () => {
      mockRedisGet.mockResolvedValue(null);

      const result = await service.getProduct('999');

      expect(result).toBeNull();
      expect(mockRedisGet).toHaveBeenCalledWith('products:999');
    });
  });

  describe('setProduct', () => {
    it('should set product in cache with 1 hour TTL', async () => {
      const product = { id: '123', name: 'Test Product' } as Product;

      await service.setProduct(product);

      expect(mockRedisSet).toHaveBeenCalledWith(
        'products:123',
        JSON.stringify(product),
        'EX',
        3600,
      );
    });
  });

  describe('invalidateAllProducts', () => {
    it('should delete all products cache', async () => {
      await service.invalidateAllProducts();

      expect(mockRedisDel).toHaveBeenCalledWith('products:all');
    });
  });

  describe('invalidateProduct', () => {
    it('should delete individual product cache', async () => {
      await service.invalidateProduct('456');

      expect(mockRedisDel).toHaveBeenCalledWith('products:456');
    });
  });

  describe('invalidateProductAndAll', () => {
    it('should invalidate both product and all products cache', async () => {
      await service.invalidateProductAndAll('789');

      expect(mockRedisDel).toHaveBeenCalledTimes(2);
      expect(mockRedisDel).toHaveBeenCalledWith('products:all');
      expect(mockRedisDel).toHaveBeenCalledWith('products:789');
    });

    it('should invalidate in correct order: all first, then individual', async () => {
      const callOrder: string[] = [];
      mockRedisDel.mockImplementation((key: string) => {
        callOrder.push(key);
        return Promise.resolve(1);
      });

      await service.invalidateProductAndAll('123');

      expect(callOrder).toEqual(['products:all', 'products:123']);
    });
  });

  describe('refreshProduct', () => {
    it('should invalidate all cache and set updated product', async () => {
      const product = { id: '1', name: 'Updated Product' } as Product;

      await service.refreshProduct(product);

      expect(mockRedisDel).toHaveBeenCalledWith('products:all');
      expect(mockRedisSet).toHaveBeenCalledWith(
        'products:1',
        JSON.stringify(product),
        'EX',
        3600,
      );
    });

    it('should execute in correct order: invalidate all first, then set individual', async () => {
      const product = { id: '456', name: 'Test Product' } as Product;
      const callOrder: { method: string; key: string }[] = [];

      mockRedisDel.mockImplementation((key: string) => {
        callOrder.push({ method: 'del', key });
        return Promise.resolve(1);
      });
      mockRedisSet.mockImplementation((key: string) => {
        callOrder.push({ method: 'set', key });
        return Promise.resolve('OK');
      });

      await service.refreshProduct(product);

      expect(callOrder).toHaveLength(2);
      expect(callOrder[0]).toEqual({ method: 'del', key: 'products:all' });
      expect(callOrder[1]).toEqual({ method: 'set', key: 'products:456' });
    });
  });
});
