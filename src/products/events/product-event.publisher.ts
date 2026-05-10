import { Inject, Injectable, Logger } from '@nestjs/common';
import { ClientKafka } from '@nestjs/microservices';
import { lastValueFrom } from 'rxjs';
import { Product } from '../entities/product.entity';
import { ProductEventType } from './product.events';

@Injectable()
export class ProductEventPublisher {
  private readonly logger = new Logger(ProductEventPublisher.name);

  constructor(
    @Inject('KAFKA_SERVICE') private readonly kafkaClient: ClientKafka,
  ) {}

  publishProductCreated(product: Product): void {
    const topic = ProductEventType.CREATED;
    const payload = JSON.stringify(product);

    this.logger.log(
      `📤 [PUBLISHER] Enviando evento: ${topic} para ID ${product.id}`,
    );

    void lastValueFrom(this.kafkaClient.emit(topic, payload), {
      defaultValue: undefined,
    })
      .then(() => {
        this.logger.log(
          `✅ [PUBLISHER] Evento enviado: ${topic} para ID ${product.id}`,
        );
      })
      .catch((error) => {
        this.handleError(topic, product.id, error);
      });
  }

  publishProductUpdated(product: Product): void {
    const topic = ProductEventType.UPDATED;
    const payload = JSON.stringify(product);

    this.logger.log(
      `📤 [PUBLISHER] Enviando evento: ${topic} para ID ${product.id}`,
    );

    void lastValueFrom(this.kafkaClient.emit(topic, payload), {
      defaultValue: undefined,
    })
      .then(() => {
        this.logger.log(
          `✅ [PUBLISHER] Evento enviado: ${topic} para ID ${product.id}`,
        );
      })
      .catch((error) => {
        this.handleError(topic, product.id, error);
      });
  }

  publishProductDeleted(id: string): void {
    const topic = ProductEventType.DELETED;
    const payload = { id };

    this.logger.log(`📤 [PUBLISHER] Enviando evento: ${topic} para ID ${id}`);

    void lastValueFrom(this.kafkaClient.emit(topic, payload), {
      defaultValue: undefined,
    })
      .then(() => {
        this.logger.log(
          `✅ [PUBLISHER] Evento enviado: ${topic} para ID ${id}`,
        );
      })
      .catch((error) => {
        this.handleError(topic, id, error);
      });
  }

  private handleError(
    topic: ProductEventType,
    productId: string,
    error: unknown,
  ): void {
    const errorMessage = error instanceof Error ? error.message : String(error);
    this.logger.error(
      `❌ [PUBLISHER] Falha ao publicar evento ${topic} para ID ${productId}: ${errorMessage}`,
      error instanceof Error ? error.stack : undefined,
    );
  }
}
