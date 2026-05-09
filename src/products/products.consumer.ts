import { Controller, Logger } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';

interface ProductEvent {
  id?: string;
  [key: string]: unknown;
}

interface StockDeductedEvent {
  productId: string;
  quantityDeducted: number;
  previousStock: number;
  newStock: number;
  [key: string]: unknown;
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
  handleProductDeleted(@Payload() data: ProductEvent) {
    const productId =
      typeof data === 'object' && data !== null ? data.id : undefined;
    this.logger.log(
      `📢 [KAFKA] Produto Removido - ID: ${productId ?? 'unknown'}`,
    );
  }

  @EventPattern('stock_deducted')
  handleStockDeducted(@Payload() data: StockDeductedEvent) {
    const productId =
      typeof data === 'object' && data !== null ? data.productId : 'unknown';
    const quantityDeducted =
      typeof data === 'object' && data !== null ? data.quantityDeducted : 0;
    const previousStock =
      typeof data === 'object' && data !== null ? data.previousStock : 0;
    const newStock =
      typeof data === 'object' && data !== null ? data.newStock : 0;
    this.logger.log(
      `📢 [KAFKA] Estoque Deduzido - ID: ${productId}, Quantidade: ${quantityDeducted}, Estoque Anterior: ${previousStock}, Novo Estoque: ${newStock}`,
    );
  }
}
