import { Inject, Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ClientKafka } from '@nestjs/microservices';
import { Redis } from 'ioredis';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { Product } from './entities/product.entity';
import {
  logInfo,
  logError,
  LogCategory,
} from '../observability/structured-logger';

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);

  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @Inject('REDIS_CLIENT') private readonly redis: Redis,
    @Inject('KAFKA_SERVICE') private readonly kafkaClient: ClientKafka,
  ) {}

  async create(createProductDto: CreateProductDto): Promise<Product> {
    let product: Product;
    const dbStart = Date.now();
    try {
      product = this.productRepository.create(createProductDto);
      await this.productRepository.save(product);
      logInfo({
        category: LogCategory.DB,
        operation: 'create',
        entityId: product.id,
        duration: Date.now() - dbStart,
        status: 'success',
      });
    } catch (error) {
      logError({
        category: LogCategory.DB,
        operation: 'create',
        duration: Date.now() - dbStart,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }

    const redisStart = Date.now();
    try {
      await this.redis.del('products:all');
      await this.redis.set(
        `products:${product.id}`,
        JSON.stringify(product),
        'EX',
        3600,
      );
      logInfo({
        category: LogCategory.REDIS,
        operation: 'invalidate_and_set',
        entityId: product.id,
        duration: Date.now() - redisStart,
        status: 'success',
      });
    } catch (error) {
      logError({
        category: LogCategory.REDIS,
        operation: 'invalidate_and_set',
        entityId: product.id,
        duration: Date.now() - redisStart,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }

    const kafkaStart = Date.now();
    try {
      this.kafkaClient.emit('product_created', JSON.stringify(product));
      this.logger.log(
        `🚀 [PRODUCER] Evento enviado: product_created para ID ${product.id}`,
      );
      logInfo({
        category: LogCategory.KAFKA,
        operation: 'produce',
        entityId: product.id,
        topic: 'product_created',
        duration: Date.now() - kafkaStart,
        status: 'success',
      });
    } catch (error) {
      logError({
        category: LogCategory.KAFKA,
        operation: 'produce',
        entityId: product.id,
        topic: 'product_created',
        duration: Date.now() - kafkaStart,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }

    return product;
  }

  async findAll(): Promise<Product[]> {
    const redisGetStart = Date.now();
    let cachedProducts: string | null;
    try {
      cachedProducts = await this.redis.get('products:all');
      if (cachedProducts) {
        logInfo({
          category: LogCategory.REDIS,
          operation: 'get',
          key: 'products:all',
          result: 'hit',
          duration: Date.now() - redisGetStart,
          status: 'success',
        });
        return JSON.parse(cachedProducts) as Product[];
      }
      logInfo({
        category: LogCategory.REDIS,
        operation: 'get',
        key: 'products:all',
        result: 'miss',
        duration: Date.now() - redisGetStart,
        status: 'success',
      });
    } catch (error) {
      logError({
        category: LogCategory.REDIS,
        operation: 'get',
        key: 'products:all',
        duration: Date.now() - redisGetStart,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }

    const dbStart = Date.now();
    let products: Product[];
    try {
      products = await this.productRepository.find();
      logInfo({
        category: LogCategory.DB,
        operation: 'find',
        duration: Date.now() - dbStart,
        status: 'success',
      });
    } catch (error) {
      logError({
        category: LogCategory.DB,
        operation: 'find',
        duration: Date.now() - dbStart,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }

    const redisSetStart = Date.now();
    try {
      await this.redis.set(
        'products:all',
        JSON.stringify(products),
        'EX',
        3600,
      );
      logInfo({
        category: LogCategory.REDIS,
        operation: 'set',
        key: 'products:all',
        duration: Date.now() - redisSetStart,
        status: 'success',
      });
    } catch (error) {
      logError({
        category: LogCategory.REDIS,
        operation: 'set',
        key: 'products:all',
        duration: Date.now() - redisSetStart,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }

    return products;
  }

  async findOne(id: string): Promise<Product> {
    const redisGetStart = Date.now();
    let cachedProduct: string | null;
    try {
      cachedProduct = await this.redis.get(`products:${id}`);
      if (cachedProduct) {
        logInfo({
          category: LogCategory.REDIS,
          operation: 'get',
          entityId: id,
          result: 'hit',
          duration: Date.now() - redisGetStart,
          status: 'success',
        });
        return JSON.parse(cachedProduct) as Product;
      }
      logInfo({
        category: LogCategory.REDIS,
        operation: 'get',
        entityId: id,
        result: 'miss',
        duration: Date.now() - redisGetStart,
        status: 'success',
      });
    } catch (error) {
      logError({
        category: LogCategory.REDIS,
        operation: 'get',
        entityId: id,
        duration: Date.now() - redisGetStart,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }

    const dbStart = Date.now();
    let product: Product | null;
    try {
      product = await this.productRepository.findOneBy({ id });
      if (!product) {
        throw new NotFoundException(`Product with ID ${id} not found`);
      }
      logInfo({
        category: LogCategory.DB,
        operation: 'find_one',
        entityId: id,
        duration: Date.now() - dbStart,
        status: 'success',
      });
    } catch (error) {
      if (error instanceof NotFoundException) {
        logInfo({
          category: LogCategory.DB,
          operation: 'find_one',
          entityId: id,
          duration: Date.now() - dbStart,
          status: 'error',
          error: 'Product not found',
        });
      } else {
        logError({
          category: LogCategory.DB,
          operation: 'find_one',
          entityId: id,
          duration: Date.now() - dbStart,
          error: error instanceof Error ? error.message : String(error),
        });
      }
      throw error;
    }

    const redisSetStart = Date.now();
    try {
      await this.redis.set(
        `products:${id}`,
        JSON.stringify(product),
        'EX',
        3600,
      );
      logInfo({
        category: LogCategory.REDIS,
        operation: 'set',
        entityId: id,
        duration: Date.now() - redisSetStart,
        status: 'success',
      });
    } catch (error) {
      logError({
        category: LogCategory.REDIS,
        operation: 'set',
        entityId: id,
        duration: Date.now() - redisSetStart,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }

    return product;
  }

  async update(
    id: string,
    updateProductDto: UpdateProductDto,
  ): Promise<Product> {
    const dbStart = Date.now();
    let product: Product | undefined;
    try {
      product = await this.productRepository.preload({
        id,
        ...updateProductDto,
      });

      if (!product) {
        throw new NotFoundException(`Product with ID ${id} not found`);
      }

      await this.productRepository.save(product);
      logInfo({
        category: LogCategory.DB,
        operation: 'update',
        entityId: id,
        duration: Date.now() - dbStart,
        status: 'success',
      });
    } catch (error) {
      if (error instanceof NotFoundException) {
        logInfo({
          category: LogCategory.DB,
          operation: 'update',
          entityId: id,
          duration: Date.now() - dbStart,
          status: 'error',
          error: 'Product not found',
        });
      } else {
        logError({
          category: LogCategory.DB,
          operation: 'update',
          entityId: id,
          duration: Date.now() - dbStart,
          error: error instanceof Error ? error.message : String(error),
        });
      }
      throw error;
    }

    const redisStart = Date.now();
    try {
      await this.redis.del('products:all');
      await this.redis.set(
        `products:${id}`,
        JSON.stringify(product),
        'EX',
        3600,
      );
      logInfo({
        category: LogCategory.REDIS,
        operation: 'invalidate_and_set',
        entityId: id,
        duration: Date.now() - redisStart,
        status: 'success',
      });
    } catch (error) {
      logError({
        category: LogCategory.REDIS,
        operation: 'invalidate_and_set',
        entityId: id,
        duration: Date.now() - redisStart,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }

    const kafkaStart = Date.now();
    try {
      this.kafkaClient.emit('product_updated', JSON.stringify(product));
      logInfo({
        category: LogCategory.KAFKA,
        operation: 'produce',
        entityId: id,
        topic: 'product_updated',
        duration: Date.now() - kafkaStart,
        status: 'success',
      });
    } catch (error) {
      logError({
        category: LogCategory.KAFKA,
        operation: 'produce',
        entityId: id,
        topic: 'product_updated',
        duration: Date.now() - kafkaStart,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }

    return product;
  }

  async remove(id: string): Promise<void> {
    const product = await this.productRepository.findOneBy({ id });
    if (!product) {
      throw new NotFoundException(`Product with ID ${id} not found`);
    }

    const dbStart = Date.now();
    try {
      await this.productRepository.remove(product);
      logInfo({
        category: LogCategory.DB,
        operation: 'delete',
        entityId: id,
        duration: Date.now() - dbStart,
        status: 'success',
      });
    } catch (error) {
      logError({
        category: LogCategory.DB,
        operation: 'delete',
        entityId: id,
        duration: Date.now() - dbStart,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }

    const redisStart = Date.now();
    try {
      await this.redis.del('products:all');
      await this.redis.del(`products:${id}`);
      logInfo({
        category: LogCategory.REDIS,
        operation: 'invalidate',
        entityId: id,
        duration: Date.now() - redisStart,
        status: 'success',
      });
    } catch (error) {
      logError({
        category: LogCategory.REDIS,
        operation: 'invalidate',
        entityId: id,
        duration: Date.now() - redisStart,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }

    const kafkaStart = Date.now();
    try {
      this.kafkaClient.emit('product_deleted', { id });
      logInfo({
        category: LogCategory.KAFKA,
        operation: 'produce',
        entityId: id,
        topic: 'product_deleted',
        duration: Date.now() - kafkaStart,
        status: 'success',
      });
    } catch (error) {
      logError({
        category: LogCategory.KAFKA,
        operation: 'produce',
        entityId: id,
        topic: 'product_deleted',
        duration: Date.now() - kafkaStart,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }
}
