import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, Logger } from '@nestjs/common';
import { Repository } from 'typeorm';
import { ProductsService } from './products.service';
import { Product } from './entities/product.entity';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { of, throwError } from 'rxjs';

type MockRepository<T = unknown> = {
  [K in keyof Repository<T>]: jest.Mock;
};

const createMockProductRepository = (): MockRepository<Product> => ({
  create: jest.fn(),
  save: jest.fn(),
  find: jest.fn(),
  findOneBy: jest.fn(),
  preload: jest.fn(),
  remove: jest.fn(),
  createQueryBuilder: jest.fn(),
  findAndCount: jest.fn(),
  count: jest.fn(),
  delete: jest.fn(),
  update: jest.fn(),
  insert: jest.fn(),
  upsert: jest.fn(),
  increment: jest.fn(),
  decrement: jest.fn(),
  softDelete: jest.fn(),
  restore: jest.fn(),
  findByIds: jest.fn(),
  query: jest.fn(),
  clear: jest.fn(),
  metadata: {} as never,
  manager: {} as never,
  target: {} as never,
});

const createMockRedis = () => ({
  get: jest.fn(),
  set: jest.fn(),
  del: jest.fn(),
});

const createMockKafkaClient = () => ({
  emit: jest.fn(),
});

const createMockProduct = (id: string, name: string): Product => {
  const now = new Date();
  return {
    id,
    name,
    description: 'Test Description',
    price: 100,
    stock: 10,
    createdAt: now,
    updatedAt: now,
  };
};

