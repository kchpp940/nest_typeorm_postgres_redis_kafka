import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ClientKafka } from '@nestjs/microservices';
import { Redis } from 'ioredis';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { Product } from './entities/product.entity';
import { ProductEventBuilder } from './events/product-event.builder';

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);

  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @Inject('REDIS_CLIENT') private readonly redis: Redis,
    @Inject('KAFKA_SERVICE') private readonly kafkaClient: ClientKafka,
    private readonly eventBuilder: ProductEventBuilder,
  ) {}

  async create(createProductDto: CreateProductDto): Promise<Product> {
    const product = this.productRepository.create(createProductDto);
    await this.productRepository.save(product);

    // Invalida cache de lista e seta cache individual (Write-Through/Write-Behind pattern simplificado)
    await this.redis.del('products:all');
    await this.redis.set(
      `products:${product.id}`,
      JSON.stringify(product),
      'EX',
      3600,
    );

    const event = this.eventBuilder.buildCreatedEvent(product);
    await this.eventBuilder.emitEvent(
      this.kafkaClient,
      'product_created',
      event,
    );

    return product;
  }

  async findAll(): Promise<Product[]> {
    // Tenta pegar do Cache
    const cachedProducts = await this.redis.get('products:all');
    if (cachedProducts) {
      return JSON.parse(cachedProducts) as Product[];
    }

    // Se não tem no cache, busca no banco
    const products = await this.productRepository.find();

    // Salva no cache por 1 hora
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
    }); // preload verifica se o item existe

    if (!product) {
      throw new NotFoundException(`Product with ID ${id} not found`);
    }

    await this.productRepository.save(product);

    // Invalida/Atualiza Cache
    await this.redis.del('products:all');
    await this.redis.set(`products:${id}`, JSON.stringify(product), 'EX', 3600);

    const event = this.eventBuilder.buildUpdatedEvent(product);
    await this.eventBuilder.emitEvent(
      this.kafkaClient,
      'product_updated',
      event,
    );

    return product;
  }

  async remove(id: string): Promise<void> {
    const product = await this.findOne(id); // Garante que existe
    await this.productRepository.remove(product);

    await this.redis.del('products:all');
    await this.redis.del(`products:${id}`);

    const event = this.eventBuilder.buildDeletedEvent(id);
    await this.eventBuilder.emitEvent(
      this.kafkaClient,
      'product_deleted',
      event,
    );
  }
}
