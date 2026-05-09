import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProductsService } from './products.service';
import { Product } from './entities/product.entity';

type MockRepository<T = unknown> = Partial<
  Record<keyof Repository<T>, jest.Mock>
>;

describe('ProductsService', () => {
  let service: ProductsService;
  let mockProductRepository: MockRepository<Product>;
  let mockRedis: { get: jest.Mock; set: jest.Mock; del: jest.Mock };
  let mockKafkaClient: { emit: jest.Mock };

  beforeEach(async () => {
    mockProductRepository = {
      create: jest.fn(),
      save: jest.fn(),
      find: jest.fn(),
      findOneBy: jest.fn(),
      preload: jest.fn(),
      remove: jest.fn(),
      delete: jest.fn(),
    };

    mockRedis = {
      get: jest.fn(),
      set: jest.fn(),
      del: jest.fn(),
    };

    mockKafkaClient = {
      emit: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductsService,
        {
          provide: getRepositoryToken(Product),
          useValue: mockProductRepository,
        },
        {
          provide: 'REDIS_CLIENT',
          useValue: mockRedis,
        },
        {
          provide: 'KAFKA_SERVICE',
          useValue: mockKafkaClient,
        },
      ],
    }).compile();

    service = module.get<ProductsService>(ProductsService);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('remove', () => {
    const productId = 'test-uuid-123';
    const mockProduct: Product = {
      id: productId,
      name: 'Test Product',
      description: 'Test Description',
      price: 100,
      stock: 10,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    it('商品存在时应调用 repository.delete(id)，不能再调用 repository.remove()', async () => {
      mockProductRepository.findOneBy.mockResolvedValue(mockProduct);
      mockProductRepository.delete.mockResolvedValue({ affected: 1 });

      await service.remove(productId);

      expect(mockProductRepository.findOneBy).toHaveBeenCalledWith({
        id: productId,
      });
      expect(mockProductRepository.delete).toHaveBeenCalledWith(productId);
      expect(mockProductRepository.remove).not.toHaveBeenCalled();
    });

    it('商品不存在时抛 NotFoundException', async () => {
      mockProductRepository.findOneBy.mockResolvedValue(null);

      await expect(service.remove(productId)).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.remove(productId)).rejects.toThrow(
        `Product with ID ${productId} not found`,
      );

      expect(mockProductRepository.delete).not.toHaveBeenCalled();
      expect(mockProductRepository.remove).not.toHaveBeenCalled();
    });

    it('即使 findOne()/Redis 有缓存，也必须直接用数据库存在性校验后删除', async () => {
      const cachedProduct = { id: productId, name: 'Cached Product' };
      mockRedis.get.mockImplementation((key: string) => {
        if (key === `products:${productId}`) {
          return Promise.resolve(JSON.stringify(cachedProduct));
        }
        return Promise.resolve(null);
      });
      mockProductRepository.findOneBy.mockResolvedValue(mockProduct);
      mockProductRepository.delete.mockResolvedValue({ affected: 1 });

      await service.remove(productId);

      expect(mockRedis.get).not.toHaveBeenCalled();
      expect(mockProductRepository.findOneBy).toHaveBeenCalledWith({
        id: productId,
      });
      expect(mockProductRepository.delete).toHaveBeenCalledWith(productId);
    });

    it('Redis 有缓存时，remove() 不走 service.findOne()，直接查数据库删除并清理缓存和发事件', async () => {
      const findOneSpy = jest.spyOn(service, 'findOne');
      const cachedProduct = { id: productId, name: 'Cached Product' };
      mockRedis.get.mockImplementation((key: string) => {
        if (key === `products:${productId}`) {
          return Promise.resolve(JSON.stringify(cachedProduct));
        }
        return Promise.resolve(null);
      });

      const callOrder: string[] = [];
      mockProductRepository.findOneBy.mockImplementation(() => {
        callOrder.push('findOneBy');
        return Promise.resolve(mockProduct);
      });
      mockProductRepository.delete.mockImplementation(() => {
        callOrder.push('delete');
        return Promise.resolve({ affected: 1 });
      });
      mockRedis.del.mockImplementation((key: string) => {
        callOrder.push(`del:${key}`);
        return Promise.resolve(1);
      });
      mockKafkaClient.emit.mockImplementation(() => {
        callOrder.push('emit');
        return { subscribe: jest.fn() };
      });

      await service.remove(productId);

      expect(findOneSpy).not.toHaveBeenCalled();
      expect(mockRedis.get).not.toHaveBeenCalled();
      expect(mockProductRepository.findOneBy).toHaveBeenCalledWith({
        id: productId,
      });
      expect(mockProductRepository.delete).toHaveBeenCalledWith(productId);
      expect(callOrder).toEqual([
        'findOneBy',
        'delete',
        `del:products:${productId}`,
        'del:products:all',
        'emit',
      ]);
      expect(mockKafkaClient.emit).toHaveBeenCalledWith('product_deleted', {
        id: productId,
      });
    });

    it('删除成功后要同时清理 products:${id} 和 products:all', async () => {
      mockProductRepository.findOneBy.mockResolvedValue(mockProduct);
      mockProductRepository.delete.mockResolvedValue({ affected: 1 });

      await service.remove(productId);

      expect(mockRedis.del).toHaveBeenCalledTimes(2);
      expect(mockRedis.del).toHaveBeenCalledWith(`products:${productId}`);
      expect(mockRedis.del).toHaveBeenCalledWith('products:all');
    });

    it('删除成功后应发送 Kafka 事件', async () => {
      mockProductRepository.findOneBy.mockResolvedValue(mockProduct);
      mockProductRepository.delete.mockResolvedValue({ affected: 1 });

      await service.remove(productId);

      expect(mockKafkaClient.emit).toHaveBeenCalledWith('product_deleted', {
        id: productId,
      });
    });

    it('delete 返回 affected: 0 时，不清缓存也不发 Kafka 事件，抛 NotFoundException', async () => {
      mockProductRepository.findOneBy.mockResolvedValue(mockProduct);
      mockProductRepository.delete.mockResolvedValue({ affected: 0 });

      await expect(service.remove(productId)).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.remove(productId)).rejects.toThrow(
        `Product with ID ${productId} was found but could not be deleted`,
      );

      expect(mockRedis.del).not.toHaveBeenCalled();
      expect(mockKafkaClient.emit).not.toHaveBeenCalled();
    });

    it('delete 抛异常时，不清缓存也不发 Kafka 事件，异常重新抛出', async () => {
      const deleteError = new Error('Database connection error');
      mockProductRepository.findOneBy.mockResolvedValue(mockProduct);
      mockProductRepository.delete.mockRejectedValue(deleteError);

      await expect(service.remove(productId)).rejects.toThrow(deleteError);

      expect(mockRedis.del).not.toHaveBeenCalled();
      expect(mockKafkaClient.emit).not.toHaveBeenCalled();
    });
  });
});
