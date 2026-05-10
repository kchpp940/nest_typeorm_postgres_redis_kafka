import { Inject, Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ClientKafka } from '@nestjs/microservices';
import { Redis } from 'ioredis';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { Product } from './entities/product.entity';

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);
  private readonly CACHE_TTL = 3600;
  private readonly ALL_PRODUCTS_KEY = 'products:all';

  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @Inject('REDIS_CLIENT') private readonly redis: Redis,
    @Inject('KAFKA_SERVICE') private readonly kafkaClient: ClientKafka,
  ) {}

  async create(createProductDto: CreateProductDto): Promise<Product> {
    const product = this.productRepository.create(createProductDto);
    await this.productRepository.save(product);

    await this.refreshProductCache(product);
    this.emitProductEvent('product_created', product);

    return product;
  }

  async findAll(): Promise<Product[]> {
    const cachedProducts = await this.redis.get(this.ALL_PRODUCTS_KEY);
    if (cachedProducts) {
      return JSON.parse(cachedProducts) as Product[];
    }

    const products = await this.productRepository.find();

    await this.redis.set(
      this.ALL_PRODUCTS_KEY,
      JSON.stringify(products),
      'EX',
      this.CACHE_TTL,
    );

    return products;
  }

  async findOne(id: string): Promise<Product> {
    const cachedProduct = await this.redis.get(this.getProductCacheKey(id));
    if (cachedProduct) {
      return JSON.parse(cachedProduct) as Product;
    }

    const product = await this.productRepository.findOneBy({ id });
    if (!product) {
      throw this.createNotFoundException(id);
    }

    await this.redis.set(
      this.getProductCacheKey(id),
      JSON.stringify(product),
      'EX',
      this.CACHE_TTL,
    );
    return product;
  }

  async update(
    id: string,
    updateProductDto: UpdateProductDto,
  ): Promise<Product> {
    const product = await this.productRepository.preload({
      id,
      ...updateProductDto,
    });

    if (!product) {
      throw this.createNotFoundException(id);
    }

    await this.productRepository.save(product);

    await this.refreshProductCache(product);
    this.emitProductEvent('product_updated', product);

    return product;
  }

  async remove(id: string): Promise<void> {
    const product = await this.findOne(id);
    await this.productRepository.remove(product);

    await this.invalidateAllProductsCache();
    await this.invalidateProductCache(id);

    this.emitProductDeletedEvent(id);
  }

  private getProductCacheKey(id: string): string {
    return `products:${id}`;
  }

  private createNotFoundException(id: string): NotFoundException {
    return new NotFoundException(`Product with ID ${id} not found`);
  }

  private async refreshProductCache(product: Product): Promise<void> {
    await this.invalidateAllProductsCache();
    await this.redis.set(
      this.getProductCacheKey(product.id),
      JSON.stringify(product),
      'EX',
      this.CACHE_TTL,
    );
  }

  private async invalidateAllProductsCache(): Promise<void> {
    await this.redis.del(this.ALL_PRODUCTS_KEY);
  }

  private async invalidateProductCache(id: string): Promise<void> {
    await this.redis.del(this.getProductCacheKey(id));
  }

  private emitProductEvent(eventName: string, product: Product): void {
    this.kafkaClient.emit(eventName, JSON.stringify(product));
    this.logger.log(
      `🚀 [PRODUCER] Evento enviado: ${eventName} para ID ${product.id}`,
    );
  }

  private emitProductDeletedEvent(id: string): void {
    this.kafkaClient.emit('product_deleted', { id });
  }
}
