import {
  Inject,
  Injectable,
  NotFoundException,
  Logger,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ClientKafka } from '@nestjs/microservices';
import { Redis } from 'ioredis';
import { firstValueFrom } from 'rxjs';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { DeductStockDto } from './dto/deduct-stock.dto';
import {
  DeductionStatus,
  StockDeductionResult,
} from './dto/deduct-stock.types';
import { Product } from './entities/product.entity';

export class InsufficientStockException extends HttpException {
  constructor(productId: string) {
    super(`Insufficient stock for product ${productId}`, HttpStatus.CONFLICT);
  }
}

export type { DeductionStatus, StockDeductionResult };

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

    // Emite evento Kafka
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
    }); // preload verifica se o item existe

    if (!product) {
      throw new NotFoundException(`Product with ID ${id} not found`);
    }

    await this.productRepository.save(product);

    // Invalida/Atualiza Cache
    await this.redis.del('products:all');
    await this.redis.set(`products:${id}`, JSON.stringify(product), 'EX', 3600);

    // Kafka
    this.kafkaClient.emit('product_updated', JSON.stringify(product));

    return product;
  }

  async remove(id: string): Promise<void> {
    const product = await this.findOne(id); // Garante que existe
    await this.productRepository.remove(product);

    await this.redis.del('products:all');
    await this.redis.del(`products:${id}`);

    this.kafkaClient.emit('product_deleted', { id });
  }

  async deductStock(
    id: string,
    deductStockDto: DeductStockDto,
  ): Promise<StockDeductionResult> {
    const { quantity } = deductStockDto;

    const product = await this.productRepository.findOneBy({ id });
    if (!product) {
      throw new NotFoundException(`Product with ID ${id} not found`);
    }

    const previousStock = product.stock;

    const updateResult = await this.productRepository
      .createQueryBuilder()
      .update(Product)
      .set({ stock: () => 'stock - :quantity' })
      .where('id = :id AND stock >= :quantity', { id, quantity })
      .execute();

    if (updateResult.affected === 0) {
      throw new InsufficientStockException(id);
    }

    const newStock = previousStock - quantity;

    await this.clearProductCache(id);

    const baseResult: StockDeductionResult = {
      success: true,
      status: 'COMPLETED',
      productId: id,
      previousStock,
      newStock,
      quantityDeducted: quantity,
      eventSent: true,
      compensationRequired: false,
    };

    try {
      await this.sendKafkaEvent('stock_deducted', baseResult);
      this.logger.log(
        `🚀 [PRODUCER] Evento enviado com sucesso: stock_deducted para ID ${id}, quantidade: ${quantity}`,
      );
      return baseResult;
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);

      this.logger.error(
        `⚠️ [PRODUCER] Estoque deduzido MAS evento NÃO enviado para ID ${id}. ` +
          `Status: PARTIAL_SUCCESS. Requer compensação. Erro: ${errorMessage}`,
      );
      this.logger.error(
        `📋 [COMPENSATION] Dados para compensação - productId: ${id}, ` +
          `quantity: ${quantity}, previousStock: ${previousStock}, newStock: ${newStock}`,
      );

      return {
        ...baseResult,
        status: 'PARTIAL_SUCCESS',
        eventSent: false,
        compensationRequired: true,
        message:
          'Stock deducted successfully but event notification failed. ' +
          'Do NOT retry this operation as stock has already been deducted. ' +
          'Compensation action may be required for downstream systems.',
      };
    }
  }

  private async clearProductCache(productId: string): Promise<void> {
    const keysToDelete = ['products:all', `products:${productId}`];

    const listKeys = await this.redis.keys('products:list:*');
    keysToDelete.push(...listKeys);

    if (keysToDelete.length > 0) {
      await this.redis.del(...keysToDelete);
      this.logger.log(
        `🗑️ [CACHE] Limpos ${keysToDelete.length} chaves de cache para produto ${productId}`,
      );
    }
  }

  private async sendKafkaEvent<T>(
    eventName: string,
    payload: T,
  ): Promise<void> {
    const observable = this.kafkaClient.emit(
      eventName,
      JSON.stringify(payload),
    );
    await firstValueFrom(observable, { defaultValue: undefined });
  }
}
