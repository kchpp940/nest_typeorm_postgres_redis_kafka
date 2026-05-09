import {
  Inject,
  Injectable,
  NotFoundException,
  Logger,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder, Brackets } from 'typeorm';
import { ClientKafka } from '@nestjs/microservices';
import { Redis } from 'ioredis';
import { createHash } from 'crypto';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { SearchProductsDto, SortOrder } from './dto/search-products.dto';
import { Product } from './entities/product.entity';
import { PaginatedResult } from './types/paginated-result.type';

interface CursorData {
  createdAt: string;
  id: string;
}

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);
  private readonly OLD_LIST_CACHE_KEY = 'products:all';
  private readonly LIST_CACHE_PREFIX = 'products:list:';
  private readonly ITEM_CACHE_PREFIX = 'products:';
  private readonly CACHE_TTL = 3600;
  private readonly DEFAULT_LIMIT = 20;
  private readonly MAX_LIMIT = 100;

  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @Inject('REDIS_CLIENT') private readonly redis: Redis,
    @Inject('KAFKA_SERVICE') private readonly kafkaClient: ClientKafka,
  ) {}

  private generateCacheKey(searchDto: SearchProductsDto): string {
    const sortedKeys = Object.keys(searchDto).sort();
    const params: Record<string, unknown> = {};
    for (const key of sortedKeys) {
      const value = searchDto[key as keyof SearchProductsDto];
      if (value !== undefined && value !== null && value !== '') {
        params[key] = value;
      }
    }
    const serialized = JSON.stringify(params);
    const hash = createHash('md5').update(serialized).digest('hex');
    return `${this.LIST_CACHE_PREFIX}${hash}`;
  }

  private decodeCursor(cursor: string): CursorData {
    try {
      const decoded = Buffer.from(cursor, 'base64').toString('utf-8');
      return JSON.parse(decoded) as CursorData;
    } catch {
      throw new BadRequestException('Invalid cursor format');
    }
  }

  private encodeCursor(product: Product): string {
    const data: CursorData = {
      createdAt: product.createdAt.toISOString(),
      id: product.id,
    };
    return Buffer.from(JSON.stringify(data)).toString('base64');
  }

  private buildQueryBuilder(
    searchDto: SearchProductsDto,
  ): SelectQueryBuilder<Product> {
    const qb = this.productRepository.createQueryBuilder('product');

    if (searchDto.keyword) {
      const keyword = `%${searchDto.keyword}%`;
      qb.andWhere(
        new Brackets((subQb) => {
          subQb
            .where('product.name ILIKE :keyword', { keyword })
            .orWhere('product.description ILIKE :keyword', { keyword });
        }),
      );
    }

    if (searchDto.minPrice !== undefined) {
      qb.andWhere('product.price >= :minPrice', {
        minPrice: searchDto.minPrice,
      });
    }

    if (searchDto.maxPrice !== undefined) {
      qb.andWhere('product.price <= :maxPrice', {
        maxPrice: searchDto.maxPrice,
      });
    }

    if (searchDto.minStock !== undefined) {
      qb.andWhere('product.stock >= :minStock', {
        minStock: searchDto.minStock,
      });
    }

    if (searchDto.maxStock !== undefined) {
      qb.andWhere('product.stock <= :maxStock', {
        maxStock: searchDto.maxStock,
      });
    }

    const sortOrder = searchDto.sortOrder || SortOrder.DESC;
    qb.orderBy('product.createdAt', sortOrder);
    qb.addOrderBy('product.id', sortOrder);

    return qb;
  }

  private applyCursorPagination(
    qb: SelectQueryBuilder<Product>,
    cursor: CursorData,
    sortOrder: SortOrder,
  ): void {
    const { createdAt, id } = cursor;
    if (sortOrder === SortOrder.DESC) {
      qb.andWhere(
        new Brackets((subQb) => {
          subQb
            .where('product.createdAt < :cursorCreatedAt', {
              cursorCreatedAt: createdAt,
            })
            .orWhere(
              new Brackets((subQb2) => {
                subQb2
                  .where('product.createdAt = :cursorCreatedAt', {
                    cursorCreatedAt: createdAt,
                  })
                  .andWhere('product.id < :cursorId', { cursorId: id });
              }),
            );
        }),
      );
    } else {
      qb.andWhere(
        new Brackets((subQb) => {
          subQb
            .where('product.createdAt > :cursorCreatedAt', {
              cursorCreatedAt: createdAt,
            })
            .orWhere(
              new Brackets((subQb2) => {
                subQb2
                  .where('product.createdAt = :cursorCreatedAt', {
                    cursorCreatedAt: createdAt,
                  })
                  .andWhere('product.id > :cursorId', { cursorId: id });
              }),
            );
        }),
      );
    }
  }

  async search(
    searchDto: SearchProductsDto,
  ): Promise<PaginatedResult<Product>> {
    let decodedCursor: CursorData | undefined;
    if (searchDto.cursor) {
      decodedCursor = this.decodeCursor(searchDto.cursor);
    }

    const limit = Math.min(
      searchDto.limit || this.DEFAULT_LIMIT,
      this.MAX_LIMIT,
    );
    const sortOrder = searchDto.sortOrder || SortOrder.DESC;

    const cacheKey = this.generateCacheKey(searchDto);

    const cached = await this.redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached) as PaginatedResult<Product>;
    }

    const qb = this.buildQueryBuilder(searchDto);

    if (decodedCursor) {
      this.applyCursorPagination(qb, decodedCursor, sortOrder);
    }

    qb.limit(limit + 1);

    const products = await qb.getMany();

    const hasMore = products.length > limit;
    const items = hasMore ? products.slice(0, limit) : products;
    const nextCursor =
      items.length > 0 && hasMore
        ? this.encodeCursor(items[items.length - 1])
        : null;

    const result: PaginatedResult<Product> = {
      items,
      nextCursor,
      hasMore,
    };

    await this.redis.set(
      cacheKey,
      JSON.stringify(result),
      'EX',
      this.CACHE_TTL,
    );

    return result;
  }

  async findAll(): Promise<Product[]> {
    const result = await this.search({});
    return result.items;
  }

  async create(createProductDto: CreateProductDto): Promise<Product> {
    const product = this.productRepository.create(createProductDto);
    await this.productRepository.save(product);

    await this.invalidateAllListCaches();
    await this.redis.set(
      `products:${product.id}`,
      JSON.stringify(product),
      'EX',
      this.CACHE_TTL,
    );

    this.kafkaClient.emit('product_created', JSON.stringify(product));
    this.logger.log(
      `🚀 [PRODUCER] Evento enviado: product_created para ID ${product.id}`,
    );

    return product;
  }

  async findOne(id: string): Promise<Product> {
    const cachedProduct = await this.redis.get(`products:${id}`);
    if (cachedProduct) {
      return JSON.parse(cachedProduct) as Product;
    }

    const product = await this.productRepository.findOneBy({ id });
    if (!product) {
      throw new NotFoundException(`Product with ID ${id} not found`);
    }

    await this.redis.set(
      `products:${id}`,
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
      throw new NotFoundException(`Product with ID ${id} not found`);
    }

    await this.productRepository.save(product);

    await this.invalidateAllListCaches();
    await this.redis.set(
      `products:${id}`,
      JSON.stringify(product),
      'EX',
      this.CACHE_TTL,
    );

    this.kafkaClient.emit('product_updated', JSON.stringify(product));

    return product;
  }

  async remove(id: string): Promise<void> {
    const product = await this.findOne(id);
    await this.productRepository.remove(product);

    await this.invalidateAllListCaches();
    await this.redis.del(`products:${id}`);

    this.kafkaClient.emit('product_deleted', { id });
  }

  private async invalidateAllListCaches(): Promise<void> {
    try {
      const keysToDelete: string[] = [];
      keysToDelete.push(this.OLD_LIST_CACHE_KEY);

      let cursor = '0';
      do {
        const result = await this.redis.scan(
          cursor,
          'MATCH',
          `${this.LIST_CACHE_PREFIX}*`,
          'COUNT',
          100,
        );
        cursor = result[0];
        keysToDelete.push(...result[1]);
      } while (cursor !== '0');

      if (keysToDelete.length > 0) {
        await this.redis.del(...keysToDelete);
      }
    } catch (error) {
      this.logger.warn(
        `Failed to invalidate list caches: ${(error as Error).message}`,
      );
    }
  }
}
