import { Controller, Logger } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';
import { Product } from './entities/product.entity';

interface ProductDeletedEvent {
  id: string;
}

@Controller()
export class ProductsConsumer {
  private readonly logger = new Logger(ProductsConsumer.name);

  @EventPattern('product_created')
  handleProductCreated(@Payload() data: Product) {
    this.logger.log(`📢 [KAFKA] Produto Criado: ${JSON.stringify(data)}`);
  }

  @EventPattern('product_updated')
  handleProductUpdated(@Payload() data: Product) {
    this.logger.log(`📢 [KAFKA] Produto Atualizado: ${JSON.stringify(data)}`);
  }

  @EventPattern('product_deleted')
  handleProductDeleted(@Payload() data: ProductDeletedEvent) {
    this.logger.log(`📢 [KAFKA] Produto Removido - ID: ${data.id}`);
  }
}
