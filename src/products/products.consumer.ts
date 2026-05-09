import { Controller, Logger } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';

interface ProductEvent {
  id: string;
  name?: string;
  description?: string;
  price?: number;
  stock?: number;
  createdAt?: string;
  updatedAt?: string;
}

@Controller()
export class ProductsConsumer {
  private readonly logger = new Logger(ProductsConsumer.name);

  @EventPattern('product_created')
  handleProductCreated(@Payload() data: ProductEvent) {
    this.logger.log(`📢 [KAFKA] Produto Criado: ${JSON.stringify(data)}`);
  }

  @EventPattern('product_updated')
  handleProductUpdated(@Payload() data: ProductEvent) {
    this.logger.log(`📢 [KAFKA] Produto Atualizado: ${JSON.stringify(data)}`);
  }

  @EventPattern('product_deleted')
  handleProductDeleted(@Payload() data: ProductEvent) {
    this.logger.log(`📢 [KAFKA] Produto Removido - ID: ${data.id}`);
  }
}
