import { Inject, Injectable, Logger } from '@nestjs/common';
import { Redis } from 'ioredis';
import { Product } from './entities/product.entity';

@Injectable()
export class ProductCacheService {
  private readonly logger = new Logger(ProductCacheService.name);
  private readonly CACHE_TTL = 3600;
  private readonly ALL_PRODUCTS_KEY = 'products:all';
  private readonly PRODUCT_KEY_PREFIX = 'products:';

  constructor(@Inject('REDIS_CLIENT') private readonly redis: Redis) {}

  getProductKey(id: string): string {
    return `${this.PRODUCT_KEY_PREFIX}${id}`;
  }

  async getAllProducts(): Promise<Product[] | null> {
    const cached = await this.redis.get(this.ALL_PRODUCTS_KEY);
    if (cached) {
      this.logger.log('Cache hit for all products');
      return JSON.parse(cached) as Product[];
    }
    this.logger.log('Cache miss for all products');
    return null;
  }

  async setAllProducts(products: Product[]): Promise<void> {
    await this.redis.set(
      this.ALL_PRODUCTS_KEY,
      JSON.stringify(products),
      'EX',
      this.CACHE_TTL,
    );
    this.logger.log('Set cache for all products');
  }

  async getProduct(id: string): Promise<Product | null> {
    const key = this.getProductKey(id);
    const cached = await this.redis.get(key);
    if (cached) {
      this.logger.log(`Cache hit for product ${id}`);
      return JSON.parse(cached) as Product;
    }
    this.logger.log(`Cache miss for product ${id}`);
    return null;
  }

  async setProduct(product: Product): Promise<void> {
    const key = this.getProductKey(product.id);
    await this.redis.set(key, JSON.stringify(product), 'EX', this.CACHE_TTL);
    this.logger.log(`Set cache for product ${product.id}`);
  }

  async invalidateAllProducts(): Promise<void> {
    await this.redis.del(this.ALL_PRODUCTS_KEY);
    this.logger.log('Invalidated all products cache');
  }

  async invalidateProduct(id: string): Promise<void> {
    const key = this.getProductKey(id);
    await this.redis.del(key);
    this.logger.log(`Invalidated cache for product ${id}`);
  }

  async invalidateProductAndAll(id: string): Promise<void> {
    await this.invalidateAllProducts();
    await this.invalidateProduct(id);
  }

  async refreshProduct(product: Product): Promise<void> {
    await this.invalidateAllProducts();
    await this.setProduct(product);
  }
}
