import { Controller, Logger } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';

@Controller()
export class ProductsConsumer {
  private readonly logger = new Logger(ProductsConsumer.name);

  @EventPattern('product_created')
  handleProductCreated(@Payload() data: unknown) {
    this.logger.log(`📢 [KAFKA] Produto Criado: ${JSON.stringify(data)}`);
  }

  @EventPattern('product_updated')
  handleProductUpdated(@Payload() data: unknown) {
    this.logger.log(`📢 [KAFKA] Produto Atualizado: ${JSON.stringify(data)}`);
  }

  @EventPattern('product_deleted')
  handleProductDeleted(@Payload() data: unknown) {
    const id =
      typeof data === 'object' &&
      data !== null &&
      'id' in data &&
      typeof (data as { id: unknown }).id !== 'undefined'
        ? (data as { id: unknown }).id
        : 'unknown';

    this.logger.log(`📢 [KAFKA] Produto Removido - ID: ${String(id)}`);
  }
}
