import { Inject, Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ClientKafka } from '@nestjs/microservices';
import { Redis } from 'ioredis';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { Product } from './entities/product.entity';
import { ProductNameConflictException } from './exceptions/product-name-conflict.exception';

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);
  private readonly CACHE_KEY_PATTERN = 'products:*';

  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @Inject('REDIS_CLIENT') private readonly redis: Redis,
    @Inject('KAFKA_SERVICE') private readonly kafkaClient: ClientKafka,
  ) {}

  private async clearAllProductCaches(): Promise<void> {
    let cursor = '0';
    const keysToDelete: string[] = [];

    do {
      const [nextCursor, keys] = await this.redis.scan(
        cursor,
        'MATCH',
        this.CACHE_KEY_PATTERN,
        'COUNT',
        '100',
      );
      cursor = nextCursor;
      keysToDelete.push(...keys);
    } while (cursor !== '0');

    if (keysToDelete.length > 0) {
      await this.redis.del(...keysToDelete);
      this.logger.log(
        `[CACHE] Cleared ${keysToDelete.length} product cache keys`,
      );
    }
  }

  private async checkNameConflict(
    name: string,
    excludeId?: string,
  ): Promise<void> {
    const existingProduct = await this.productRepository
      .createQueryBuilder('product')
      .where('product.name = :name', { name })
      .andWhere('product.deletedAt IS NULL')
      .getOne();

    if (existingProduct && existingProduct.id !== excludeId) {
      throw new ProductNameConflictException(name);
    }
  }

  async create(createProductDto: CreateProductDto): Promise<Product> {
    await this.checkNameConflict(createProductDto.name);

    const product = this.productRepository.create(createProductDto);
    await this.productRepository.save(product);

    await this.clearAllProductCaches();
    await this.redis.set(
      `products:${product.id}`,
      JSON.stringify(product),
      'EX',
      3600,
    );

    this.kafkaClient.emit('product_created', JSON.stringify(product));
    this.logger.log(
      `🚀 [PRODUCER] Evento enviado: product_created para ID ${product.id}`,
    );

    return product;
  }

  async findAll(): Promise<Product[]> {
    const cachedProducts = await this.redis.get('products:all');
    if (cachedProducts) {
      return JSON.parse(cachedProducts) as Product[];
    }

    const products = await this.productRepository.find({
      withDeleted: false,
    });

    await this.redis.set('products:all', JSON.stringify(products), 'EX', 3600);

    return products;
  }

  async findOne(id: string): Promise<Product> {
    const cachedProduct = await this.redis.get(`products:${id}`);
    if (cachedProduct) {
      const parsed = JSON.parse(cachedProduct) as Product;
      if (parsed.deletedAt) {
        throw new NotFoundException(`Product with ID ${id} not found`);
      }
      return parsed;
    }

    const product = await this.productRepository.findOne({
      where: { id },
      withDeleted: false,
    });
    if (!product) {
      throw new NotFoundException(`Product with ID ${id} not found`);
    }

    await this.redis.set(`products:${id}`, JSON.stringify(product), 'EX', 3600);
    return product;
  }

  async update(
    id: string,
    updateProductDto: UpdateProductDto,
  ): Promise<Product> {
    const existingProduct = await this.productRepository.findOne({
      where: { id },
      withDeleted: false,
    });
    if (!existingProduct) {
      throw new NotFoundException(`Product with ID ${id} not found`);
    }

    if (
      updateProductDto.name &&
      updateProductDto.name !== existingProduct.name
    ) {
      await this.checkNameConflict(updateProductDto.name, id);
    }

    const product = await this.productRepository.preload({
      id,
      ...updateProductDto,
    });
    if (!product) {
      throw new NotFoundException(`Product with ID ${id} not found`);
    }

    await this.productRepository.save(product);

    await this.clearAllProductCaches();
    await this.redis.set(`products:${id}`, JSON.stringify(product), 'EX', 3600);

    this.kafkaClient.emit('product_updated', JSON.stringify(product));

    return product;
  }

  async remove(id: string): Promise<void> {
    const existingProduct = await this.productRepository.findOne({
      where: { id },
      withDeleted: true,
    });
    if (!existingProduct) {
      throw new NotFoundException(`Product with ID ${id} not found`);
    }

    if (existingProduct.deletedAt) {
      this.logger.log(
        `[SOFT-DELETE] Product with ID ${id} is already deleted, treating as idempotent`,
      );
      return;
    }

    await this.productRepository.softDelete(id);

    await this.clearAllProductCaches();

    this.kafkaClient.emit('product_deleted', { id });
    this.logger.log(
      `🚀 [PRODUCER] Evento enviado: product_deleted para ID ${id}`,
    );
  }
}
