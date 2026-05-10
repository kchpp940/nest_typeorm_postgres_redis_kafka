import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ProductsService } from './products.service';
import { ProductsController } from './products.controller';
import { ProductsConsumer } from './products.consumer';
import { Product } from './entities/product.entity';
import { ProductRepository } from './product.repository';
import { ProductCacheService } from './product-cache.service';
import { ProductEventPublisher } from './product-event.publisher';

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
  providers: [
    ProductsService,
    ProductRepository,
    ProductCacheService,
    ProductEventPublisher,
  ],
})
export class ProductsModule {}
