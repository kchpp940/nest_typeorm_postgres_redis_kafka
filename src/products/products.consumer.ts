import { Controller, Logger } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';

@Controller()
export class ProductsConsumer {
  private readonly logger = new Logger(ProductsConsumer.name);

  @EventPattern('product_created')
  handleProductCreated(@Payload() data: any) {
    this.logger.log(`📢 [KAFKA] Produto Criado: ${JSON.stringify(data)}`);
    // Aqui você poderia enviar um email, notificar outro sistema, etc.
  }

  @EventPattern('product_updated')
  handleProductUpdated(@Payload() data: any) {
    this.logger.log(`📢 [KAFKA] Produto Atualizado: ${JSON.stringify(data)}`);
  }

  @EventPattern('product_deleted')
  handleProductDeleted(@Payload() data: unknown) {
    let id = 'unknown';
    if (typeof data === 'object' && data !== null && 'id' in data) {
      const idValue = (data as { id: unknown }).id;
      id =
        typeof idValue === 'string' || typeof idValue === 'number'
          ? String(idValue)
          : 'unknown';
    }
    this.logger.log(`📢 [KAFKA] Produto Removido - ID: ${id}`);
  }
}
