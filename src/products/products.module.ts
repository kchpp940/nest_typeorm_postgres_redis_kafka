import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ProductsService } from './products.service';
import { ProductCacheService } from './product-cache.service';
import { ProductsController } from './products.controller';
import { ProductsConsumer } from './products.consumer';
import { Product } from './entities/product.entity';
import { ProductEventPublisher } from './events/product-event.publisher';

@Module({
  imports: [
    TypeOrmModule.forFeature([Product]),
    ClientsModule.registerAsync([
      {
        name: 'KAFKA_SERVICE',
        imports: [ConfigModule],
        useFactory: (configService: ConfigService) => ({
          transport: Transport.KAFKA,
          options: {
            client: {
              brokers: [
                configService.get<string>('KAFKA_BROKERS', 'localhost:9092'),
              ],
            },
            consumer: {
              groupId: 'products-group',
            },
          },
        }),
        inject: [ConfigService],
      },
    ]),
  ],
  controllers: [ProductsController, ProductsConsumer],
  providers: [ProductsService, ProductCacheService, ProductEventPublisher],
})
export class ProductsModule {}
