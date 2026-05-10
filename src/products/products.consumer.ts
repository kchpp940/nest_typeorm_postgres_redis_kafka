import { Controller, Logger } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';

interface ProductDeletedEvent {
  id: string;
}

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
    const event = data as ProductDeletedEvent;
    this.logger.log(`📢 [KAFKA] Produto Removido - ID: ${event.id}`);
  }
}
