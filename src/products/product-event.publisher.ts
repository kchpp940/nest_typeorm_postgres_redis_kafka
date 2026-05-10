import { Inject, Injectable, Logger } from '@nestjs/common';
import { ClientKafka } from '@nestjs/microservices';
import { Product } from './entities/product.entity';

@Injectable()
export class ProductEventPublisher {
  private readonly logger = new Logger(ProductEventPublisher.name);

  constructor(
    @Inject('KAFKA_SERVICE') private readonly kafkaClient: ClientKafka,
  ) {}

  publishCreated(product: Product): void {
    this.kafkaClient.emit('product_created', JSON.stringify(product));
    this.logger.log(
      `🚀 [PRODUCER] Evento enviado: product_created para ID ${product.id}`,
    );
  }

  publishUpdated(product: Product): void {
    this.kafkaClient.emit('product_updated', JSON.stringify(product));
    this.logger.log(
      `🚀 [PRODUCER] Evento enviado: product_updated para ID ${product.id}`,
    );
  }

  publishDeleted(id: string): void {
    this.kafkaClient.emit('product_deleted', { id });
    this.logger.log(
      `🚀 [PRODUCER] Evento enviado: product_deleted para ID ${id}`,
    );
  }
}
