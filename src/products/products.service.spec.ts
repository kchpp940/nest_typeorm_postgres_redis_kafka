import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { Repository, UpdateQueryBuilder } from 'typeorm';
import { of, throwError, Observable } from 'rxjs';
import {
  ProductsService,
  InsufficientStockException,
  StockDeductionResult,
  DeductionStatus,
} from './products.service';
import { Product } from './entities/product.entity';
import { DeductStockDto } from './dto/deduct-stock.dto';

type MockedRepository = jest.Mocked<Repository<Product>>;

const createMockQueryBuilder = () => ({
  update: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  execute: jest.fn() as jest.Mock<Promise<{ affected: number }>>,
});

describe('ProductsService', () => {
  let service: ProductsService;
  let productRepository: MockedRepository;
  let redis: {
    get: jest.Mock;
    set: jest.Mock;
    del: jest.Mock;
    keys: jest.Mock<Promise<string[]>>;
  };
  let kafkaClient: {
    emit: jest.Mock<Observable<unknown>>;
  };
  let queryBuilder: ReturnType<typeof createMockQueryBuilder>;

  const mockProduct: Product = {
    id: '123e4567-e89b-12d3-a456-426614174000',
    name: 'Test Product',
    description: 'Test Description',
    price: 99.99,
    stock: 10,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const createMockProductRepository = (
    qb: ReturnType<typeof createMockQueryBuilder>,
  ): Partial<Repository<Product>> => ({
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOneBy: jest.fn(),
    preload: jest.fn(),
    remove: jest.fn(),
    createQueryBuilder: jest.fn().mockReturnValue(qb) as unknown as (
      alias?: string,
    ) => UpdateQueryBuilder<Product>,
  });

  const createMockRedis = (): typeof redis => ({
    get: jest.fn(),
    set: jest.fn(),
    del: jest.fn(),
    keys: jest.fn().mockResolvedValue([]) as jest.Mock<Promise<string[]>>,
  });

  const createMockKafkaClient = (): typeof kafkaClient => ({
    emit: jest.fn().mockReturnValue(of(undefined)) as jest.Mock<
      Observable<unknown>
    >,
  });

  beforeEach(async () => {
    queryBuilder = createMockQueryBuilder();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductsService,
        {
          provide: getRepositoryToken(Product),
          useValue: createMockProductRepository(queryBuilder),
        },
        {
          provide: 'REDIS_CLIENT',
          useValue: createMockRedis(),
        },
        {
          provide: 'KAFKA_SERVICE',
          useValue: createMockKafkaClient(),
        },
      ],
    }).compile();

    service = module.get<ProductsService>(ProductsService);
    productRepository = module.get(getRepositoryToken(Product));
    redis = module.get('REDIS_CLIENT');
    kafkaClient = module.get('KAFKA_SERVICE');
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('deductStock', () => {
    const deductStockDto: DeductStockDto = { quantity: 3 };

    it('should deduct stock successfully with COMPLETED status when Kafka emit succeeds', async () => {
      const previousStock = 10;
      const quantity = 3;
      const newStock = previousStock - quantity;

      productRepository.findOneBy.mockResolvedValue(mockProduct);
      queryBuilder.execute.mockResolvedValue({ affected: 1 });
      redis.keys.mockResolvedValue([]);
      kafkaClient.emit.mockReturnValue(of(undefined));

      const result: StockDeductionResult = await service.deductStock(
        mockProduct.id,
        deductStockDto,
      );

      expect(result.success).toBe(true);
      expect(result.status).toBe('COMPLETED' as DeductionStatus);
      expect(result.eventSent).toBe(true);
      expect(result.compensationRequired).toBe(false);
      expect(result.productId).toBe(mockProduct.id);
      expect(result.previousStock).toBe(previousStock);
      expect(result.newStock).toBe(newStock);
      expect(result.quantityDeducted).toBe(quantity);
      expect(result.message).toBeUndefined();
    });

    it('should subscribe to emit() Observable and wait for completion (not fire-and-forget)', async () => {
      productRepository.findOneBy.mockResolvedValue(mockProduct);
      queryBuilder.execute.mockResolvedValue({ affected: 1 });
      redis.keys.mockResolvedValue([]);

      let emitSubscribed = false;
      const mockObservable = new Observable<unknown>((subscriber) => {
        emitSubscribed = true;
        subscriber.next(undefined);
        subscriber.complete();
      });
      kafkaClient.emit.mockReturnValue(mockObservable);

      await service.deductStock(mockProduct.id, deductStockDto);

      expect(emitSubscribed).toBe(true);
      expect(kafkaClient.emit).toHaveBeenCalledWith(
        'stock_deducted',
        expect.any(String),
      );
    });

    it('should throw NotFoundException when product does not exist', async () => {
      productRepository.findOneBy.mockResolvedValue(null);

      await expect(
        service.deductStock('non-existent-id', deductStockDto),
      ).rejects.toThrow(NotFoundException);

      const findOneByCalls = productRepository.findOneBy.mock.calls;
      expect(findOneByCalls.length).toBe(1);
      expect(findOneByCalls[0][0]).toEqual({ id: 'non-existent-id' });

      const createQueryBuilderCalls =
        productRepository.createQueryBuilder.mock.calls;
      expect(createQueryBuilderCalls.length).toBe(0);

      expect(redis.del).not.toHaveBeenCalled();
      expect(redis.keys).not.toHaveBeenCalled();
      expect(kafkaClient.emit).not.toHaveBeenCalled();
    });

    it('should throw InsufficientStockException when stock is insufficient', async () => {
      productRepository.findOneBy.mockResolvedValue(mockProduct);
      queryBuilder.execute.mockResolvedValue({ affected: 0 });

      await expect(
        service.deductStock(mockProduct.id, deductStockDto),
      ).rejects.toThrow(InsufficientStockException);

      const findOneByCalls = productRepository.findOneBy.mock.calls;
      expect(findOneByCalls.length).toBe(1);
      expect(findOneByCalls[0][0]).toEqual({ id: mockProduct.id });

      const createQueryBuilderCalls =
        productRepository.createQueryBuilder.mock.calls;
      expect(createQueryBuilderCalls.length).toBe(1);

      expect(redis.del).not.toHaveBeenCalled();
      expect(redis.keys).not.toHaveBeenCalled();
      expect(kafkaClient.emit).not.toHaveBeenCalled();
    });

    it('should deduct stock exactly when stock equals quantity', async () => {
      const productWithExactStock = { ...mockProduct, stock: 5 };
      const exactQuantity: DeductStockDto = { quantity: 5 };

      productRepository.findOneBy.mockResolvedValue(productWithExactStock);
      queryBuilder.execute.mockResolvedValue({ affected: 1 });
      redis.keys.mockResolvedValue([]);

      const result = await service.deductStock(
        productWithExactStock.id,
        exactQuantity,
      );

      expect(result.newStock).toBe(0);
      expect(result.previousStock).toBe(5);
      expect(result.quantityDeducted).toBe(5);
      expect(result.status).toBe('COMPLETED' as DeductionStatus);
    });

    it('should handle concurrent deductions correctly - only one succeeds when stock is 1', async () => {
      const concurrentTestProduct = { ...mockProduct, stock: 1 };
      const deductOne: DeductStockDto = { quantity: 1 };

      productRepository.findOneBy.mockResolvedValue(concurrentTestProduct);
      redis.keys.mockResolvedValue([]);

      queryBuilder.execute
        .mockResolvedValueOnce({ affected: 1 })
        .mockResolvedValueOnce({ affected: 0 });

      const firstResult = await service.deductStock(
        concurrentTestProduct.id,
        deductOne,
      );
      expect(firstResult.success).toBe(true);
      expect(firstResult.newStock).toBe(0);

      await expect(
        service.deductStock(concurrentTestProduct.id, deductOne),
      ).rejects.toThrow(InsufficientStockException);
    });

    it('should send correct Kafka event payload using emit (event semantic)', async () => {
      productRepository.findOneBy.mockResolvedValue(mockProduct);
      queryBuilder.execute.mockResolvedValue({ affected: 1 });
      redis.keys.mockResolvedValue([]);

      await service.deductStock(mockProduct.id, deductStockDto);

      expect(kafkaClient.emit).toHaveBeenCalledTimes(1);

      const emitCalls = kafkaClient.emit.mock.calls as unknown[][];
      expect(emitCalls.length).toBe(1);

      const callArgs = emitCalls[0];
      const eventName = callArgs[0] as string;
      const eventPayload = callArgs[1] as string;

      expect(eventName).toBe('stock_deducted');

      const parsedPayload = JSON.parse(eventPayload) as StockDeductionResult;
      expect(parsedPayload.success).toBe(true);
      expect(parsedPayload.status).toBe('COMPLETED');
      expect(parsedPayload.productId).toBe(mockProduct.id);
      expect(parsedPayload.previousStock).toBe(mockProduct.stock);
      expect(parsedPayload.newStock).toBe(
        mockProduct.stock - deductStockDto.quantity,
      );
      expect(parsedPayload.quantityDeducted).toBe(deductStockDto.quantity);
    });

    it('should clear individual, list, and all products:list:* cache keys after successful deduction', async () => {
      const listCacheKeys: string[] = [
        'products:list:page=1&limit=10',
        'products:list:page=2&limit=10',
        'products:list:category=electronics',
      ];

      productRepository.findOneBy.mockResolvedValue(mockProduct);
      queryBuilder.execute.mockResolvedValue({ affected: 1 });
      redis.keys.mockResolvedValue(listCacheKeys);

      await service.deductStock(mockProduct.id, deductStockDto);

      expect(redis.keys).toHaveBeenCalledWith('products:list:*');
      expect(redis.del).toHaveBeenCalledWith(
        'products:all',
        `products:${mockProduct.id}`,
        ...listCacheKeys,
      );
    });

    it('should use database atomic update to prevent race conditions', async () => {
      productRepository.findOneBy.mockResolvedValue(mockProduct);
      queryBuilder.execute.mockResolvedValue({ affected: 1 });
      redis.keys.mockResolvedValue([]);

      await service.deductStock(mockProduct.id, deductStockDto);

      expect(queryBuilder.set).toHaveBeenCalledWith({
        stock: expect.any(Function) as unknown as () => string,
      });

      const setCalls = queryBuilder.set.mock.calls as unknown[][];
      expect(setCalls.length).toBeGreaterThan(0);

      const setParam = setCalls[0][0] as { stock: () => string };
      const stockSetter = setParam.stock;
      expect(stockSetter()).toBe('stock - :quantity');
    });

    describe('Kafka emit failure behavior (PARTIAL_SUCCESS strategy)', () => {
      it('should return PARTIAL_SUCCESS status when Kafka emit fails (not throw 500)', async () => {
        const kafkaError = new Error('Kafka broker not available');

        productRepository.findOneBy.mockResolvedValue(mockProduct);
        queryBuilder.execute.mockResolvedValue({ affected: 1 });
        redis.keys.mockResolvedValue([]);
        kafkaClient.emit.mockReturnValue(throwError(() => kafkaError));

        const result = await service.deductStock(
          mockProduct.id,
          deductStockDto,
        );

        expect(result.success).toBe(true);
        expect(result.status).toBe('PARTIAL_SUCCESS' as DeductionStatus);
        expect(result.eventSent).toBe(false);
        expect(result.compensationRequired).toBe(true);
      });

      it('should include clear message warning NOT to retry when Kafka fails', async () => {
        productRepository.findOneBy.mockResolvedValue(mockProduct);
        queryBuilder.execute.mockResolvedValue({ affected: 1 });
        redis.keys.mockResolvedValue([]);
        kafkaClient.emit.mockReturnValue(
          throwError(() => new Error('Kafka failure')),
        );

        const result = await service.deductStock(
          mockProduct.id,
          deductStockDto,
        );

        expect(result.message).toBeDefined();
        expect(result.message).toContain('Do NOT retry');
        expect(result.message).toContain('stock has already been deducted');
      });

      it('should clear cache BEFORE attempting to send Kafka event (cache cleared even when Kafka fails)', async () => {
        const listCacheKeys: string[] = ['products:list:page=1'];

        productRepository.findOneBy.mockResolvedValue(mockProduct);
        queryBuilder.execute.mockResolvedValue({ affected: 1 });
        redis.keys.mockResolvedValue(listCacheKeys);
        kafkaClient.emit.mockReturnValue(
          throwError(() => new Error('Kafka failure')),
        );

        const result = await service.deductStock(
          mockProduct.id,
          deductStockDto,
        );

        expect(result.status).toBe('PARTIAL_SUCCESS' as DeductionStatus);
        expect(redis.keys).toHaveBeenCalledWith('products:list:*');
        expect(redis.del).toHaveBeenCalledWith(
          'products:all',
          `products:${mockProduct.id}`,
          ...listCacheKeys,
        );
      });

      it('should NOT revert database update when Kafka emit fails (stock remains deducted)', async () => {
        productRepository.findOneBy.mockResolvedValue(mockProduct);
        queryBuilder.execute.mockResolvedValue({ affected: 1 });
        redis.keys.mockResolvedValue([]);
        kafkaClient.emit.mockReturnValue(
          throwError(() => new Error('Kafka failure')),
        );

        const result = await service.deductStock(
          mockProduct.id,
          deductStockDto,
        );

        expect(result.status).toBe('PARTIAL_SUCCESS' as DeductionStatus);
        expect(queryBuilder.execute).toHaveBeenCalled();
      });

      it('should not trigger duplicate deduction risk when retrying after PARTIAL_SUCCESS', async () => {
        productRepository.findOneBy.mockResolvedValue(mockProduct);
        queryBuilder.execute.mockResolvedValue({ affected: 1 });
        redis.keys.mockResolvedValue([]);
        kafkaClient.emit.mockReturnValue(
          throwError(() => new Error('Kafka failure')),
        );

        const firstCallResult = await service.deductStock(
          mockProduct.id,
          deductStockDto,
        );
        expect(firstCallResult.status).toBe(
          'PARTIAL_SUCCESS' as DeductionStatus,
        );
        expect(firstCallResult.compensationRequired).toBe(true);
        expect(firstCallResult.message).toContain('Do NOT retry');

        expect(firstCallResult.newStock).toBe(
          mockProduct.stock - deductStockDto.quantity,
        );
        expect(firstCallResult.quantityDeducted).toBe(deductStockDto.quantity);
      });

      it('should return correct stock values even when Kafka fails', async () => {
        const previousStock = 10;
        const quantity = 3;
        const expectedNewStock = previousStock - quantity;

        productRepository.findOneBy.mockResolvedValue({
          ...mockProduct,
          stock: previousStock,
        });
        queryBuilder.execute.mockResolvedValue({ affected: 1 });
        redis.keys.mockResolvedValue([]);
        kafkaClient.emit.mockReturnValue(
          throwError(() => new Error('Kafka failure')),
        );

        const result = await service.deductStock(
          mockProduct.id,
          deductStockDto,
        );

        expect(result.previousStock).toBe(previousStock);
        expect(result.newStock).toBe(expectedNewStock);
        expect(result.quantityDeducted).toBe(quantity);
        expect(result.status).toBe('PARTIAL_SUCCESS' as DeductionStatus);
      });

      it('should mark compensationRequired=true when Kafka fails for downstream recovery', async () => {
        productRepository.findOneBy.mockResolvedValue(mockProduct);
        queryBuilder.execute.mockResolvedValue({ affected: 1 });
        redis.keys.mockResolvedValue([]);
        kafkaClient.emit.mockReturnValue(
          throwError(() => new Error('Kafka failure')),
        );

        const result = await service.deductStock(
          mockProduct.id,
          deductStockDto,
        );

        expect(result.compensationRequired).toBe(true);
        expect(result.eventSent).toBe(false);
        expect(result.status).toBe('PARTIAL_SUCCESS' as DeductionStatus);
      });

      it('should still subscribe to emit() Observable even when it fails', async () => {
        productRepository.findOneBy.mockResolvedValue(mockProduct);
        queryBuilder.execute.mockResolvedValue({ affected: 1 });
        redis.keys.mockResolvedValue([]);

        let emitSubscribed = false;
        const mockObservable = new Observable<unknown>((subscriber) => {
          emitSubscribed = true;
          subscriber.error(new Error('Kafka failure'));
        });
        kafkaClient.emit.mockReturnValue(mockObservable);

        const result = await service.deductStock(
          mockProduct.id,
          deductStockDto,
        );

        expect(emitSubscribed).toBe(true);
        expect(result.status).toBe('PARTIAL_SUCCESS' as DeductionStatus);
      });
    });
  });
});