describe('ProductsService', () => {
  let service: ProductsService;
  let productRepository: MockRepository<Product>;
  let redis: ReturnType<typeof createMockRedis>;
  let kafkaClient: ReturnType<typeof createMockKafkaClient>;
  let loggerErrorSpy: jest.SpyInstance;
  let loggerLogSpy: jest.SpyInstance;

  beforeEach(async () => {
    productRepository = createMockProductRepository();
    redis = createMockRedis();
    kafkaClient = createMockKafkaClient();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductsService,
        {
          provide: getRepositoryToken(Product),
          useValue: productRepository,
        },
        {
          provide: 'REDIS_CLIENT',
          useValue: redis,
        },
        {
          provide: 'KAFKA_SERVICE',
          useValue: kafkaClient,
        },
      ],
    }).compile();

    service = module.get<ProductsService>(ProductsService);

    loggerErrorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    loggerLogSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation();

    jest.clearAllMocks();
  });

  afterEach(() => {
    loggerErrorSpy.mockRestore();
    loggerLogSpy.mockRestore();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create a product, update cache, and emit kafka event', async () => {
      const createProductDto: CreateProductDto = {
        name: 'Test Product',
        description: 'Test Description',
        price: 100,
        stock: 10,
      };

      const savedProduct = createMockProduct('1', 'Test Product');

      productRepository.create.mockReturnValue(savedProduct);
      productRepository.save.mockResolvedValue(savedProduct);
      kafkaClient.emit.mockReturnValue(of(null));

      const result = await service.create(createProductDto);

      expect(productRepository.create.mock.calls).toEqual([[createProductDto]]);
      expect(productRepository.save.mock.calls).toEqual([[savedProduct]]);
      expect(redis.del.mock.calls).toEqual([['products:all']]);
      expect(redis.set.mock.calls).toEqual([
        ['products:1', JSON.stringify(savedProduct), 'EX', 3600],
      ]);
      expect(kafkaClient.emit.mock.calls).toEqual([
        ['product_created', JSON.stringify(savedProduct)],
      ]);
      expect(loggerLogSpy.mock.calls).toEqual([
        [expect.stringContaining('Evento confirmado')],
      ]);
      expect(result).toEqual(savedProduct);
    });

    it('should not throw when kafka emit fails, just log error', async () => {
      const createProductDto: CreateProductDto = {
        name: 'Test Product',
        description: 'Test Description',
        price: 100,
        stock: 10,
      };

      const savedProduct = createMockProduct('1', 'Test Product');
      const kafkaError = new Error('Kafka connection failed');

      productRepository.create.mockReturnValue(savedProduct);
      productRepository.save.mockResolvedValue(savedProduct);
      kafkaClient.emit.mockReturnValue(throwError(() => kafkaError));

      const result = await service.create(createProductDto);

      expect(result).toEqual(savedProduct);
      expect(loggerErrorSpy.mock.calls).toEqual([
        [expect.stringContaining('Falha ao enviar evento'), kafkaError.stack],
      ]);
      expect(loggerLogSpy.mock.calls).not.toContainEqual([
        expect.stringContaining('Evento confirmado'),
      ]);
    });
  });

  describe('findAll', () => {
    it('should return products from cache if available', async () => {
      const cachedProducts = [createMockProduct('1', 'Cached Product')];
      const jsonStr = JSON.stringify(cachedProducts);
      redis.get.mockResolvedValue(jsonStr);

      const result = await service.findAll();

      expect(redis.get.mock.calls).toEqual([['products:all']]);
      expect(productRepository.find.mock.calls).toEqual([]);
      expect(result).toEqual(JSON.parse(jsonStr));
    });

    it('should fetch from database and cache if not in cache', async () => {
      const dbProducts = [createMockProduct('1', 'DB Product')];
      redis.get.mockResolvedValue(null);
      productRepository.find.mockResolvedValue(dbProducts);

      const result = await service.findAll();

      expect(productRepository.find.mock.calls).toEqual([[]]);
      expect(redis.set.mock.calls).toEqual([
        ['products:all', JSON.stringify(dbProducts), 'EX', 3600],
      ]);
      expect(result).toEqual(dbProducts);
    });
  });

  describe('findOne', () => {
    it('should return product from cache if available', async () => {
      const cachedProduct = createMockProduct('1', 'Cached Product');
      const jsonStr = JSON.stringify(cachedProduct);
      redis.get.mockResolvedValue(jsonStr);

      const result = await service.findOne('1');

      expect(redis.get.mock.calls).toEqual([['products:1']]);
      expect(productRepository.findOneBy.mock.calls).toEqual([]);
      expect(result).toEqual(JSON.parse(jsonStr));
    });

    it('should fetch from database, cache, and return if not in cache', async () => {
      const dbProduct = createMockProduct('1', 'DB Product');
      redis.get.mockResolvedValue(null);
      productRepository.findOneBy.mockResolvedValue(dbProduct);

      const result = await service.findOne('1');

      expect(productRepository.findOneBy.mock.calls).toEqual([[{ id: '1' }]]);
      expect(redis.set.mock.calls).toEqual([
        ['products:1', JSON.stringify(dbProduct), 'EX', 3600],
      ]);
      expect(result).toEqual(dbProduct);
    });

    it('should throw NotFoundException if product not found', async () => {
      redis.get.mockResolvedValue(null);
      productRepository.findOneBy.mockResolvedValue(null);

      await expect(service.findOne('nonexistent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('should update a product, invalidate cache, and emit kafka event', async () => {
      const updateProductDto: UpdateProductDto = { name: 'Updated Product' };
      const existingProduct = createMockProduct('1', 'Original Product');
      const updatedProduct = { ...existingProduct, ...updateProductDto };

      productRepository.preload.mockResolvedValue(updatedProduct);
      productRepository.save.mockResolvedValue(updatedProduct);
      kafkaClient.emit.mockReturnValue(of(null));

      const result = await service.update('1', updateProductDto);

      expect(productRepository.preload.mock.calls).toEqual([
        [{ id: '1', ...updateProductDto }],
      ]);
      expect(productRepository.save.mock.calls).toEqual([[updatedProduct]]);
      expect(redis.del.mock.calls).toEqual([['products:all']]);
      expect(redis.set.mock.calls).toEqual([
        ['products:1', JSON.stringify(updatedProduct), 'EX', 3600],
      ]);
      expect(kafkaClient.emit.mock.calls).toEqual([
        ['product_updated', JSON.stringify(updatedProduct)],
      ]);
      expect(result).toEqual(updatedProduct);
    });

    it('should throw NotFoundException if product not found', async () => {
      productRepository.preload.mockResolvedValue(null);

      await expect(
        service.update('nonexistent', { name: 'Test' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should not throw when kafka emit fails during update', async () => {
      const updateProductDto: UpdateProductDto = { name: 'Updated Product' };
      const updatedProduct = createMockProduct('1', 'Updated Product');

      productRepository.preload.mockResolvedValue(updatedProduct);
      productRepository.save.mockResolvedValue(updatedProduct);
      kafkaClient.emit.mockReturnValue(
        throwError(() => new Error('Kafka error')),
      );

      const result = await service.update('1', updateProductDto);

      expect(result).toEqual(updatedProduct);
      expect(loggerErrorSpy.mock.calls).toEqual([
        [expect.stringContaining('Falha ao enviar evento'), expect.any(String)],
      ]);
    });
  });

  describe('remove', () => {
    it('should remove a product, delete cache, and emit kafka event', async () => {
      const product = createMockProduct('1', 'Product to Remove');

      const findOneSpy = jest
        .spyOn(service, 'findOne')
        .mockResolvedValue(product);
      productRepository.remove.mockResolvedValue(product);
      kafkaClient.emit.mockReturnValue(of(null));

      await service.remove('1');

      expect(findOneSpy.mock.calls).toEqual([['1']]);
      expect(productRepository.remove.mock.calls).toEqual([[product]]);
      expect(redis.del.mock.calls).toEqual([['products:all'], ['products:1']]);
      expect(kafkaClient.emit.mock.calls).toEqual([
        ['product_deleted', JSON.stringify({ id: '1' })],
      ]);
    });

    it('should throw NotFoundException if product not found', async () => {
      jest
        .spyOn(service, 'findOne')
        .mockRejectedValue(new NotFoundException('Product not found'));

      await expect(service.remove('nonexistent')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should not throw when kafka emit fails during remove', async () => {
      const product = createMockProduct('1', 'Product to Remove');

      jest.spyOn(service, 'findOne').mockResolvedValue(product);
      productRepository.remove.mockResolvedValue(product);
      kafkaClient.emit.mockReturnValue(
        throwError(() => new Error('Kafka error')),
      );

      await expect(service.remove('1')).resolves.toBeUndefined();
      expect(loggerErrorSpy.mock.calls).toEqual([
        [expect.stringContaining('Falha ao enviar evento'), expect.any(String)],
      ]);
    });
  });
});
