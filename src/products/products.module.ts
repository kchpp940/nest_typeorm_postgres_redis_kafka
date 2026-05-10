import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { AppConfigService } from '../config/config.service';
import { ProductsService } from './products.service';
import { ProductsController } from './products.controller';
import { ProductsConsumer } from './products.consumer';
import { Product } from './entities/product.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Product]),
    ClientsModule.registerAsync([
      {
        name: 'KAFKA_SERVICE',
        imports: [],
        useFactory: (configService: AppConfigService) => {
          const kafkaConfig = configService.getKafkaConfig();
          return {
            transport: Transport.KAFKA,
            options: {
              client: {
                brokers: kafkaConfig.brokers,
              },
              consumer: {
                groupId: kafkaConfig.consumerGroupId,
              },
            },
          };
        },
        inject: [AppConfigService],
      },
    ]),
  ],
  controllers: [ProductsController, ProductsConsumer],
  providers: [ProductsService],
})
export class ProductsModule {}
