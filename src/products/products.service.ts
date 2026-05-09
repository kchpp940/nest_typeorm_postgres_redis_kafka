import { Inject, Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ClientKafka } from '@nestjs/microservices';
import { Redis } from 'ioredis';
import { lastValueFrom } from 'rxjs';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { Product } from './entities/product.entity';

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);

  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @Inject('REDIS_CLIENT') private readonly redis: Redis,
    @Inject('KAFKA_SERVICE') private readonly kafkaClient: ClientKafka,
  ) {}

  private async emitKafkaEvent(topic: string, payload: unknown): Promise<void> {
    try {
      const serializedPayload =
        typeof payload === 'string' ? payload : JSON.stringify(payload);

      await lastValueFrom(this.kafkaClient.emit(topic, serializedPayload));

      this.logger.log(`✅ [KAFKA] Evento confirmado: ${topic}`);
    } catch (error) {
      this.logger.error(
        `❌ [KAFKA] Falha ao enviar evento: ${topic} - ${error instanceof Error ? error.message : String(error)}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  async create(createProductDto: CreateProductDto): Promise<Product> {
    const product = this.productRepository.create(createProductDto);
    await this.productRepository.save(product);

    await this.redis.del('products:all');
    await this.redis.set(
      `products:${product.id}`,
      JSON.stringify(product),
      'EX',
      3600,
    );

    await this.emitKafkaEvent('product_created', product);

    return product;
  }

  async findAll(): Promise<Product[]> {
    const cachedProducts = await this.redis.get('products:all');
    if (cachedProducts) {
      return JSON.parse(cachedProducts) as Product[];
    }

    const products = await this.productRepository.find();

    await this.redis.set('products:all', JSON.stringify(products), 'EX', 3600);

    return products;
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

    await this.redis.set(`products:${id}`, JSON.stringify(product), 'EX', 3600);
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

    await this.redis.del('products:all');
    await this.redis.set(`products:${id}`, JSON.stringify(product), 'EX', 3600);

    await this.emitKafkaEvent('product_updated', product);

    return product;
  }

  async remove(id: string): Promise<void> {
    const product = await this.findOne(id);
    await this.productRepository.remove(product);

    await this.redis.del('products:all');
    await this.redis.del(`products:${id}`);

    await this.emitKafkaEvent('product_deleted', { id });
  }
}
